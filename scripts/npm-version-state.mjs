#!/usr/bin/env node
/**
 * Check whether this exact package version is already on npm and whether its
 * tarball integrity matches the locally built tarball.
 *
 * Without --expect-exists it writes exists=true|false to GITHUB_OUTPUT.
 * With --expect-exists it waits for registry visibility and fails on mismatch.
 */
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { artifactBase } from './check-release.mjs'

export const DEFAULT_REGISTRY = 'https://registry.npmjs.org/'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function integrityForFile(file) {
  return `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`
}

export function encodePackageName(name) {
  if (name.startsWith('@')) {
    return `@${encodeURIComponent(name.slice(1)).replace('%2F', '%2f')}`
  }
  return encodeURIComponent(name)
}

export function buildVersionUrl(name, version, registry = DEFAULT_REGISTRY) {
  const base = registry.endsWith('/') ? registry : `${registry}/`
  return `${base}${encodePackageName(name)}/${encodeURIComponent(version)}`
}

export async function checkPublishedVersion({
  name,
  version,
  integrity,
  registry = DEFAULT_REGISTRY,
  expectExists = false,
  retryDelays = [],
  fetchImpl = fetch,
  timeoutMs = 15000,
}) {
  const url = buildVersionUrl(name, version, registry)
  let lastError

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    if (attempt > 0) await sleep(retryDelays[attempt - 1])

    let response
    try {
      response = await fetchImpl(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      lastError = new Error(`访问 npm registry 失败：${error.message}`)
      if (attempt < retryDelays.length) continue
      throw lastError
    }

    if (response.status === 404) {
      if (!expectExists) return { exists: false, url }
      lastError = new Error(`npm registry 尚未出现 ${name}@${version}：${url}`)
      if (attempt < retryDelays.length) continue
      throw lastError
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      lastError = new Error(`npm registry 返回 HTTP ${response.status}：${body.slice(0, 300)}`)
      if ((response.status >= 500 || response.status === 429) && attempt < retryDelays.length) continue
      throw lastError
    }

    let document
    try {
      document = await response.json()
    } catch (error) {
      lastError = new Error(`npm registry 响应不是有效 JSON：${error.message}`)
      if (attempt < retryDelays.length) continue
      throw lastError
    }

    const remoteIntegrity = document?.dist?.integrity
    if (typeof remoteIntegrity !== 'string' || !remoteIntegrity) {
      throw new Error(`npm registry 没有返回 ${name}@${version} 的 dist.integrity，无法确认内容一致。`)
    }
    if (remoteIntegrity !== integrity) {
      throw new Error(
        `npm 上 ${name}@${version} 已存在，但内容与本次构建不同；不能覆盖已发布版本。\n`
        + `  npm:   ${remoteIntegrity}\n  local: ${integrity}`,
      )
    }
    return { exists: true, url, integrity: remoteIntegrity }
  }

  throw lastError ?? new Error('npm registry 检查未完成。')
}

function writeOutput(key, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
}

async function main() {
  const args = new Set(process.argv.slice(2))
  const known = new Set(['--expect-exists'])
  for (const arg of args) {
    if (!known.has(arg)) throw new Error(`未知参数：${arg}`)
  }
  const expectExists = args.has('--expect-exists')
  const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  const tarball = path.join(root, 'dist', `${artifactBase(packageJson.name, packageJson.version)}.tgz`)
  if (!existsSync(tarball)) throw new Error(`缺少 ${path.relative(root, tarball)}；请先运行 npm run release。`)

  const integrity = integrityForFile(tarball)
  // npm can return "package is being processed" for several minutes, especially
  // for a brand-new package. Keep polling long enough for asynchronous publishes.
  const retryDelays = expectExists
    ? [2000, 5000, 10000, 15000, 20000, ...Array(15).fill(30000)]
    : [2000, 5000]
  console.error(`[npm-check] ${packageJson.name}@${packageJson.version} -> ${buildVersionUrl(packageJson.name, packageJson.version)}`)
  if (expectExists) console.error('[npm-check] waiting up to about 8 minutes for npm processing and registry propagation.')
  const result = await checkPublishedVersion({
    name: packageJson.name,
    version: packageJson.version,
    integrity,
    expectExists,
    retryDelays,
  })
  writeOutput('exists', String(result.exists))
  console.error(result.exists
    ? `[npm-check] npm already has this version with identical tarball integrity.`
    : '[npm-check] version is not published yet.')
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch((error) => {
    console.error(`[npm-check] ${error.message}`)
    process.exit(1)
  })
}
