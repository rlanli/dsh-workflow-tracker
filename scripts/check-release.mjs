#!/usr/bin/env node
/**
 * Release preflight and artifact checks used by GitHub Actions and locally.
 *
 *   node scripts/check-release.mjs --tag v0.2.0
 *   node scripts/check-release.mjs --tag v0.2.0 --prepare-github-repository
 *   node scripts/check-release.mjs --artifacts
 */
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/
const RELEASE_VERSION = /^\d+\.\d+\.\d+$/
const GITHUB_REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

function fail(message) {
  throw new Error(message)
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

function expectedChecksum(file) {
  return `${sha256(file)}  ${path.basename(file)}`
}

function assertChecksum(file) {
  const checksumFile = `${file}.sha256`
  if (!existsSync(checksumFile)) fail(`缺少校验文件 ${checksumFile}`)
  const actual = readFileSync(checksumFile, 'utf8').trim()
  const expected = expectedChecksum(file)
  if (actual !== expected) fail(`${checksumFile} 与 ${path.basename(file)} 的内容不一致。`)
}

function releaseFields(value) {
  return {
    name: value?.name,
    version: value?.version,
    tarball: value?.tarball,
    sha256: value?.sha256,
    bytes: value?.bytes,
    engines: value?.engines,
  }
}

export function artifactBase(name, version) {
  return `${name.replace(/^@/, '').replaceAll('/', '-')}-${version}`
}

export function readPackageManifest(repositoryRoot = root) {
  return JSON.parse(readFileSync(path.join(repositoryRoot, 'package.json'), 'utf8'))
}

export function validateManifest(packageJson) {
  if (typeof packageJson.name !== 'string' || !PACKAGE_NAME.test(packageJson.name) || packageJson.name.length > 214) {
    fail(`package.json name 不是有效的 npm 包名：${String(packageJson.name)}`)
  }
  if (typeof packageJson.version !== 'string' || !RELEASE_VERSION.test(packageJson.version)) {
    fail(`package.json version 必须是稳定的 x.y.z 形式：${String(packageJson.version)}`)
  }
  if (packageJson.private === true) {
    fail('package.json 包含 private: true，不能发布到 npm。')
  }
  if (!packageJson.engines?.dsh) {
    fail('package.json 缺少 engines.dsh，无法确认 DSH 兼容范围。')
  }
}

export function validateReleaseTag(version, tag) {
  if (tag !== `v${version}`) {
    fail(`标签 ${String(tag)} 必须与 package.json version 完全对应，应为 v${version}。`)
  }
}

export function applyGithubRepositoryMetadata(packageJson, repository) {
  if (typeof repository !== 'string' || !GITHUB_REPOSITORY.test(repository)) {
    fail(`GITHUB_REPOSITORY 不是 owner/repository 形式：${String(repository)}`)
  }
  const canonical = `https://github.com/${repository}`
  const next = structuredClone(packageJson)
  const previousRepository = packageJson.repository && typeof packageJson.repository === 'object'
    ? packageJson.repository
    : {}
  next.repository = { ...previousRepository, type: 'git', url: canonical }
  if (!packageJson.homepage) next.homepage = `${canonical}#readme`
  if (!packageJson.bugs) next.bugs = { url: `${canonical}/issues` }
  return {
    packageJson: next,
    canonical,
    changed: JSON.stringify(next) !== JSON.stringify(packageJson),
  }
}

export function verifyArtifacts(repositoryRoot, packageJson) {
  const dist = path.join(repositoryRoot, 'dist')
  const base = artifactBase(packageJson.name, packageJson.version)
  const tarball = path.join(dist, `${base}.tgz`)
  const zip = path.join(dist, `${base}-portable.zip`)
  const latestPath = path.join(dist, 'latest.json')
  const portable = path.join(dist, 'portable')

  for (const file of [latestPath, tarball, zip, path.join(portable, 'release.json')]) {
    if (!existsSync(file)) fail(`缺少发布产物 ${path.relative(repositoryRoot, file)}；请先运行 npm run release。`)
  }

  const latest = JSON.parse(readFileSync(latestPath, 'utf8'))
  const expected = {
    name: packageJson.name,
    version: packageJson.version,
    tarball: `${base}.tgz`,
    sha256: sha256(tarball),
    bytes: statSync(tarball).size,
    engines: packageJson.engines,
  }
  if (JSON.stringify(releaseFields(latest)) !== JSON.stringify(expected)) {
    fail('dist/latest.json 与当前 package.json 或 tgz 实际内容不一致。')
  }
  assertChecksum(tarball)
  assertChecksum(zip)

  const portableRelease = JSON.parse(readFileSync(path.join(portable, 'release.json'), 'utf8'))
  if (JSON.stringify(releaseFields(portableRelease)) !== JSON.stringify(expected)) {
    fail('dist/portable/release.json 与 dist/latest.json 不一致。')
  }
  const portableTarball = path.join(portable, path.basename(tarball))
  if (!existsSync(portableTarball) || sha256(portableTarball) !== expected.sha256) {
    fail('便携目录中的 tgz 与 dist 根目录的 tgz 不一致。')
  }
  if (!existsSync(path.join(portable, 'install-workflow.ps1'))) {
    fail('便携目录缺少 install-workflow.ps1。')
  }
  return latest
}

function parseArgs(argv) {
  const known = new Set(['--tag', '--prepare-github-repository', '--artifacts', '--github-repository'])
  const options = { artifacts: false, prepareGithubRepository: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (!known.has(arg)) fail(`未知参数：${arg}`)
    if (arg === '--tag') {
      if (!argv[index + 1]) fail('--tag 缺少值。')
      options.tag = argv[++index]
    } else if (arg === '--github-repository') {
      if (!argv[index + 1]) fail('--github-repository 缺少值。')
      options.githubRepository = argv[++index]
    } else if (arg === '--artifacts') {
      options.artifacts = true
    } else if (arg === '--prepare-github-repository') {
      options.prepareGithubRepository = true
    }
  }
  return options
}

function writeOutputs(packageJson) {
  const lines = {
    name: packageJson.name,
    version: packageJson.version,
    artifact_base: artifactBase(packageJson.name, packageJson.version),
  }
  if (!process.env.GITHUB_OUTPUT) return
  appendFileSync(process.env.GITHUB_OUTPUT, `${Object.entries(lines).map(([key, value]) => `${key}=${value}`).join('\n')}\n`)
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  let packageJson = readPackageManifest()
  validateManifest(packageJson)

  const tag = options.tag ?? (
    process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REF_TYPE === 'tag'
      ? process.env.GITHUB_REF_NAME
      : undefined
  )
  if (tag !== undefined) validateReleaseTag(packageJson.version, tag)
  if (options.prepareGithubRepository) validateReleaseTag(packageJson.version, tag)

  if (options.prepareGithubRepository) {
    const repository = options.githubRepository ?? process.env.GITHUB_REPOSITORY
    const prepared = applyGithubRepositoryMetadata(packageJson, repository)
    packageJson = prepared.packageJson
    if (prepared.changed) {
      writeFileSync(path.join(root, 'package.json'), `${JSON.stringify(packageJson, null, 2)}\n`, 'utf8')
      console.log(`[release-check] release manifest repository -> ${prepared.canonical}`)
    }
  }

  if (options.artifacts) {
    const latest = verifyArtifacts(root, packageJson)
    console.log(`[release-check] artifacts OK: ${latest.tarball} (${latest.bytes} bytes)`)
  }

  writeOutputs(packageJson)
  console.log(`[release-check] ${packageJson.name}@${packageJson.version}${tag ? ` tag=${tag}` : ''} OK`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch((error) => {
    console.error(`[release-check] ${error.message}`)
    process.exit(1)
  })
}
