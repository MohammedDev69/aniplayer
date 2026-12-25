import { app, BrowserWindow, dialog, protocol, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './db'
import { broadcastDataChanged, registerIpc } from './ipc'
import { rescanAll } from './library'
import { PlayerManager } from './player'
import { READER_SCHEME, ReaderManager } from './reader'

// يجب تسجيل المخططات المخصّصة قبل جهوزية التطبيق
protocol.registerSchemesAsPrivileged([
  { scheme: READER_SCHEME, privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } },
])

let db: DatabaseSync | null = null
let mainWindow: BrowserWindow | null = null
let player: PlayerManager | null = null
let reader: ReaderManager | null = null

function appIconPath(): string | undefined {
  const candidate = app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(app.getAppPath(), 'build', 'icon.png')
  return existsSync(candidate) ? candidate : undefined
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 660,
    title: 'AniPlayer',
    icon: appIconPath(),
    backgroundColor: '#0a0912',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.on('closed', () => {
    mainWindow = null
    // إغلاق النافذة الرئيسية ينهي جلسة المشغل والقارئ أيضاً
    player?.closeWindow()
    reader?.closeWindow()
  })

  // إعادة فحص تلقائية عند فتح البرنامج (تكتشف الملفات المضافة/المحذوفة أثناء إغلاقه) دون تأخير الواجهة
  mainWindow.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      if (!db) return
      try {
        rescanAll(db)
        broadcastDataChanged()
      } catch (error) {
        console.error('auto rescan failed', error)
      }
    }, 900)
  })

  // لا نوافذ جديدة داخل التطبيق: الروابط الخارجية تفتح في المتصفح.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (!(devUrl && url.startsWith(devUrl))) event.preventDefault()
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

async function start(): Promise<void> {
  if (process.platform === 'win32') app.setAppUserModelId('com.aniplayer.app')
  const dbPath = process.env['ANIPLAYER_DB_PATH'] || join(app.getPath('userData'), 'aniplayer.db')
  db = openDatabase(dbPath)
  player = new PlayerManager(() => db!, broadcastDataChanged)
  reader = new ReaderManager(() => db!, broadcastDataChanged)
  registerIpc(() => db!, dbPath, player, reader)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  void app
    .whenReady()
    .then(start)
    .catch((error: unknown) => {
      dialog.showErrorBox('تعذّر تشغيل AniPlayer', error instanceof Error ? error.message : String(error))
      app.quit()
    })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => {
    reader?.dispose()
    player?.dispose()
    db?.close()
    db = null
  })
}
