import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from '../vendor/yaml/dist/index.js'
import {
  applyGithubRepositoryMetadata,
  artifactBase,
  readPackageManifest,
  validateManifest,
  validateReleaseTag,
  verifyArtifacts,
} from '../scripts/check-release.mjs'
import {
  buildVersionUrl,
  checkPublishedVersion,
  encodePackageName,
} from '../scripts/npm-version-state.mjs'
import { packCommand } from '../scripts/release-pack.mjs'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const maintenanceDocs = [
  'ACCEPTANCE.md',
  'COMPATIBILITY.md',
  'DEVELOPMENT.md',
  'DISTRIBUTION.md',
  'RELEASE-LESSONS.md',
  'RELEASE-TUTORIAL.md',
  'UPGRADE-0.4.md',
]
const publicScreenshots = [
  'workflow-flow-view.png',
  'workflow-overview-popover.png',
  'workflow-prompt-view.png',
]
const privateScreenshots = [
  'workflow-0.4-alpha.2.png',
  'workflow-after-advance.png',
  'workflow-initial.png',
  'workflow-light-copied.png',
  'workflow-light-theme.png',
  'workflow-missing-template.png',
  'workflow-plugin-row.png',
  'workflow-readonly-fallback.png',
]
const readWorkflow = (name) => YAML.parse(readFileSync(path.join(repoRoot, '.github', 'workflows', name), 'utf8'))
const readBundlePatch = () => YAML.parse(
  readFileSync(path.join(repoRoot, 'cordis.patch.yml'), 'utf8'),
  { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: value => value }] },
)
const sha256 = (value) => createHash('sha256').update(value).digest('hex')

test('CI runs tests on main pushes and pull requests with read-only permissions', () => {
  const workflow = readWorkflow('ci.yml')
  assert.deepEqual(workflow.on.push.branches, ['main'])
  assert.ok(Object.hasOwn(workflow.on, 'pull_request'))
  assert.equal(workflow.permissions.contents, 'read')
  assert.ok(workflow.jobs.test.steps.some((step) => step.run === 'npm test'))
})

test('release workflow is tag-driven and has npm OIDC plus GitHub Release permissions', () => {
  const workflow = readWorkflow('release.yml')
  assert.deepEqual(workflow.on.push.tags, ['v*'])
  assert.equal(Object.keys(workflow.on).join(','), 'push')
  assert.equal(workflow.permissions.contents, 'read')
  assert.equal(workflow.jobs.release.permissions.contents, 'write')
  assert.equal(workflow.jobs.release.permissions['id-token'], 'write')
  assert.equal(workflow.jobs.release['runs-on'], 'ubuntu-latest')
})

test('release workflow validates the tag, tests, publishes npm, verifies it, and creates a release', () => {
  const workflow = readWorkflow('release.yml')
  const steps = workflow.jobs.release.steps
  const validate = steps.find((step) => step.id === 'release')
  assert.match(validate.run, /check-release\.mjs --tag "\$GITHUB_REF_NAME" --prepare-github-repository/)
  assert.ok(steps.some((step) => step.run === 'npm test'))
  assert.ok(steps.some((step) => step.run === 'npm run release'))
  assert.ok(steps.some((step) => step.run === 'node scripts/check-release.mjs --artifacts'))

  const setupNode = steps.find((step) => step.uses?.startsWith('actions/setup-node@'))
  assert.equal(setupNode.with['node-version'], '24')
  assert.equal(setupNode.with['registry-url'], 'https://registry.npmjs.org')
  assert.equal(setupNode.with['package-manager-cache'], false)
  assert.ok(steps.some((step) => step.run?.includes('npm install --global npm@12.2.3')))

  const npmState = steps.find((step) => step.id === 'npm_state')
  assert.match(npmState.run, /scripts\/npm-version-state\.mjs$/)
  const publish = steps.find((step) => step.run?.includes('npm publish'))
  assert.equal(publish.env.NODE_AUTH_TOKEN, '${{ secrets.NPM_TOKEN }}')
  assert.equal(publish.if, "${{ steps.npm_state.outputs.exists != 'true' }}")
  assert.ok(!publish.run.includes('--provenance'), 'public-repository provenance must stay automatic for private-repository compatibility')
  assert.ok(steps.some((step) => step.run?.includes('scripts/npm-version-state.mjs --expect-exists')))
  assert.ok(steps.some((step) => step.run?.includes('gh release create')))
  assert.ok(steps.some((step) => step.run?.includes('gh release upload')))
})

test('npm manifest is public, testable, and publishes under the expected package name', () => {
  const packageJson = readPackageManifest(repoRoot)
  validateManifest(packageJson)
  assert.equal(packageJson.name, 'dsh-workflow-tracker')
  assert.equal(packageJson.private, undefined)
  assert.deepEqual(packageJson.publishConfig, { access: 'public' })
  assert.equal(packageJson.engines.dsh, '^0.4.0-rc.1')
  assert.match(packageJson.scripts.test, /test\/automation\.test\.mjs/)
})

test('public docs are allowlisted and maintenance material stays out of Git and npm packs', () => {
  const packageJson = readPackageManifest(repoRoot)
  assert.ok(packageJson.files.includes('docs/FORMAT.md'))
  assert.ok(packageJson.files.includes('docs/screenshots/*.png'))
  assert.ok(!packageJson.files.includes('docs'), 'package files must not include the whole docs directory')
  assert.ok(!packageJson.files.some(entry => entry === 'other' || entry.startsWith('other/')))

  const gitignore = readFileSync(path.join(repoRoot, '.gitignore'), 'utf8')
  assert.match(gitignore, /^\/other\/$/m)

  assert.ok(existsSync(path.join(repoRoot, 'docs', 'FORMAT.md')))
  for (const name of publicScreenshots) {
    assert.ok(existsSync(path.join(repoRoot, 'docs', 'screenshots', name)), `missing public screenshot: ${name}`)
  }
  for (const name of privateScreenshots) {
    assert.ok(!existsSync(path.join(repoRoot, 'docs', 'screenshots', name)), `private screenshot leaked into public docs: ${name}`)
  }
  for (const name of maintenanceDocs) {
    assert.ok(!packageJson.files.some(entry => entry.includes(name)), `maintenance doc is in npm files: ${name}`)
    assert.ok(!existsSync(path.join(repoRoot, 'docs', name)), `maintenance doc leaked into public docs: ${name}`)
  }
})

test('bundle patch provides the tracker and the merged workflow-copilot preset', () => {
  const patch = readBundlePatch()
  assert.equal(patch.length, 1)
  const items = patch[0].insert
  assert.deepEqual(items.map(item => item.id), ['dsh-workflow-tracker', 'preset-workflow-copilot'])
  const tracker = items.find(item => item.id === 'dsh-workflow-tracker')
  assert.equal(tracker.name, 'dsh-workflow-tracker')
  assert.equal(tracker.config.workflowFile, 'WORKFLOW.md')

  const preset = items.find(item => item.id === 'preset-workflow-copilot')
  assert.equal(preset.name, '@deepseek-ai/dsh-agent-preset')
  assert.equal(preset.config.id, 'workflow-copilot')
  assert.equal(preset.config.name, '工作流协作')
  assert.match(preset.config.description, /主动推进当前阶段/)
  const plugins = preset.config.plugins
  assert.ok(Array.isArray(plugins) && plugins.length > 0)
  assert.ok(plugins.every(plugin => plugin.name.startsWith('@deepseek-ai/') || plugin.name.startsWith('cordis:')))
  const plugin = id => plugins.find(item => item.id === id)
  for (const required of ['persona', 'progress-updates', 'agent-instructions', 'tool-fs', 'tool-fs-search', 'tool-ask-user', 'tool-todo']) {
    assert.ok(plugin(required), `missing preset plugin: ${required}`)
  }
  assert.equal(plugin('tool-bash').disabled, "process.platform === 'win32'")
  assert.equal(plugin('tool-pwsh').disabled, "process.platform !== 'win32'")
  const persona = plugin('persona').config.prefix
  for (const phrase of [
    'WORKFLOW.md 是唯一的工作流状态源',
    '默认授权你完成当前选中的 active 阶段',
    '每次授权默认只结算一个阶段',
    '下列操作必须先用具体方案取得用户明确同意',
    '小步骤全部勾选只说明这些小步骤完成',
    '回撤必须经用户明确同意',
    '不要把其它分支的工作算进本分支',
  ]) {
    assert.ok(persona.includes(phrase), `persona lost boundary: ${phrase}`)
  }
})

test('release pack runs JS package-manager entries with Node and native executables directly', () => {
  const nodeExecPath = 'C:\\Program Files\\nodejs\\node.exe'
  const options = { platform: 'win32', nodeExecPath, destination: 'dist' }
  const args = ['pack', '--pack-destination', 'dist']
  assert.deepEqual(
    packCommand('C:\\Users\\Admin\\AppData\\Roaming\\npm\\node_modules\\pnpm\\pnpm.exe', options),
    { command: 'C:\\Users\\Admin\\AppData\\Roaming\\npm\\node_modules\\pnpm\\pnpm.exe', args },
  )
  assert.deepEqual(
    packCommand('C:\\Users\\Admin\\AppData\\Roaming\\npm\\node_modules\\pnpm\\bin\\pnpm.cjs', options),
    { command: nodeExecPath, args: ['C:\\Users\\Admin\\AppData\\Roaming\\npm\\node_modules\\pnpm\\bin\\pnpm.cjs', ...args] },
  )
  assert.deepEqual(
    packCommand('C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js', options),
    { command: nodeExecPath, args: ['C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js', ...args] },
  )
  assert.deepEqual(
    packCommand('', options),
    { command: 'pnpm.cmd', args },
  )
  assert.deepEqual(
    packCommand(undefined, { platform: 'linux', destination: 'out' }),
    { command: 'pnpm', args: ['pack', '--pack-destination', 'out'] },
  )
})

test('plugin overview and localized descriptions stay focused on plugin functionality', () => {
  const readme = readFileSync(path.join(repoRoot, 'README.md'), 'utf8')
  const descriptions = ['zh.json', 'en.json'].map((file) => JSON.parse(
    readFileSync(path.join(repoRoot, 'locale', file), 'utf8'),
  ).meta.description)
  const overview = [readme, ...descriptions].join('\n')
  for (const forbidden of [
    'GitHub Actions',
    'NPM_TOKEN',
    'Trusted Publisher',
    'npm publish',
    'pnpm run release',
    'npm test',
    ...maintenanceDocs,
    'link:E:/Work',
    '开发与测试',
    '推送',
    '发布',
  ]) {
    assert.ok(!overview.includes(forbidden), `插件概述不应包含维护或发布信息：${forbidden}`)
  }
  for (const heading of ['## 安装与打开', '## 面板行为', '## 权限、隐私与范围']) {
    assert.ok(readme.includes(heading), `README 缺少功能章节：${heading}`)
  }
})

test('release tag must be the v-prefixed package version', () => {
  assert.doesNotThrow(() => validateReleaseTag('0.2.0', 'v0.2.0'))
  assert.throws(() => validateReleaseTag('0.2.0', '0.2.0'), /完全对应/)
  assert.throws(() => validateReleaseTag('0.2.0', 'v0.2.1'), /完全对应/)
})

test('GitHub repository metadata is canonical and idempotent', () => {
  const packageJson = { name: 'demo-package', version: '1.2.3' }
  const canonical = 'https://github.com/example/dsh-workflow-tracker'
  const first = applyGithubRepositoryMetadata(packageJson, 'example/dsh-workflow-tracker')
  assert.equal(first.changed, true)
  assert.equal(first.canonical, canonical)
  assert.deepEqual(first.packageJson.repository, { type: 'git', url: canonical })
  assert.equal(first.packageJson.homepage, `${canonical}#readme`)
  assert.deepEqual(first.packageJson.bugs, { url: `${canonical}/issues` })

  const second = applyGithubRepositoryMetadata(first.packageJson, 'example/dsh-workflow-tracker')
  assert.equal(second.changed, false)
  assert.ok(!first.packageJson.repository.url.startsWith('git+'))
  assert.throws(() => applyGithubRepositoryMetadata(packageJson, 'not-a-repository'), /owner\/repository/)
})

test('release artifact names support scoped and unscoped packages', () => {
  assert.equal(artifactBase('dsh-workflow-tracker', '0.2.0'), 'dsh-workflow-tracker-0.2.0')
  assert.equal(artifactBase('@example/dsh-workflow-tracker', '1.2.3'), 'example-dsh-workflow-tracker-1.2.3')
})

test('artifact verification checks versions, checksums, and the portable bundle', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'workflow-release-check-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const packageJson = { name: 'demo-package', version: '1.2.3', engines: { dsh: '^0.4.0-alpha.2' } }
  const dist = path.join(root, 'dist')
  const portable = path.join(dist, 'portable')
  mkdirSync(portable, { recursive: true })
  const tarballName = 'demo-package-1.2.3.tgz'
  const tarball = path.join(dist, tarballName)
  const zip = path.join(dist, 'demo-package-1.2.3-portable.zip')
  writeFileSync(tarball, 'tarball')
  writeFileSync(zip, 'portable zip')
  copyFileSync(tarball, path.join(portable, tarballName))
  writeFileSync(path.join(portable, 'install-workflow.ps1'), '# installer')
  const release = {
    name: packageJson.name,
    version: packageJson.version,
    tarball: tarballName,
    sha256: sha256('tarball'),
    bytes: Buffer.byteLength('tarball'),
    engines: packageJson.engines,
  }
  writeFileSync(path.join(dist, 'latest.json'), JSON.stringify(release))
  writeFileSync(path.join(portable, 'release.json'), JSON.stringify(release))
  writeFileSync(`${tarball}.sha256`, `${sha256('tarball')}  ${tarballName}\n`)
  writeFileSync(`${zip}.sha256`, `${sha256('portable zip')}  demo-package-1.2.3-portable.zip\n`)

  assert.deepEqual(verifyArtifacts(root, packageJson), release)
  writeFileSync(zip, 'tampered after checksums')
  assert.throws(() => verifyArtifacts(root, packageJson), /校验文件|内容不一致/)
})

test('npm registry lookup encodes scoped and unscoped package names', () => {
  assert.equal(encodePackageName('dsh-workflow-tracker'), 'dsh-workflow-tracker')
  assert.equal(encodePackageName('@scope/pkg'), '@scope%2fpkg')
  assert.equal(
    buildVersionUrl('@scope/pkg', '1.2.3', 'https://registry.npmjs.org'),
    'https://registry.npmjs.org/@scope%2fpkg/1.2.3',
  )
})

test('npm version lookup distinguishes missing, matching, and conflicting versions', async (t) => {
  const integrity = 'sha512-dGlzdC1pbnRlZ3JpdHk='
  let mode = 'missing'
  let calls = 0
  const server = createServer((request, response) => {
    calls += 1
    if (mode === 'missing') {
      response.writeHead(404, { 'content-type': 'application/json' }).end('{}')
      return
    }
    if (mode === 'unavailable') {
      response.writeHead(500, { 'content-type': 'text/plain' }).end('try later')
      return
    }
    const remoteIntegrity = mode === 'conflict' ? 'sha512-ZGlmZmVyZW50' : integrity
    if (mode === 'delayed' && calls < 3) {
      response.writeHead(404, { 'content-type': 'application/json' }).end('{}')
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ dist: { integrity: remoteIntegrity } }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const registry = `http://127.0.0.1:${server.address().port}/`
  const options = { name: 'dsh-workflow-tracker', version: '0.2.0', integrity, registry, retryDelays: [] }

  assert.deepEqual((await checkPublishedVersion(options)).exists, false)

  mode = 'matching'
  assert.deepEqual(await checkPublishedVersion(options), {
    exists: true,
    url: `${registry}dsh-workflow-tracker/0.2.0`,
    integrity,
  })

  mode = 'conflict'
  await assert.rejects(() => checkPublishedVersion(options), /已存在，但内容与本次构建不同/)

  mode = 'unavailable'
  calls = 0
  await assert.rejects(
    () => checkPublishedVersion({ ...options, retryDelays: [15] }),
    /HTTP 500/,
  )
  assert.equal(calls, 2)

  mode = 'delayed'
  calls = 0
  const delayed = await checkPublishedVersion({ ...options, expectExists: true, retryDelays: [10, 10] })
  assert.equal(delayed.exists, true)
  assert.equal(calls, 3)
})
