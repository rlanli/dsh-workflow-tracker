# 分发、迁移与持续更新

插件运行时面（`index.js`、`client.js`、`lib/`、`vendor/`、`cordis.patch.yml`、`locale/`）与每个项目的 `WORKFLOW.md` 是分开的：迁移/更新插件不会接触项目数据，项目文件建议随项目仓库或项目目录备份迁移。

## 1. 当前发行物

发行目录 `dist/` 中有：

| 文件 | 用途 |
|---|---|
| `dsh-workflow-tracker-0.2.0-portable.zip` | 复制到另一台 Windows 电脑的便携包：解压后有 `.tgz`、安装脚本、校验和 README。 |
| `dsh-workflow-tracker-0.2.0.tgz` | 自包含 npm 包；可离线安装，也是上传 npm registry 的同一份归档。 |
| `*.sha256` | 对应归档的 SHA-256。 |
| `latest.json`、`portable/release.json` | 机器可读的发布信息：包名、版本、tgz 文件名、哈希、字节数、DSH 兼容范围。 |
| `install-workflow.ps1` | Windows 一键安装/更新脚本，位于仓库 `scripts/` 与便携包内。 |

当前包名 `dsh-workflow-tracker`、版本 `0.2.0`、`engines.dsh: ^0.4.0-alpha.2`。归档只包含运行所需文件、文档、示例和便携安装脚本；维护用发布脚本在源码仓库的 `scripts/release.mjs`，`test/`、`dist/`、`.git/` 不入 npm 包。`vendor/yaml` 的 ISC LICENSE 已随包附带，`yaml` 自身无运行时依赖。

## 2. 最快迁移到另一台电脑（无需 npm）

1. 复制 `dsh-workflow-tracker-0.2.0-portable.zip` 到另一台电脑并解压。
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
dsh plugin --profile web add "file:E:/path/to/dsh-workflow-tracker-0.2.0.tgz"
```

卸载/换版前可先备份 profile 目录。离线包校验（PowerShell）：

```powershell
(Get-FileHash .\dsh-workflow-tracker-0.2.0.tgz -Algorithm SHA256).Hash.ToLower()
Get-Content .\dsh-workflow-tracker-0.2.0.tgz.sha256
```

## 3. 长期维护：发布到 npm 后其它电脑 `@latest` 同步

`dsh-workflow-tracker` 在准备时的 npm registry 查询为 404（未占用）。npm 名称先到先得；若之后被占用或你想使用自己的 scope，只需把名称改成自己的包名，并同步这三处：

- `package.json` → `name`
- `cordis.patch.yml` → 插件行 `name`
- `client.js` → 顶层 `id` 与 `TAB_ID` 前缀（测试会校验 `id === package.json.name`）

同时更新 `scripts/install-workflow.ps1` 的 `$RegistrySpec` 与文档。`@local/...` 是之前本地 `link:` 的临时名，不能作为公共 registry 包发布。

首次发布（维护机执行一次，需要你的 npm 账号；本环境未登录也不应代你登录/发布）：

```powershell
# 在装有 Node.js 24 与 pnpm 11 的终端中
cd E:\Work\ds_work\dsh-workflow-tracker
npm login
pnpm run release
pnpm publish --no-git-checks
```

发布前可先 `pnpm pack --dry-run` 或检查 `dist/latest.json`。`private` 已移除；没有安装脚本、没有第三方运行时依赖。npm 页面会显示 README、双语标题与图标；`files` 白名单之外的文件不会上传。

发布新版本（推荐流程）：

1. 修改源码/文档，补测试。
2. 在维护机运行 `pnpm run release:patch`（小修复）或 `:minor`、`:major`。脚本会先跑 28 项测试、递增 `package.json` version、重新生成 `dist/*.tgz`、校验和与便携 zip。
3. 可先在两台机器上用新 `.tgz` 做离线验收，再 `pnpm publish --no-git-checks`。发布后不可复用同版本号覆盖；若失败修复后发布新补丁版本。
4. 其它安装运行：

   ```powershell
   dsh plugin --profile web add dsh-workflow-tracker@latest
   ```

   或运行 `install-workflow.ps1 -Profile web -FromRegistry`；然后重新加载/重启 DSH。`@0.2.0` 这类精确版本可用于固定版本/回滚（旧版本仍在 npm 时）。

说明：这不是静默后台自动更新，而是显式、可控的拉取式同步；DSH 在 profile 组合时决定加载哪个版本，所以更新后需让它重新组合（脚本执行的是标准 `dsh plugin add` 流程，重 reload 或重启 DSH 后生效）。共享同一 npm 包名的所有机器在下一次执行更新命令时得到同一版本。

## 4. 使用 Git/GitHub 维护并与私有机同步（npm 的替代）

仓库已初始化本地 Git；推送前把占位远端换为你自己的私有/公开仓库：

```powershell
cd E:\Work\ds_work\dsh-workflow-tracker
git remote add origin git@github.com:<your-account>/dsh-workflow-tracker.git
git push -u origin main --tags
```

以后每次发布：

```powershell
pnpm run release:patch
git add -A
git commit -m "release: v0.2.1"
git tag v0.2.1
git push --follow-tags
```

`dist/` 与 `*.tgz` 被 `.gitignore` 排除，避免二进制归档污染源码历史。可把 `dist/dsh-workflow-tracker-<version>-portable.zip` 附加到 GitHub Releases，或用同一私有网盘/共享目录分发；`latest.json` 提供版本与 SHA-256，其它电脑下载新版后重跑便携脚本即可。这样不用 npm 也能做到“你更新一次源码/发行物，其它 DSH 安装同步取新版”。Git 远端只是备份/协作来源，DSH 实际仍需安装对应 `.tgz` 或 registry 版本。

## 5. 升级、回滚与故障排查

- 更新前记录 `dist/latest.json` 中的版本/哈希；离线安装到各机后可检查已安装 `node_modules/dsh-workflow-tracker/package.json` 的版本。
- 回滚离线：保留上一版 `.tgz`，重新运行 `install-workflow.ps1 -PackagePath <old.tgz> -Profile <name>`，然后重载 DSH。
- 回滚 registry：`dsh plugin --profile web add dsh-workflow-tracker@<old-version>`（仅旧版本仍在 registry）。
- 若更新 DSH 后插件消失：先看新 DSH 的 `docs/upgrade-guide/README.md` 与插件 `engines.dsh`；修复后用 `release:patch` 发版。不要用版本豁免掩盖真实不兼容。
- 安装脚本遇到找不到 DSH 时，用 `-DshCommand` 指定；安装失败时先看 `dsh --version` 与输出。脚本和 tgz 必须放在同一目录，或传 `-PackagePath`。
- 其它电脑安装后，项目内容仍需由其自身 `WORKFLOW.md` 提供；若打开面板显示未找到文件，检查当前 DSH 会话的 cwd 是否为目标项目根目录。

## 6. 本次验证范围

- 本机已将当前运行的 `desktop` profile 与 `web` profile 从旧的 `@local/dsh-workflow-tracker` 链接迁移到新包名；当前桌面 GUI 重新加载后显示 0.2.0，进度与提示词仍正确。
- 在隔离的临时 `DSH_HOME` 中用便携 zip 解压出的脚本安装同一个 `.tgz` 到全新 `web` profile：安装成功，profile `package.json` 记录 `dsh-workflow-tracker: 0.2.0`，`node_modules` 中是归档解包而非源码 `link:`，并含内置 `vendor/yaml`。
- npm 公开 registry 尚未由本次交付代发；`dsh-workflow-tracker@latest` 的在线更新命令需你完成首次 `npm login` + `pnpm publish` 后才可从 registry 拉取。离线迁移不依赖该步骤。
