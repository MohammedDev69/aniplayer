// تنزيل أحدث نسخة mpv (Windows x86_64) إلى vendor/mpv
// الاستخدام: npm run setup:mpv [-- --force]
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(root, 'vendor', 'mpv')
const exePath = join(target, 'mpv.exe')
const force = process.argv.includes('--force')

if (process.platform !== 'win32') {
  console.error('هذا السكربت مخصص لويندوز حالياً.')
  process.exit(1)
}

if (existsSync(exePath) && !force) {
  console.log(`mpv موجود بالفعل: ${exePath}`)
  console.log('لإعادة التنزيل استخدم: npm run setup:mpv -- --force')
  process.exit(0)
}

const headers = { 'User-Agent': 'aniplayer-setup' }

async function download(url, dest) {
  const res = await fetch(url, { headers, redirect: 'follow', signal: AbortSignal.timeout(180_000) })
  if (!res.ok) throw new Error(`فشل التنزيل (${res.status}): ${url}`)
  await writeFile(dest, Buffer.from(await res.arrayBuffer()))
}

console.log('جارٍ البحث عن أحدث إصدار mpv لويندوز...')
const releaseRes = await fetch('https://api.github.com/repos/shinchiro/mpv-winbuild-cmake/releases/latest', {
  headers,
  signal: AbortSignal.timeout(30_000),
})
if (!releaseRes.ok) throw new Error(`GitHub API أعاد خطأ (${releaseRes.status})`)
const release = await releaseRes.json()
const asset = (release.assets ?? []).find((item) => /^mpv-x86_64-\d{8}-git-.*\.7z$/.test(item.name))
if (!asset) throw new Error(`لم يُعثر على حزمة mpv-x86_64 في الإصدار ${release.tag_name}`)

console.log(`تنزيل ${asset.name} (${(asset.size / 1_048_576).toFixed(1)} MB)...`)
const work = mkdtempSync(join(tmpdir(), 'aniplayer-mpv-'))
try {
  const archive = join(work, 'mpv.7z')
  await download(asset.browser_download_url, archive)

  // أداة 7zr الرسمية الصغيرة لفك ضغط 7z (لا تحتاج تثبيت 7-Zip)
  const sevenZip = join(work, '7zr.exe')
  console.log('تنزيل أداة فك الضغط 7zr...')
  await download('https://www.7-zip.org/a/7zr.exe', sevenZip)

  console.log('جارٍ فك الضغط...')
  const outDir = join(work, 'out')
  mkdirSync(outDir, { recursive: true })
  execFileSync(sevenZip, ['x', archive, `-o${outDir}`, '-y'], { stdio: 'ignore' })

  mkdirSync(target, { recursive: true })
  for (const file of ['mpv.exe', 'mpv.com', 'd3dcompiler_43.dll']) {
    const from = join(outDir, file)
    if (existsSync(from)) cpSync(from, join(target, file))
  }
  if (!existsSync(exePath)) throw new Error('لم يُعثر على mpv.exe بعد فك الضغط')

  const version = execFileSync(exePath, ['--version'], { encoding: 'utf8' }).split('\n')[0]
  console.log(`تم التثبيت: ${version}`)
  console.log(`المسار: ${exePath}`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
