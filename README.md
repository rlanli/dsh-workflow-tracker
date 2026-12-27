# Workflow tracker · DSH 工作流进度插件

在 DeepSeek Harness 的右侧栏中查看项目的 `WORKFLOW.md`，点亮已完成阶段，并为当前阶段复制一段可直接交给 Claude Code、Cursor、Codex 或其它 AI 助手的独立任务提示词。

插件是**人机协作的进度面板**，不是自动化代理：它只维护文件和生成提示词，不调用任何外部 AI，不另建数据库，也不依赖当前 DSH 会话的聊天记录生成提示词。

![Workflow 面板：第一阶段 done、第二阶段 active、第三阶段 pending](docs/screenshots/workflow-after-advance.png)

上图展示右侧栏中的阶段进度和当前阶段提示词；浅色主题见[截图](docs/screenshots/workflow-light-theme.png)。

## 安装与打开

兼容 DSH `0.3.0-rc.5`（当前 latest）和 `0.4.0-alpha.2`（`engines.dsh: ^0.3.0-rc.5 || ^0.4.0-alpha.2`）。在 DSH 的插件管理器中安装 `dsh-workflow-tracker`，或在终端执行（profile 名以你的 DSH 环境为准）：

```powershell
dsh plugin --profile web add dsh-workflow-tracker
```

更新时执行 `dsh plugin --profile web add dsh-workflow-tracker@latest`，然后重新加载或重启 DSH。`dsh plugin` 会把参数转发给 pnpm；请确保 `pnpm` 在 PATH 中。DSH Desktop 自带 pnpm 但未默认加入 PATH 时，可先把其 `bin` 目录加入当前终端的 PATH，或直接使用已配置 pnpm 的终端。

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

- **步骤条**：位于当前阶段摘要之前，打开面板即可看到全部阶段；已完成、进行中和未开始阶段有清晰的文字和视觉区分，并适配浅色与深色主题。
- **阶段摘要**：显示当前 `active` 阶段序号、标题、目标摘要和完整提示词预览。
- **复制当前阶段提示词**：将预览中的自包含 Markdown 原文写入系统剪贴板，按钮短暂显示“已复制到剪贴板”。预览只是代码块样式，不会把外层预览控件带入剪贴板。
- **标记完成并进入下一阶段**：重新读取磁盘，确认当前 `active` 与页面显示一致后，把当前阶段写成 `done`，把顺序上其后第一个 `pending` 写成 `active`，一次写入并回读校验。没有后续 `pending` 时只完成当前阶段：如果所有阶段都是 `done`，按钮与反馈显示“结束流程／全部阶段已完成”；如果当前阶段之前仍有 `pending`，按钮只说“标记本阶段完成”，反馈会提醒没有 `active` 阶段且仍有未开始阶段，绝不误报全部完成。
- **并发保护**：如果 `WORKFLOW.md` 在页面显示后被外部编辑，推进会被拒绝并显示最新状态，避免覆盖别人的改动。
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
- 写入时只更新相关阶段的 `status`；正文、换行风格（LF/CRLF）、UTF-8 BOM、引号、注释、未知字段、末尾空行和其余 frontmatter 内容保持不变。
- 同一文件的写入按顺序执行；写入后会重新读取并确认目标状态正确、正文未变。失败时返回可展示的原因，不会把整个文件重新序列化。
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

`id`、`title`、`status` 必填；第一条可附带 `project`、`notes`、`workflow`，每条可附带 `goal`、`boundary`、`outputs`、`acceptance` 字符串。仍按 stage `id`/标题匹配正文 H2 小节。此模式只用于恢复显示与复制，frontmatter 解析失败时推进操作始终拒绝写入。

## 权限、隐私与范围

- 项目目录由宿主根据右侧栏所属的 DSH 会话取得；客户端只传 `sessionId`，不能指定任意路径。
- 仅读取/写入配置指定的单个 Markdown 文件；路径限制在项目根目录内，不遍历项目，不读取会话内容。
- 没有 HTTP API、遥测、外发请求或第三方服务。复制操作只写本机剪贴板，由用户自己粘贴到目标 AI 工具。
- 当前版本已知限制：没有 UI 内修改 `workflowFile` 的表单（改 profile 补丁）；没有文件系统监听（使用重新读取按钮）；`status` 必须为无引号纯量；不自动验证外部 AI 产出；没有外部回写 API。

## 许可

插件代码采用 MIT License；内置的第三方 `yaml` 采用其自身 ISC License，见 `vendor/yaml/LICENSE`。
