# 发布流程复盘与下次检查清单

整理日期：2026-12-27（Asia/Shanghai）。

本次涉及版本：`v0.2.0`、`v0.2.1`、`v0.2.2`（2026-12-26），以及后续兼容性维护 `v0.2.3`（2026-12-27）。

本文记录真实遇到的问题、根因和处理方式；操作步骤的当前版本见 [DISTRIBUTION.md](DISTRIBUTION.md)，开发与测试说明见 [DEVELOPMENT.md](DEVELOPMENT.md)。

## 1. 最终可行的流程

仓库：<https://github.com/rlanli/dsh-workflow-tracker>  
包名单一真源：`package.json` 的 `name`。  
当前工作流：

```text
push main / pull_request
  -> CI：Node.js 24 上运行 npm test，只读权限，不发布

push v* 标签
  -> Release（GitHub 托管 ubuntu runner）
     1. checkout，安装 Node.js 24 和固定版本 npm 12.2.3
     2. 校验标签等于 v<package.json version>
     3. 写入/校正 repository、homepage、bugs 元数据
     4. 运行 65 项测试
     5. 构建 tgz、SHA-256、latest.json、便携 zip
     6. 校验构建产物与校验和
     7. 查询 npm 是否已有该版本
     8. 发布到 npm（优先 OIDC，NPM_TOKEN 只用于首次引导）
     9. 校验 npm 上版本和 dist.integrity
    10. 创建或更新 GitHub Release 并上传 5 个附件
```

关键配置：

- GitHub 仓库公开，默认分支 `main`。
- Release 工作流文件：`.github/workflows/release.yml`，job 权限包含 `contents: write` 和 `id-token: write`。
- npm Trusted Publisher：GitHub Actions，owner `rlanli`，repo `dsh-workflow-tracker`，workflow filename `release.yml`，环境留空，**Allow npm publish** 勾选。
- `NPM_TOKEN` 只在首次发布时临时存在，已验证从 GitHub Actions secrets 删除；之后所有版本由 OIDC 发布。
- `Publishing access` 推荐选 `Require two-factor authentication and disallow bypass 2fa tokens`。该设置不阻止 OIDC；页面也说明所有发布访问选项都兼容 Trusted Publisher。
- `npm publish` 不带 `--provenance`：公开仓库、公开包通过 OIDC 发布会自动生成 provenance；显式传参反而不利于私有仓库复用。
- 包名 `dsh-workflow-tracker`；npm 发布账号与 GitHub owner 不是同一个用户名，配置 Trusted Publisher 时 Organization or user 必须填 **GitHub** 的 `rlanli`。
- npm OIDC 的可信发布要求 npm CLI ≥ 11.5.1、Node ≥ 22.14；本项目在 GitHub Actions 中固定使用 Node.js 24 和 npm 12.2.3。

## 2. 本次发布结果

| 版本 | 发布方式 | 结果 | 经验 |
|---|---|---|---|
| `0.2.0` | 首次引导：带 Bypass 2FA 的 Granular Access Token | 已发布；`latest` 曾指向它 | 没有 provenance；npm 异步处理约 4 分钟，导致后续校验环节失败，重跑后成功 |
| `0.2.1` | 纯 OIDC | 已发布，`provenance=true` | 首次配置 Trusted Publisher 时多次 `ENEEDAUTH`；保存连接并完成本机 2FA 后成功 |
| `0.2.2` | 纯 OIDC | 已发布，`provenance=true` | 清理插件概述，自动发布一次成功 |
| `0.2.3` | 纯 OIDC | 已发布，`provenance=true` | 放宽 `engines.dsh`，同时支持 DSH `0.3.0-rc.5` 与 `0.4.0-alpha.2` |

截至本文整理时，npm `latest` 为 `0.2.3`，npm 版本列表里仍有 npm 自动创建的 `0.0.0-stage` 占位版本；它不是正式版本，`latest` 已正确指向 `0.2.3`。GitHub Release 的最新版本为 `v0.2.3`，附件数 5。

GitHub Release 附件：

- `dsh-workflow-tracker-<version>.tgz`
- `dsh-workflow-tracker-<version>.tgz.sha256`
- `dsh-workflow-tracker-<version>-portable.zip`
- `dsh-workflow-tracker-<version>-portable.zip.sha256`
- `latest.json`

## 3. 遇到的问题、根因和解决方式

### 3.1 GitHub owner 写错，远端仓库不存在

**现象**

- 本地 `origin` 最初写成 `https://github.com/lanli/dsh-workflow-tracker.git`。
- 未登录 API 返回 404；登录后的浏览器里，实际账号是 `rlanli`，`rlanli/dsh-workflow-tracker` 也尚不存在。
- `lanli` 是另一个已存在的 GitHub 账号，不是本次维护账号。

**根因**

- 把 GitHub 用户名漏写字母，凭记忆填写了 remote。

**处理**

- 以实际登录的账号确认 owner。
- 在 GitHub 创建公开空仓库 `rlanli/dsh-workflow-tracker`（不初始化 README）。
- 修正 remote：

```powershell
git remote set-url origin https://github.com/rlanli/dsh-workflow-tracker.git
git remote -v
```

**下次注意**

- 写 remote 前先确认登录账号；`git remote -v` 不能证明远端属于你。
- 空仓库可直接推送；如果远端有 README，先处理首次推送冲突。

### 3.2 GitHub 连接超时，Git 没有使用系统代理

**现象**

- `git ls-remote`、`git push` 报 `Failed to connect to github.com port 443 ... timed out`。
- 浏览器可访问 GitHub，本机 Clash 的系统代理已开启。

**根因**

- PowerShell/浏览器走系统代理，但 Git 的 libcurl 不自动读取 Windows 系统代理。
- 本机可用代理端口为 `127.0.0.1:7890`。

**处理**

- 仅对当前仓库设置本地代理（不写进版本库）：

```powershell
git -C E:\Work\ds_work\dsh-workflow-tracker config --local http.proxy http://127.0.0.1:7890
```

- 代理端口以本机实际监听端口为准；代理关闭后若 Git 连不上，需要清除或更新该配置。
- npm 网页与 npm registry 是不同服务；npm CLI 访问 registry 正常不代表网页注册/登录也能通过。

**下次注意**

- 遇到 GitHub 超时先区分“账号/认证问题”和“网络问题”。
- 不要把代理地址、密码或 Token 写进仓库文件和提交历史。

### 3.3 npm 网页注册受访问限制，远程桌面无法使用安全密钥

**现象**

- npm 注册页出现“访问暂时受限”、reCAPTCHA、IP 与网络机器人相同等提示。
- 保存 Trusted Publisher 时 Windows 弹出“没有可用的通行密钥”，无法完成验证。

**根因**

- npm 网站人机验证对共享代理出口 IP、浏览器拦截脚本或异常环境较敏感。
- 远程桌面会话里，本机 Windows Hello/通行密钥可能不可用；安全密钥也可能无法透传。
- 本次最终确认是远程控制环境导致 2FA 验证无法完成；换到本机操作后成功。

**处理**

- 注册/登录 npm 网页时，换用干净网络（手机热点或其它稳定出口），暂时关闭代理，或在浏览器中关闭拦截扩展开启正常窗口。
- 优先使用常规浏览器；若只是登录已有账号，去 `/login`，不要走 `/signup`。
- 2FA 必须在本机能访问的已注册设备上完成；远程操作时改回本机，或使用已绑定的手机/实体安全密钥。
- 成功后及时确认 Trusted Publisher 的已保存条目，而不是停留在填写表单页面。

### 3.4 首次发布需要临时 Token，但新包还不能配置 Trusted Publisher

**现象**

- npm 的 Trusted Publisher 只能在已存在的包上配置。
- 新包首次发布前，OIDC 无包可绑定。

**处理**

- 首次用临时 Granular Access Token 引导发布。
- Token 的推荐配置：
  - Token name：例如 `dsh-workflow-tracker bootstrap`
  - Expiration：7 天或更短
  - Packages and scopes：**All packages**（新包还不在单包列表中）
  - 权限：**Read and write (publish and stage)**
  - Organizations：**No access**
  - 勾选 **Bypass two-factor authentication (2FA)**
- 将 Token 作为 **Repository secret** `NPM_TOKEN` 加入 GitHub Actions secrets，不要放 Environment secret 或 Variables。
- 首次发布成功后立即配置 Trusted Publisher，再删除 `NPM_TOKEN`，用下一个补丁版本验证 OIDC。

**注意事项**

- npm 官方文档已说明：Bypass 2FA Token 的直接发布能力正在被限制，计划在 2027 年初逐步移除；不要把它当作长期方案。
- 不要把 Token 发给助手、写在聊天、脚本、`.npmrc` 提交文件或仓库文档里。Token 只在 npm 页面生成时显示一次。

### 3.5 NPM_TOKEN 发布报 E403：2FA 或 Bypass 不满足

**实际错误**

```text
npm error code E403
npm error 403 403 Forbidden - PUT https://registry.npmjs.org/dsh-workflow-tracker
npm error Two-factor authentication or granular access token with bypass 2fa enabled is required to publish packages.
```

**根因**

- 首次添加的 Token 没有被 npm 认定为“启用 Bypass 2FA 的可直接发布 Token”。
- 更新 Secret 后仍然报错，换用带 Bypass 的新 Token 后，发布步骤才成功。

**处理**

- 删除旧 Token，重新生成 Granular Access Token；务必确认 **Bypass two-factor authentication (2FA)** 开关实际处于开启状态，再点击生成。
- 更新 GitHub 的 `NPM_TOKEN` 后，重跑失败的 Release 工作流；不需要重新推标签。
- 日志里的 `npm notice npm tokens that bypass 2FA are being restricted ...` 只是通用提醒，不能单独判断失败根因；要看真正的 `npm error code`。

**下次注意**

- 不要只确认“Token 被工作流读到了”。日志中出现 `HAS_NPM_TOKEN: true` 只说明 Secret 存在，不代表 Token 具备 Bypass 权限。
- 账号本身应已启用 2FA。若出现已知的绕过失败，先核对账号 2FA、Token 勾选和到期时间。

### 3.6 纯 OIDC 发布报 ENEEDAUTH：Trusted Publisher 没有真正保存

**实际错误**

```text
npm error code ENEEDAUTH
npm error need auth This command requires you to be logged in to https://registry.npmjs.org/
```

**排查过程**

- 确认了 GitHub 的 `NPM_TOKEN` 已删除。
- 确认工作流有 `id-token: write`。
- 确认 `repository.url` 与 GitHub 仓库一致。
- 日志显示 `NODE_AUTH_TOKEN` 为空，npm 没有可使用的外部 Token。
- 问题最终定位在 npm Trusted Publisher：只填了表单，但还没完成 `Set up connection` 的保存交互；该操作需要完成 2FA。

**处理**

- 在 npm 包页面 **Settings → Trusted publishing → GitHub Actions** 填写：
  - Organization or user：`rlanli`
  - Repository：`dsh-workflow-tracker`
  - Workflow filename：`release.yml`（不是完整路径）
  - Environment name：留空
  - Allowed actions：勾选 **Allow npm publish**
- 点击 **Set up connection** 并完成 2FA。远程桌面无法使用安全密钥时，换到本机完成。
- 保存后刷新页面，确认 Trusted Publisher 区域显示已保存的配置条目；必要时用 `npm trust list dsh-workflow-tracker`（已登录 npm 且有发布权限时）核对。
- 在 GitHub 上重跑同一标签的失败工作流即可。

**下次注意**

- 本地 `npm` CLI 没登录不是问题；CI 用的是 GitHub OIDC，不需要 `npm login`。
- `Trusted Publisher` 与 `Publishing access` 是两个独立设置；后者选最严格项不会阻断 OIDC。
- 如果工作流使用了委托工作流或 `workflow_dispatch`，npm 对 workflow 文件名/调用的校验有额外限制；本项目只使用标签 push 的单个 `release.yml`。

### 3.7 发布成功但校验失败：npm 异步处理需要等待

**现象**

- `Publish to npm` 成功，日志出现：

```text
npm notice Your package is being processed and may take a few minutes to become available.
+ dsh-workflow-tracker@0.2.1
```

- 紧接着 `Verify npm publication` 轮询 npm，仍返回 404，导致 Release job 失败。
- npm 版本页暂时显示 `0.0.0-stage` 占位版本；但账号的 Staged Packages 中没有待审核项，几分钟后目标版本自动可查。

**根因**

- npm 对新发布版本的处理不是即时的。
- 首次把 `0.0.0-stage` 占位误判成“需要人工暂存审核”，让排查绕了一圈。后续确认：直接 `npm publish` 的日志是 `+ package@version`，没有 `(staged)` 标记；Staged Packages 也没有待审核项；目标版本最终自动出现。

**处理**

- 不重复发布；等待目标版本可查并校验 `dist.integrity`。
- 已把 `scripts/npm-version-state.mjs` 的 `--expect-exists` 轮询延长为最长约 8 分钟（约 502 秒的重试间隔）。
- 发布步骤成功后如果校验仍失败，先重新运行失败的 Release job（GitHub Actions → Re-run failed jobs），不要重新推标签。

**如何区分真实暂存审核**

- 直接 `npm publish`：日志应为 `+ package@version`；不会出现 `(staged with id ...)`。
- `npm stage publish` 或仅 stage 权限：需要人工审核，npm 的 Staged Packages 页面有对应版本。
- 人工批准需要 2FA，可用 npmjs.com 的 Staged Packages 页面或 `npm stage approve <stage-id>`；工作流无法代替人工完成这一步。
- 不要仅根据 `0.0.0-stage` 占位版本下结论。

### 3.8 标签必须指向最终提交，且必须等于包版本

**现象/风险**

- 发布工作流由标签触发，检出的是标签指向的提交。
- 最初本地标签指向的提交还没有后续添加的 workflow/配置；如果直接推送，发布工作流可能不会出现或使用旧代码。
- 工作流第一步严格校验 `tag === "v" + version`，不一致会直接失败。

**处理**

- 所有内容、版本号和测试都准备好后再打标签。
- 标签尚未推送到远端时，如发现遗漏，可以本地移动标签后重新推送；**已经推送到远端并开始发布或已发布后，不要重写标签**，改用新补丁版本。
- 本次做法：先提交并推送 `main`，确认 CI 成功后再推送标签。这比一条 `git push --follow-tags` 更便于在发布前发现问题。

### 3.9 不是所有失败都需要重推标签

**现象**

- `NPM_TOKEN` 权限失败、OIDC `ENEEDAUTH`、npm 异步校验失败，都会让 GitHub 上留下一个失败的 Release run。
- 标签和提交未变时，重新运行同一 run 即可再次执行失败步骤。

**处理**

- 在 GitHub Actions 打开失败的 Release run，点击 **Re-run failed jobs**。
- 或使用 GitHub CLI：`gh run rerun <run-id> --failed`。
- 本次 0.2.0 第 4 次运行、0.2.1 第 3 次运行才成功；重跑成功后，之前因失败而被跳过的后续步骤会继续执行。
- 只有代码或标签本身不匹配时，才需要新提交/新版本/新标签。

### 3.10 npm 与 pnpm 打包哈希可能不同

**现象/风险**

- 本地用 `pnpm run release:patch` 生成的 `.tgz`，与 CI 中 `npm run release` 生成的 `.tgz` 字节大小/哈希可能不同（本次 0.2.1、0.2.2 已观察到差异）。
- 两者的运行内容相同，但归档格式可能受调用方式影响。

**处理**

- 以 GitHub Release 中 CI 构建并由 npm 发布的附件、附件 `.sha256` 和 `latest.json` 为准。
- 工作流内部的完整性校验会拿 CI 自己构建的 tgz 与 npm registry 的 `dist.integrity` 比较，不能拿本地 pnpm 生成的哈希去判断 CI 失败。
- 若未来需要本地与 CI 字节级一致，建议统一 `release.mjs` 的打包工具为同一 npm 版本，或在文档中明确本地 artifacts 仅供离线验证。

### 3.11 发布信息不要进入插件「概述」

**现象**

- DSH 插件详情页在未声明 `meta.detail` 时回退显示包 README。
- README 曾包含 GitHub Actions、npm Token、Trusted Publisher、发布流程、测试与构建等维护说明，导致插件概述混入与功能无关的内容；npm 包页的 README 也会显示这些内容。

**处理**

- README 只保留安装/更新、功能使用、格式、行为、隐私和限制、许可。
- 推送/发布/测试/构建/开发安装说明移到 [DEVELOPMENT.md](DEVELOPMENT.md) 和 [DISTRIBUTION.md](DISTRIBUTION.md)。
- `locale/*.json` 的 `meta.title` / `meta.description` 和 `package.json` 的 `description` 也保持功能导向。
- 自动发布一次新补丁版本（本次 `0.2.2`）以更新 npm 包与其它 DSH 安装的 README；README 和 locale 概述没有版本号和发布流程内容。
- 测试中增加“概述不得含发布/维护关键词”的检查，当前测试总数为 39。

### 3.12 版本号与文档同步

**经验**

- `release:patch` 只自动递增 `package.json` 版本并重新构建；不会自动修改文档里的版本号、artifact 文件名或发布示例。
- 每次发版前检查 `docs/DISTRIBUTION.md` 的当前版本、artifact 名和示例命令。README 已不再写死版本号。
- `package.json` 里 `repository.url` 必须是 GitHub 仓库地址的普通 HTTPS 形式，不带 `git+` 或 `.git` 后缀更稳妥；工作流也会用 `GITHUB_REPOSITORY` 校正发布时的元数据。
- npm 仍可能对 `repository.url` 做 `git+https://...git` 的规范化警告；本次包内容完整性和 npm registry 校验均正常，不要把该 warning 当作发布失败。

## 4. 下次发版检查清单

发版前：

- [ ] `git status` 干净，分支为 `main`。
- [ ] 已阅读本次相关改动；README 仍仅包含功能/安装/使用/限制内容。
- [ ] 已更新文档中当前版本、artifact 名和示例（如果文档硬编码了版本）。
- [ ] `npm test` 通过（当前 65 项）；需要时运行 `pnpm run release` 本地构建。
- [ ] 确认 npm 包页面的 Trusted Publisher 条目仍存在：`rlanli`、`dsh-workflow-tracker`、`release.yml`、环境为空、允许 `npm publish`。
- [ ] 确认 GitHub Actions secrets 中没有 `NPM_TOKEN`，本次走纯 OIDC。
- [ ] 当前 npm 账号可以完成 2FA，并且本机可用相应的安全密钥/通行密钥（不要只依赖远程桌面会话）。
- [ ] 版本号已递增且是稳定 `x.y.z`；标签准备为 `v<version>`。

提交与发布：

```powershell
cd E:\Work\ds_work\dsh-workflow-tracker
pnpm run release:patch
git add -A
git commit -m "release: v0.2.4"
git tag -a v0.2.4 -m "dsh-workflow-tracker v0.2.4"
git push origin main
# 等 main 的 CI 通过后再推标签
git push origin v0.2.4
```

发布后：

- [ ] GitHub Release 工作流所有步骤为绿色（npm publish、Verify 和 GitHub Release 都成功）。
- [ ] npm 上目标版本可查，`latest` 指向新版本。
- [ ] npm 版本 `dist.integrity` 与 CI 构建产物一致；公开仓库/包时检查 `provenance=true`。
- [ ] GitHub Release 有 5 个附件。
- [ ] 安装验证：`dsh plugin --profile web add dsh-workflow-tracker@latest`，然后重载 DSH。
- [ ] 如果只改了文档但仍需更新 npm 包/概述，发布补丁版本；仅提交 main 不会更新 npm 上的 README。

## 5. 命令速查

```powershell
# 当前状态
git status --short --branch
git remote -v
git log --oneline --decorate -8
git ls-remote --tags origin

# 本地代理（仅在本机网络需要时）
git config --local --get http.proxy
# git config --local http.proxy http://127.0.0.1:7890

# 测试与本地构建
npm test
pnpm run release:patch

# 查看 npm 版本、时间、完整性
npm view dsh-workflow-tracker version dist-tags --json
npm view dsh-workflow-tracker@0.2.3 dist.integrity dist.attestations --json

# 重跑失败的工作流（需已认证的 GitHub CLI）
gh run list --limit 5
gh run rerun <run-id> --failed

# 查看可信发布关系（需已登录的 npm CLI）
npm trust list dsh-workflow-tracker
```

GitHub Actions 可手动检查：

- <https://github.com/rlanli/dsh-workflow-tracker/actions>
- npm 包：<https://www.npmjs.com/package/dsh-workflow-tracker>
- latest GitHub Release：<https://github.com/rlanli/dsh-workflow-tracker/releases/latest>
- npm 发布的官方说明：[Trusted publishing](https://docs.npmjs.com/trusted-publishers)、[Creating and viewing access tokens](https://docs.npmjs.com/creating-and-viewing-access-tokens)、[Staged publishing](https://docs.npmjs.com/staged-publishing)、[About access tokens](https://docs.npmjs.com/about-access-tokens)。

## 6. 不要做

- 不要把 Token、密码或验证码写进聊天、文档、脚本或 Git 提交。
- 不要用 `pnpm publish` 代替 `npm publish` 来做 npm OIDC 发布；本仓库的发布步骤明确使用 npm CLI。
- 不要通过 `NPM_TOKEN` 的 `HAS_NPM_TOKEN: true` 推断权限正确；以 npm 发布步骤实际成功和 provenance 为准。
- 不要因为 `0.0.0-stage` 占位就认定需要人工审核；先看发布日志是否有 `(staged)`、Staged Packages 是否有待审核版本。
- 不要在 Trusted Publisher 未保存、未完成 2FA 时删除 Token 后就放弃；删除 Token 后仍应继续保存连接并重跑。保存后一定要看到已配置条目。
- 不要覆盖已发布的 npm 版本；修复代码后递增新版本。
- 不要用维护内容污染 README/插件概述；维护说明放 `docs/`，README 只描述插件本身。

## 7. 可改进项（供后续维护者参考）

- 把 `release.mjs` 的打包统一到一个 npm CLI 版本，减少本地 pnpm 构建与 CI npm 构建的字节差异。
- 继续观察 npm 对 Bypass 2FA Token 直接发布的弃用进度；本项目已经切到 OIDC，不依赖该能力。
- 目前首次发布后的校验在 CI 内最多等待约 8 分钟；若 npm 进一步拉长处理时间，可再调整 `scripts/npm-version-state.mjs`，但不要缩短到无法覆盖异步处理。
- 定期核对 npm Trusted Publisher 和 GitHub Actions 权限；OIDC 配置可以在包页面继续维护，但不应重新启用长期 Token。
