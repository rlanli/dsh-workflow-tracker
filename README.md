# Workflow tracker · DSH 工作流进度插件

在 DeepSeek Harness 的右侧栏中查看项目的 `WORKFLOW.md`，点亮已完成阶段，并为当前阶段复制一段可直接交给 Claude Code、Cursor、Codex 或其它 AI 助手的独立任务提示词。

插件是**人机协作的进度面板**，不是自动化代理：它只维护文件和生成提示词，不调用任何外部 AI，不另建数据库，也不依赖当前 DSH 会话的聊天记录生成提示词。

![Workflow 面板：第一阶段 done、第二阶段 active、第三阶段 pending](docs/screenshots/workflow-after-advance.png)

上图为实际安装后在 DSH Desktop 的右侧栏实拍：手动推进第一阶段并真正重载页面、重开当前会话后的状态；浅色主题见 [截图](docs/screenshots/workflow-light-theme.png)。

## 安装与打开

### 方式一：便携包离线迁移（另一台电脑立即可用）

把发行目录中的 `dist/dsh-workflow-tracker-0.2.0-portable.zip` 复制到目标电脑并解压，在解压目录打开 PowerShell：

```powershell
powershell -ExecutionPolicy Bypass -File .\install-workflow.ps1 -Profile desktop
```

若目标电脑使用 `web` profile，把 `desktop` 改为 `web`。脚本会自动寻找 DSH 自带的 CLI 与同目录的 `.tgz`，并执行标准的 `dsh plugin --profile <name> add <tgz>`；完成后重载 DSH 窗口即可。找不到 DSH CLI 时可加 `-DshCommand "C:\path\to\dsh.cmd"`。

不使用脚本也可以直接安装（各平台通用）：

```powershell
dsh plugin --profile web add "file:E:/path/to/dsh-workflow-tracker-0.2.0.tgz"
```

`.tgz` 旁边有 `.sha256`，`portable.zip` 内含安装脚本、README、`latest.json`/`release.json`（版本、SHA-256、DSH 兼容范围）。安装包完全自包含，不依赖本机 `link:` 路径；各项目的 `WORKFLOW.md` 仍由项目自身保存。

### 方式二：推送到 GitHub 后自动发布 npm（长期维护推荐）

仓库已包含 GitHub Actions 流水线：推送到 `main` 或提交 PR 时自动测试；推送 `v*` 版本标签时自动校验标签与包版本、测试、打包、发布 npm，并创建附带 `.tgz`、便携 zip 和校验值的 GitHub Release。工作流位于 `.github/workflows/ci.yml` 与 `.github/workflows/release.yml`。

**本次交付尚未推送到 GitHub，也未以你的身份发布 npm。** 首次启用需要创建 GitHub 仓库、配置一次性 npm Token，随后切换到 npm Trusted Publishing（OIDC）；完整步骤见 [分发与维护的自动发布章节](docs/DISTRIBUTION.md)。

首次发布成功后，任意安装只需：

```powershell
dsh plugin --profile web add dsh-workflow-tracker
```

以后你发布新版本，其它电脑同步更新只需：

```powershell
dsh plugin --profile web add dsh-workflow-tracker@latest
```

Windows 便携脚本也可在线更新：`.\install-workflow.ps1 -Profile web -FromRegistry`。版本更新不会修改各项目的 `WORKFLOW.md`。

### 方式三：本地开发使用 `link:`

维护插件本身时仍可直接链接当前源码目录：

```powershell
dsh plugin --profile web add "link:E:/Work/ds_work/dsh-workflow-tracker"
```

当前发行版本为 **0.2.0**（包名 `dsh-workflow-tracker`），`engines.dsh` 为 **`^0.4.0-alpha.2`**，已在 DSH `0.4.0-alpha.2` 中加载验证。DSH 升级适配见 [UPGRADE-0.4.md](docs/UPGRADE-0.4.md)，分发与更新流程见 [DISTRIBUTION.md](docs/DISTRIBUTION.md)。

`dsh plugin` 会把参数转发给 pnpm；请确保 `pnpm` 在 `PATH` 中。DSH Desktop 自带 pnpm 但未默认加入 `PATH` 时，可先把其 `bin` 目录加入当前终端的 `PATH`，或直接使用已配置 pnpm 的终端。

安装后：

1. 在 DSH 中打开一个已选择项目目录的会话。
2. 展开右侧栏，点击标签栏的 **+**，在开始页选择 **Workflow**。
3. 面板读取该会话项目中的 `WORKFLOW.md`；外部修改文件后，点右上角带文字的 **重新读取** 按钮。

不修改 profile 的 `cordis.patch.yml` 也能使用；需要自定义文件路径时，在 profile 自己的补丁层中覆盖插件行的 config：

```yaml
- id: dsh-workflow-tracker
  config:
    workflowFile: docs/WORKFLOW.md
```

`workflowFile` 必须是项目根目录内的相对 Markdown 路径（默认 `WORKFLOW.md`），不能是绝对路径或通过 `..` 越出项目目录。配置是插件级的，对所有会话生效；文件本身仍按各自会话的工作目录解析。

## 数据契约 v1

完整字段说明见 [WORKFLOW.md 格式](docs/FORMAT.md)，可直接复制的三阶段样例见 [examples/three-stage-project/WORKFLOW.md](examples/three-stage-project/WORKFLOW.md)。

核心约定：

- YAML frontmatter 是唯一的状态来源：`version: 1`、`workflow`、`project`、`notes` 和 `stages`。
- 每个 stage 的 `id`、`title`、`status` 必填；`status` 只能是 `pending`、`active`、`done`，且最多一个 `active`。
- 不硬编码任何阶段名或数量。插件只按 `stages` 顺序渲染和推进。
- 正文用与 stage `id` 同名的 H2（如 `## overall-plan`）承载人类可读说明，其下用 `### 目标`、`### 边界`/`### 职责边界`、`### 产出`/`### 必须产出`、`### 验收标准` 描述该阶段。也接受 `Goal`、`Boundary`、`Outputs`、`Acceptance criteria` 等英文标题，以及 H2 精确等于 stage `title` 的写法。
- 若正文缺少某些小节，面板会显示说明不完整的提示，提示词对缺失部分使用通用兜底；建议为每个阶段写全四项。

### 推荐骨架

```markdown
---
workflow: software-dev
version: 1
project: 我的项目
notes:
  - 所有设计文档放在 docs/ 下
  - 实测通过前不登记版本
stages:
  - id: overall-plan
    title: 整体方案
    status: active
  - id: layer-arch
    title: 本层架构方案
    status: pending
  - id: layer-detail
    title: 本层细节方案
    status: pending
---

# 我的项目工作流

## overall-plan — 整体方案

### 目标
明确整体架构组织方式、层/模块职责边界和依赖方向。

### 边界
只定架构与路线图，不展开每层实现细节，不写业务代码。

### 必须产出
- `docs/architecture.md`，含 ASCII 总体架构图、组织方式、实施顺序、待定项
- 层/模块与核心接口职责清单

### 验收标准
- 组织方式、边界、依赖方向和实施顺序清晰
- 用户评审通过并确认可以进入下一阶段
```

frontmatter 中的未知字段会保留并被忽略；`status` 请写成不带引号的纯量，这样写入器才能只替换对应文本片段的字节。

## 面板行为

- **步骤条**：位于当前阶段摘要之前，打开面板即可先看到全部阶段；`done` 使用绿色勾选与绿色徽标，`active` 用品牌色高亮并标记 `aria-current="step"`，`pending` 为灰色。成功、警告与错误的前景色都由主题令牌混合得到，在浅色与深色下保持可读对比度。
- **阶段摘要**：显示当前 `active` 阶段序号、标题、目标摘要和完整提示词预览。
- **复制当前阶段提示词**：将预览中的自包含 Markdown 原文写入系统剪贴板，按钮短暂显示“已复制到剪贴板”。预览只是代码块样式，不会把外层预览控件带入剪贴板。
- **标记完成并进入下一阶段**：重新读取磁盘，确认当前 `active` 与页面显示一致后，把当前阶段写成 `done`，把顺序上其后第一个 `pending` 写成 `active`，一次写入并回读校验。没有后续 `pending` 时只完成当前阶段：如果所有阶段都是 `done`，按钮与反馈显示“结束流程／全部阶段已完成”；如果当前阶段之前仍有 `pending`，按钮只说“标记本阶段完成”，反馈会提醒没有 `active` 阶段且仍有未开始阶段，绝不误报全部完成。
- **并发保护**：请求同时携带阶段 `id` 和文件内容指纹；如果文件已被外部编辑，则拒绝推进并显示最新状态，避免覆盖别人的改动。
- **仅手动推进**：插件没有外部回写 HTTP API、没有文件监听自动推进、不会代替用户确认外部 AI 的产出。
- **不调用外部 AI**：插件没有网络请求或模型调用代码；生成提示词在宿主本地完成。

### 提示词包含什么

生成的提示词以独立 Markdown 文本提供（界面用代码块展示并一键复制），包括：

1. 项目名、工作流名/版本、工作流文件路径、当前阶段的位置。
2. `notes` 中的全部项目注意事项；无注意事项时明确说明。
3. 当前阶段的职责目标与边界（来自正文对应小节）。
4. 前置条件：前一个阶段 `done` 时声明“前置阶段已完成”；否则明确提醒先完成前置阶段；首阶段单独说明。
5. 本阶段必须产出、验收标准，以及面向外部 AI 的执行约定和最终报告要求。
6. 明确的边界：“不要修改 WORKFLOW.md 的阶段状态，完成后由用户回到 Workflow 面板手动推进。”

提示词不包含 DSH 会话 ID、聊天记录、内部工具名或对本插件/特定工具的依赖；只描述目标项目、当前阶段和交付要求。

## 持久化与容错

- 写入直接作用于会话工作目录下的 `WORKFLOW.md`；不写数据库，也不写 profile 状态。
- 写入前用 YAML AST 定位 `stages[*].status` 的标量范围，只替换被推进的两个状态文本。正文、换行风格（LF/CRLF）、UTF-8 BOM、引号、注释、未知字段、末尾空行和其余 frontmatter 内容都保持原样。
- 采用单文件串行写队列；写入后重新解析并确认两个目标状态正确、正文未变。失败时返回可展示的原因，不会把整个文件重新序列化。
- `WORKFLOW.md` 不存在：显示空状态，指引在项目根目录创建。
- 空状态提供“复制三阶段模板”按钮，可把一份合法、带完整目标/边界/产出/验收说明的三阶段样例复制到剪贴板，再由用户自行粘贴保存为项目根目录的 `WORKFLOW.md`。
- YAML 语法/schema 无效：显示错误代码与诊断，不提供推进操作。
- frontmatter 无法解析但正文包含有效标记：只读降级恢复；能复制该阶段的提示词，但**禁用推进**，必须修复 frontmatter。
- 文件超过 1 MiB：拒绝读取并提示；不尝试截断或写入。

### 正文降级标记（只读）

当 frontmatter 损坏时，可在正文放入 HTML 注释，每个阶段一条、JSON 为单行：

```html
<!-- workflow-stage {"id":"overall-plan","title":"整体方案","status":"active","project":"我的项目","notes":["所有设计文档放在 docs/ 下"]} -->
<!-- workflow-stage {"id":"verify","title":"实测验收","status":"pending"} -->
```

`id`、`title`、`status` 必填；第一条可附带 `project`、`notes`、`workflow`，每条可附带 `goal`、`boundary`、`outputs`、`acceptance` 字符串。仍按 stage `id`/标题匹配正文 H2 小节。此模式只用于恢复显示与复制，`advanceStage` 在 frontmatter 解析失败时始终拒绝写入。

## 权限、隐私与范围

- 项目目录由宿主根据右侧栏所属的 DSH 会话取得；客户端只传 `sessionId`，不能指定任意路径。
- 仅读取/写入配置指定的单个 Markdown 文件；路径限制在项目根目录内，不遍历项目，不读取会话内容。
- 没有 HTTP API、遥测、外发请求或第三方服务。复制操作只写本机剪贴板，由用户自己粘贴到目标 AI 工具。
- 宿主源码在 `lib/service.js`，纯解析/提示词/写入逻辑在 `lib/workflow.js`，浏览器 UI 在 `client.js`。`vendor/yaml` 是随包内置的 `yaml` 2.9.1（ISC，保留 LICENSE），因此 `link:` 安装无需在插件目录另行下载依赖。
- 当前版本已知限制：没有 UI 内修改 `workflowFile` 的表单（改 profile 补丁）；没有文件系统监听（使用重新读取按钮）；`status` 必须为无引号纯量；不自动验证外部 AI 产出；没有外部回写 API。

## 开发与测试

纯 Node 测试不需要启动 DSH。使用 Node.js 24（与运行中的 DSH 0.4.0-alpha.2 一致的运行时为 v24.22.3）：

```powershell
cd E:\Work\ds_work\dsh-workflow-tracker
npm test
```

现有 38 项自动化测试全部通过。测试覆盖：真实三阶段样例解析、提示词自包含字段、首阶段/已完成/未完成前置条件、中文与英文正文标题、LF/CRLF/BOM/注释字节保留、最后阶段结束、跳过中间 `done`、`[pending, active] → [pending, done]` 边缘状态的完成文案与按钮意图、空状态三阶段模板本身可被解析、陈旧版本与陈旧阶段拒绝、schema 错误、正文标记只读降级，以及宿主服务的路径限制、缺失文件、并发串行化、超大文件与只读降级回绝。新增的工作流测试还核对了触发条件、最小权限、OIDC 发布步骤、标签与版本校验、npm 已有版本完整性比较及产物校验。宿主文件队列与当前 Web GUI 的实测记录见 [验收记录](docs/ACCEPTANCE.md)。

发布构建（不依赖第三方打包工具）：`pnpm run release` 会运行测试并在 `dist/` 生成 `.tgz`、SHA-256、`latest.json` 与便携 zip（Windows 使用系统 `tar.exe`，Linux/macOS 使用 `zip` 命令）；`pnpm run release:patch`（或 `:minor`、`:major`）先递增版本再打包。推送标签触发 npm 自动发布、GitHub Release、多机更新与回滚步骤见 [DISTRIBUTION.md](docs/DISTRIBUTION.md)。

## 许可

插件代码采用 MIT License；内置的第三方 `yaml` 采用其自身 ISC License，见 `vendor/yaml/LICENSE`。
