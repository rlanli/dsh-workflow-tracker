# 分发、迁移与持续更新

插件运行时面（`index.js`、`client.js`、`lib/`、`vendor/`、`cordis.patch.yml`、`locale/`）与每个项目的 `WORKFLOW.md` 是分开的：迁移/更新插件不会接触项目数据，项目文件建议随项目仓库或项目目录备份迁移。

同一个安装包同时提供 **Workflow 进度面板**和 **「工作流协作」DSH agent 模式**；模式声明已合并进 `cordis.patch.yml`，不再单独分发 `dsh-workflow-copilot-mode`。如果旧 profile 仍安装独立模式包，请先从该 profile 移除它，再安装或升级新版 `dsh-workflow-tracker`，避免两个 bundle 同时声明 `workflow-copilot`。

首次上线时遇到的网络、2FA、OIDC、异步发布等问题及排查过程见 [发布流程复盘](RELEASE-LESSONS.md)。

## 1. 当前发行物

发行目录 `dist/` 中有：

| 文件 | 用途 |
|---|---|
| `dsh-workflow-tracker-0.5.0-portable.zip` | 复制到另一台 Windows 电脑的便携包：解压后有 `.tgz`、安装脚本、校验和 README。 |
| `dsh-workflow-tracker-0.5.0.tgz` | 自包含 npm 包；可离线安装，也是提交给 npm registry 的同一份归档。 |
| `*.sha256` | 对应归档的 SHA-256。 |
| `latest.json`、`portable/release.json` | 机器可读的发布信息：包名、版本、tgz 文件名、哈希、字节数、DSH 兼容范围。 |
| `install-workflow.ps1` | Windows 一键安装/更新脚本，位于仓库 `scripts/` 与便携包内。 |

当前包名 `dsh-workflow-tracker`、版本 `0.5.0`、`engines.dsh: ^0.4.0-rc.1`。清单不含 `private`，`publishConfig.access` 设为 `public`。归档只包含运行所需文件、文档、示例、`cordis.patch.yml` 和便携安装脚本；维护用发布脚本在源码仓库的 `scripts/`，`test/`、`dist/`、`.git/`、`.github/` 不入 npm 包。`vendor/yaml` 的 ISC LICENSE 已随包附带，`yaml` 自身无运行时依赖。

`dist/` 被 `.gitignore` 排除，它是本地便利产物；正式发行由 Release 工作流从标签对应的源码重新构建，并以 GitHub Release 附件里的 `latest.json`/`*.sha256` 为准。

## 2. 最快迁移到另一台电脑（无需 npm 或 GitHub）

1. 复制 `dsh-workflow-tracker-0.5.0-portable.zip` 到另一台电脑并解压。
2. 打开 PowerShell，进入解压目录，执行：

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1 -Profile desktop
   ```

   profile 名以目标 DSH 为准：Desktop 通常是 `desktop`，CLI/Web 通常是 `web`；不传 `-Profile` 时脚本优先用 `DSH_PROFILE` 环境变量、已有 `desktop`/`web` profile，或 Desktop 自带 CLI 的默认值。
3. 完成后重新加载 DSH 窗口，或退出并重启 DSH；展开右侧栏 → **+** → **Workflow**。
4. 项目侧另行迁移各自的 `WORKFLOW.md`（放在项目根目录）；插件不含任何业务项目状态。

脚本仅定位并调用 DSH 自己的 `dsh plugin --profile <name> add ...`；DSH Desktop 即使没有把 `dsh`/pnpm 加入 PATH 也可用。需要覆盖 DSH 可执行路径时：

```powershell
powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1 -Profile web `
  -DshCommand "C:\path\to\dsh.cmd"
```

不用一键脚本时，所有平台可执行：

```text
dsh plugin --profile web add "file:E:/path/to/dsh-workflow-tracker-0.5.0.tgz"
```

卸载/换版前可先备份 profile 目录。离线包校验（PowerShell）：

```powershell
(Get-FileHash .\dsh-workflow-tracker-0.5.0.tgz -Algorithm SHA256).Hash.ToLower()
Get-Content .\dsh-workflow-tracker-0.5.0.tgz.sha256
```

## 3. 自动发布：推送 GitHub 标签 → npm + GitHub Release（推荐）

仓库有两份工作流：

| 工作流 | 触发 | 行为 |
|---|---|---|
| `.github/workflows/ci.yml` | 推送到 `main`、PR、手动 | Node.js 24 上运行测试；仅 `contents: read`，不发布。 |
| `.github/workflows/release.yml` | 推送 `v*` 标签 | 校验标签与版本 → 测试 → 构建 → 发布 npm → 校验 npm 内容 → 创建/更新 GitHub Release。 |

普通分支推送只跑 CI，不会发布 npm。发版用版本标签：`git push origin main --follow-tags` 一条命令把提交和标签一起推送，随即自动发布 npm 并创建 GitHub Release。

### 3.1 首次启用（只需做一次）

1. **创建 GitHub 仓库。** 在 GitHub 新建名为 `dsh-workflow-tracker` 的仓库，不要勾选初始化 README/License/gitignore。建议使用公开仓库，这样才能自动生成 npm provenance；私有仓库也可使用 OIDC 发布，但不会生成 provenance。

2. **给本地仓库添加远端。** 在维护机执行（把 `<OWNER>` 换成你的 GitHub 用户名或组织名）：

   ```powershell
   cd E:\Work\ds_work\dsh-workflow-tracker
   git remote add origin https://github.com/<OWNER>/dsh-workflow-tracker.git
   ```

   已有 `origin` 时用 `git remote set-url origin ...`。本地标签应指向包含当前工作流的最终提交；若重建了提交或标签，请重新核对。

   **仓库元数据与 OIDC 匹配。** npm OIDC 要求 `repository.url` 与 GitHub 仓库精确匹配。本仓库清单已将 `repository.url`、`homepage`、`bugs` 指向 `https://github.com/rlanli/dsh-workflow-tracker`，格式不带 `git+` 前缀或 `.git` 后缀。Release 工作流仍会在 runner 中按 `GITHUB_REPOSITORY` 校验并规范化为当前仓库；这样即使项目被 fork 或改名，发布到相应仓库时也能匹配。若你更改了仓库归属，请同步这些字段并重新运行 `pnpm run release`。

3. **准备首次 npm 发布凭证。** npm 的 Trusted Publisher 只能绑定一个已经存在的包，而 `dsh-workflow-tracker` 尚未发布，因此第一次需要 Token：

   - 登录 [npm](https://www.npmjs.com/)，打开 **Access Tokens → Generate New Token → Granular Access Token**。
   - **Packages and scopes** 选 **All packages**（新包还不在可选列表中），权限选 **Read and write (publish and stage)**；按 npm 页面要求启用 **Bypass two-factor authentication**（CI 无法交互式输入 OTP）。
   - 生成后只显示一次，复制到 GitHub 仓库 **Settings → Secrets and variables → Actions → New repository secret**，名称必须为 **`NPM_TOKEN`**。建议设置较短的有效期。

   这是 [npm 官方 Trusted Publishing 文档](https://docs.npmjs.com/trusted-publishers) 目前未覆盖的“新包第一次发布”引导步骤。工作流不会无条件使用 Token：npm CLI 会先尝试 OIDC，只有 OIDC 不可用时才回退到 `NPM_TOKEN`。

4. **推送并等待首次发布。** 在工作流文件、`package.json` 和标签都就绪后执行：

   ```powershell
   git push -u origin main --follow-tags
   ```

   在 GitHub **Actions → Release** 查看进度。成功后会：
   - 把 `dsh-workflow-tracker@0.5.0` 发布到公共 npm registry（默认 `latest` 标签）；
   - 校验 npm 上版本的 `dist.integrity` 与本地产物一致；
   - 创建 `v0.5.0` GitHub Release，并附上顶层 `.tgz`、`.tgz.sha256`、便携 zip、zip 的 `.sha256` 和 `latest.json`。

   新包第一次发布时，npm 可能先显示 `0.0.0-stage` 处理占位，目标版本要过几分钟才可查询（npm 会提示 “Your package is being processed”）。工作流的 `Verify npm publication` 步骤现在会等待最长约 8 分钟，并以目标版本实际出现且 `dist.integrity` 一致为准。不要把占位版本当成正式发行版。

5. **切换到无长期 Token 的 OIDC。** 首次发布成功后，在 npm 的 `dsh-workflow-tracker` 包页面打开 **Settings → Trusted publishing → GitHub Actions**，填写：

   - Organization or user：`<OWNER>`；
   - Repository：`dsh-workflow-tracker`；
   - Workflow filename：**`release.yml`**（只写文件名，不带 `.github/workflows/` 路径）；
   - Environment name：留空（工作流没有配置 GitHub environment）；
   - Allowed actions：勾选允许直接 **`npm publish`**，不要只选 stage 发布；不要勾选 dist-tag 权限。

   保存后立即删除 GitHub 的 `NPM_TOKEN` Secret。受 npm 的 48 小时限制，新建的 Trusted Publisher 配置必须在大约 2 天内完成第一次成功发布，否则会过期；过期后删除旧配置重新添加。确认 OIDC 真正生效的方法不是重跑已经发布过的旧版本（工作流会跳过已存在版本），而是**删除 Token 后，用下一节流程发布一个新版本**：没有 Token 还能成功发布就证明 OIDC 已生效。之后可在 npm 的 **Settings → Publishing access** 选择 “Require two-factor authentication and disallow tokens”。

工作流的 `id-token: write` 只授予发布 job；`release.yml` 中固定使用 npm CLI `12.2.3`（npm 官方要求可信发布至少 11.5.1、Node 至少 22.14），并使用 GitHub 托管 runner。`npm publish` 不带 `--provenance`：按 npm 文档，公开仓库和公开包的 provenance 会由 OIDC 自动生成，私有仓库不会生成。

### 3.2 以后发布新版本

维护机执行：

```powershell
cd E:\Work\ds_work\dsh-workflow-tracker
pnpm run release:patch
git add -A
git commit -m "release: v0.5.1"
git tag -a v0.5.1 -m "dsh-workflow-tracker v0.5.1"
git push origin main --follow-tags
```

`release:patch` 会先运行全部测试、把 `0.5.0` 增至 `0.5.1`，并在本地重新生成 `dist/`。推送后 Release 工作流会再次测试和构建，然后发布 **`dsh-workflow-tracker@0.5.1`** 并创建 `v0.5.1` Release。`release:minor`、`release:major` 同理。标签必须严格等于 `v<package.json version>`，否则第一个发布检查就会失败。也可以在 GitHub 网页上对相应提交创建并发布新标签，同样会触发工作流。

npm 默认把新版本发布到 `latest`。工作流不自动发布预发布标签（`v0.5.1-beta.1` 这类版本需要另行配置 npm dist-tag）；当前包只使用稳定的 `x.y.z`。

### 3.3 重跑和失败处理

- **同一标签重跑是幂等的。** 工作流用本地 tgz 的 SHA-512 完整性值比较 npm 上该版本；不存在才发布，已存在且内容一致就跳过发布，然后继续校验并创建/更新 GitHub Release。若同版本内容不同，会明确失败，绝不覆盖 npm 上已有版本。
- **只失败在 GitHub Release 步骤：** 重新运行同一标签工作流即可；npm 已被跳过的步骤会跳过，Release 附件会 `--clobber` 更新。
- **测试失败或代码需要修复：** 修复后发布新的补丁版本，不复用已经发布过的 npm 版本号。已公开的 tag 不建议强推或删除，以免版本来源不可追溯。
- **npm 检查提示版本已存在但完整性不同：** 确认是否本地改动未提交、标签是否指向错误提交，或是否有其它发布覆盖了该版本；不要绕过检查。
- **OIDC ENEEDAUTH / 权限错误：** 核对 Trusted Publisher 的 owner、仓库名、workflow 文件名 `release.yml`、环境留空及直接发布权限；核对 npm 包已存在；再看 job 是否确实有 `id-token: write`。`repository.url` 不一致也会导致失败；工作流会自动写成 `https://github.com/<OWNER>/<REPO>`，本地如自行设置请保持同样格式。
- **Token 回退失败：** 确认 `NPM_TOKEN` 是 All packages、Read and write、可绕过 2FA 的 Granular Access Token，且没有过期。

## 4. 其它电脑同步安装与更新

首次发布到 npm 后，任意安装运行：

```powershell
dsh plugin --profile web add dsh-workflow-tracker
```

以后维护机发布新版，其它电脑执行：

```powershell
dsh plugin --profile web add dsh-workflow-tracker@latest
```

Windows 也可运行 `install-workflow.ps1 -Profile web -FromRegistry`；然后重新加载或重启 DSH。固定版本用 `dsh-workflow-tracker@0.5.0`，回滚时指定仍存在于 npm 的旧版本。`release.yml` 创建的 GitHub Release 也提供同一版本的便携 zip，适合无法访问 npm 的电脑。两条渠道都以版本为界，不会后台静默改写其它机器，也不会修改各项目的 `WORKFLOW.md`。

## 5. 手动发布与回滚

只有首次发布前或 GitHub Actions 不可用时才需要手动兜底。手动发布同样先跑 `pnpm run release:patch`，再用有发布权限的 npm 登录状态执行：

```powershell
npm login
pnpm run release
npm publish --access public
```

手动发布不会自动创建 GitHub Release，也不会自动更新标签；之后仍需提交、打标签并推送。配置了 “disallow tokens” 后，长期 Token 和 CI Token 不再可用，应优先修复并重跑工作流，或使用交互式登录/2FA。

升级、回滚与故障排查：

- 更新前记录 GitHub Release 或 `dist/latest.json` 中的版本与哈希；离线安装后在目标机的 `node_modules/dsh-workflow-tracker/package.json` 核对版本。
- 回滚离线：保留上一版 `.tgz`，重新运行 `install-workflow.ps1 -PackagePath <old.tgz> -Profile <name>`，然后重载 DSH。
- 回滚 registry：`dsh plugin --profile web add dsh-workflow-tracker@<old-version>`（仅旧版本仍在 npm 时）。
- 若更新 DSH 后插件消失：先看新 DSH 的 `docs/upgrade-guide/README.md` 与插件 `engines.dsh`；修复后用 `release:patch` 发版。不要用版本豁免掩盖真实不兼容。
- 安装脚本找不到 DSH 时用 `-DshCommand` 指定；安装失败先看 `dsh --version` 与输出。脚本和 tgz 必须放在同一目录，或传 `-PackagePath`。
- 其它电脑安装后项目内容仍需由自身 `WORKFLOW.md` 提供；面板显示未找到文件时，检查当前 DSH 会话的 cwd 是否为目标项目根目录。

## 6. 验证范围

- 自动化测试共 **92 项全部通过**，包括工作流触发/权限、标签与版本一致性、仓库元数据规范化、OIDC 发布步骤、npm 版本完整性、产物校验、模式声明合并和面板自动更新提示的测试；`scripts/release.mjs` 也使用同一测试入口。
- 运行 `node scripts/check-release.mjs --tag v0.5.0 --artifacts` 可核对当前 `dist/latest.json`、对应 `.tgz` 和便携 zip 的校验值。在首次发布之前，对 npm 的版本查询返回 404 属正常；发布后应返回该版本，且 `dist.integrity` 应与 `dist/dsh-workflow-tracker-0.5.0.tgz` 的 SHA-512 完整性值一致。
- GitHub Actions 的实际运行、npm 首次发布、provenance 生成以及 Trusted Publisher 绑定都必须在线完成，本地测试不能替代。首次发布按第 3.1 节准备凭证；发布成功后按第 3.1 节切换 OIDC，再用下一个补丁版本验证。
