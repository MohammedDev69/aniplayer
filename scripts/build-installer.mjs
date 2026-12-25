// يبني مثبت AniPlayer المخصص (NSIS) من dist/win-unpacked
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(root, 'dist')
const unpackedDir = join(distDir, 'win-unpacked')
const installerDir = join(root, 'build', 'installer')
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
const outFile = join(distDir, `AniPlayer-Setup-${version}.exe`)

if (!existsSync(join(unpackedDir, 'AniPlayer.exe'))) {
  console.error(`Missing ${unpackedDir}\\AniPlayer.exe — run "npm run pack" (electron-builder --dir) first.`)
  process.exit(1)
}

function findMakensis() {
  if (process.env.MAKENSIS) return process.env.MAKENSIS
  const cache = join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache')
  if (existsSync(cache)) {
    const dirs = readdirSync(cache, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('nsis-'))
      .map((d) => join(cache, d.name))
      .sort()
      .reverse()
    for (const dir of dirs) {
      const direct = join(dir, 'makensis.exe')
      if (existsSync(direct)) return direct
      for (const sub of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
        const candidate = join(dir, sub.name, 'makensis.exe')
        if (existsSync(candidate)) return candidate
      }
    }
  }
  return 'C:\\Program Files (x86)\\NSIS\\makensis.exe'
}

const makensis = findMakensis()
if (!existsSync(makensis)) {
  console.error(`makensis not found (${makensis}). Set MAKENSIS env var to the full makensis.exe path.`)
  process.exit(1)
}

let bytes = 0
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else bytes += statSync(full).size
  }
}
walk(unpackedDir)
const estimatedSizeKb = Math.max(1, Math.round(bytes / 1024))

for (const stale of ['latest.yml', `AniPlayer-Setup-${version}.exe.blockmap`]) {
  try { unlinkSync(join(distDir, stale)) } catch { /* not there */ }
}

console.log(`Compiling AniPlayer ${version} installer (${makensis})...`)
const result = spawnSync(
  makensis,
  ['/INPUTCHARSET', 'UTF8', '/V3', `/DVERSION=${version}`, `/DESTIMATED_SIZE_KB=${estimatedSizeKb}`, 'installer.nsi'],
  { cwd: installerDir, stdio: 'inherit' }
)
if (result.status !== 0) {
  console.error(`makensis failed with exit code ${result.status}`)
  process.exit(result.status ?? 1)
}
if (!existsSync(outFile)) {
  console.error(`Installer was not created: ${outFile}`)
  process.exit(1)
}
const mb = (statSync(outFile).size / (1024 * 1024)).toFixed(1)
console.log(`Installer ready: ${outFile} (${mb} MB)`)
