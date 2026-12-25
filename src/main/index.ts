import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { AppInfo } from '../shared/types'
import { getSetting, getStats, openDatabase, setSetting } from './db'

let db: DatabaseSync | null = null
let mainWindow: BrowserWindow | null = null

const SETTING_KEY = /^[a-zA-Z0-9_.-]{1,64}$/

function assertSettingKey(key: unknown): asserts key is string {
  if (typeof key !== 'string' || !SETTING_KEY.test(key)) {
    throw new Error('مفتاح إعداد غير صالح')
  }
}

function registerIpc(getDb: () => DatabaseSync, dbPath: string): void {
  ipcMain.handle('app:info', (): AppInfo => ({
    name: 'AniPlayer',
    version: app.getVersion(),
    dbPath,
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  }))

  ipcMain.handle('library:stats', () => getStats(getDb()))

  ipcMain.handle('settings:get', (_event, key: unknown) => {
    assertSettingKey(key)
    return getSetting(getDb(), key)
  })

  ipcMain.handle('settings:set', (_event, key: unknown, value: unknown) => {
    assertSettingKey(key)
    if (typeof value !== 'string' || value.length > 10_000) {
      throw new Error('قيمة إعداد غير صالحة')
    }
    setSetting(getDb(), key, value)
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 660,
    title: 'AniPlayer',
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
  const dbPath = join(app.getPath('userData'), 'aniplayer.db')
  db = openDatabase(dbPath)
  registerIpc(() => db!, dbPath)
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

  void app.whenReady().then(start).catch((error: unknown) => {
    dialog.showErrorBox('تعذّر تشغيل AniPlayer', error instanceof Error ? error.message : String(error))
    app.quit()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => {
    db?.close()
    db = null
  })
}
