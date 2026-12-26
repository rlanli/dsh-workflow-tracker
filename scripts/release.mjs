#!/usr/bin/env node
/**
 * Test, version, and build release artifacts without third-party tooling.
 *
 *   node scripts/release.mjs pack
 *   node scripts/release.mjs patch|minor|major
 *
 * Or through package scripts: pnpm run release:patch
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifestPath = path.join(root, 'package.json')
const packageJson = JSON.parse(readFileSync(manifestPath, 'utf8'))
const command = process.argv[2] ?? 'pack'
const allowed = new Set(['pack', 'patch', 'minor', 'major'])

if (!allowed.has(command)) {
  console.error('用法：node scripts/release.mjs [pack|patch|minor|major]')
  process.exit(2)
}

function fail(message) {
  console.error(`[release] ${message}`)
  process.exit(1)
}

function run(args, options = {}) {
  const result = spawnSync(args[0], args.slice(1), {
    cwd: root,
    env: process.env,
    stdio: options.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
  })
  if (result.error) fail(result.error.message)
  if (result.status !== 0) fail(`${args.join(' ')} 退出码 ${result.status}`)
  return typeof result.stdout === 'string' ? result.stdout.trim() : ''
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

function nextVersion(version, kind) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) fail(`当前版本 ${version} 不是稳定的 x.y.z，无法自动递增。`)
  let [major, minor, patch] = match.slice(1).map(Number)
  if (kind === 'major') { major += 1; minor = 0; patch = 0 }
  else if (kind === 'minor') { minor += 1; patch = 0 }
  else patch += 1
  return `${major}.${minor}.${patch}`
}

run([process.execPath, '--test', 'test/workflow.test.mjs', 'test/service.test.mjs', 'test/client.test.mjs', 'test/automation.test.mjs'])

if (command !== 'pack') {
  const before = packageJson.version
  packageJson.version = nextVersion(before, command)
  writeFileSync(manifestPath, `${JSON.stringify(packageJson, null, 2)}\n`, 'utf8')
  console.log(`[release] version ${before} -> ${packageJson.version}`)
}

const dist = path.join(root, 'dist')
const portable = path.join(dist, 'portable')
const fileBase = `${packageJson.name.replace(/^@/, '').replaceAll('/', '-')}-${packageJson.version}`
const tarball = path.join(dist, `${fileBase}.tgz`)
const checksum = `${tarball}.sha256`
const zip = path.join(dist, `${fileBase}-portable.zip`)
mkdirSync(dist, { recursive: true })
for (const file of [tarball, checksum, zip]) rmSync(file, { force: true })
rmSync(portable, { recursive: true, force: true })

const npmExecPath = process.env.npm_execpath
if (npmExecPath) run([process.execPath, npmExecPath, 'pack', '--pack-destination', dist])
else run([process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', 'pack', '--pack-destination', dist])
if (!existsSync(tarball)) fail(`打包未生成预期文件 ${tarball}`)

const digest = sha256(tarball)
writeFileSync(checksum, `${digest}  ${path.basename(tarball)}\n`, 'utf8')
const releaseInfo = {
  name: packageJson.name,
  version: packageJson.version,
  tarball: path.basename(tarball),
  sha256: digest,
  bytes: statSync(tarball).size,
  engines: packageJson.engines,
}
writeFileSync(path.join(dist, 'latest.json'), `${JSON.stringify(releaseInfo, null, 2)}\n`, 'utf8')

const installer = path.join(root, 'scripts', 'install-workflow.ps1')
mkdirSync(portable, { recursive: true })
copyFileSync(tarball, path.join(portable, path.basename(tarball)))
copyFileSync(checksum, path.join(portable, path.basename(checksum)))
copyFileSync(installer, path.join(portable, 'install-workflow.ps1'))
writeFileSync(path.join(portable, 'release.json'), `${JSON.stringify(releaseInfo, null, 2)}\n`, 'utf8')
const portableReadme = [
  `${packageJson.name} ${packageJson.version}`,
  '',
  'DSH Workflow tracker 便携安装包',
  '',
  'Windows 快速安装（在解压后的目录打开 PowerShell）：',
  '  powershell -ExecutionPolicy Bypass -File .\\install-workflow.ps1',
  '',
  '默认会安装到当前 DSH 的 profile（已运行的 DSH 可通过环境变量识别；否则优先 desktop，再选 web）。',
  '也可以显式指定：',
  '  powershell -ExecutionPolicy Bypass -File .\\install-workflow.ps1 -Profile web',
  '  powershell -ExecutionPolicy Bypass -File .\\install-workflow.ps1 -Profile desktop',
  '',
  '更新：解压新版便携包后重新运行同一脚本。',
  '脚本只执行 dsh plugin --profile <name> add <tgz>；卸载用 dsh plugin --profile <name> remove dsh-workflow-tracker。',
  '需要指定 DSH CLI：-DshCommand "C:\\path\\to\\dsh.cmd"。',
  '',
  `DSH 兼容范围：${packageJson.engines.dsh}`,
  `SHA-256：${digest}`,
  '',
  '插件安装到 DSH；每个项目的 WORKFLOW.md 仍由项目自己保存，不包含在此 tgz 中。',
  '',
].join('\r\n')
writeFileSync(path.join(portable, 'README.txt'), portableReadme, 'utf8')

let zipFile = null
let zipTool = 'zip'
let zipArgs = ['-q', '-r', zip, '.']
let zipOptions = { cwd: portable, encoding: 'utf8' }
if (process.platform === 'win32') {
  zipTool = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
  zipArgs = ['-a', '-c', '-f', zip, '-C', portable, '.']
  zipOptions = { encoding: 'utf8' }
}
if (existsSync(zipTool) || zipTool === 'zip') {
  const result = spawnSync(zipTool, zipArgs, zipOptions)
  if (!result.error && result.status === 0 && existsSync(zip)) {
    zipFile = zip
    writeFileSync(`${zip}.sha256`, `${sha256(zip)}  ${path.basename(zip)}\n`, 'utf8')
  } else {
    console.warn(`[release] ${path.basename(zipTool)} 创建便携 zip 失败（退出码 ${result.status}）；tgz 与 portable 目录仍可用。`)
  }
} else {
  console.warn(`[release] 未找到 ${zipTool}，未创建便携 zip；tgz 与 portable 目录仍可用。`)
}

console.log('')
console.log(`[release] ${packageJson.name}@${packageJson.version}`)
console.log(`[release] tgz     ${path.relative(root, tarball)} (${releaseInfo.bytes} bytes)`)
console.log(`[release] sha256  ${digest}`)
if (zipFile) console.log(`[release] portable ${path.relative(root, zipFile)}`)
else console.log('[release] portable 目录已生成；当前平台未创建 zip。')
