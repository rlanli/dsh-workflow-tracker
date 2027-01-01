# 工作流面板 · DSH 项目工作流记录、维护与推进插件

## 概述

在 DSH 中记录、维护并协助推进项目工作流：读取 `WORKFLOW.md` 的整体流程、阶段与并行分支，支持阶段推进与回退、提示词复制、源码编辑、搜索、历史回滚和总览导出，并附带“工作流协作”模式。小步骤可作为流程待办，让 Agent 或其他协作者明确当前阶段的实施方案与待办事项；项目发生变更或执行出现问题时，可补充新的修复待办步骤。

面板不调用外部 AI：可以复制提示词给外部 AI 后手动推进，也可以选择「工作流协作」模式让 DSH Agent 在授权范围内直接执行或审查当前阶段进度。

### 快速开始

1. **准备 `WORKFLOW.md`**：复制[三阶段示例](examples/three-stage-project/WORKFLOW.md)或[并行分支示例](examples/parallel-branches/WORKFLOW.md)到项目根目录修改；项目还没有 `WORKFLOW.md` 时，可在面板空白状态点击“复制生成 WORKFLOW.md 的提示词”，让 AI 先确认项目整体方案，再参考[格式说明](docs/FORMAT.md)和模板生成。
2. **打开面板**：在 DSH 会话右侧栏点击 `+` → `工作流面板`，在“流程 / 提示词 / 源码”间切换。
3. **推进流程**：复制提示词交给外部 AI，完成后在流程页标记完成；或在新建会话中选择「工作流协作」模式直接执行。

![流程总览：完整流程图与 SVG/PNG 导出](docs/screenshots/workflow-overview-overlay.png)

![流程页：阶段进度、并行分支、小步骤与完成/回撤](docs/screenshots/workflow-flow-view.png)

更多界面：[完整提示词页](docs/screenshots/workflow-prompt-view.png) · [简短提示词页](docs/screenshots/workflow-prompt-short-view.png) · [总览浮窗](docs/screenshots/workflow-overview-popover.png) · [缺失 WORKFLOW.md 时的生成入口](docs/screenshots/workflow-missing-state.png)

## 安装与打开

要求 DSH `^0.4.0-rc.1`（`engines.dsh: ^0.4.0-rc.1`）。在 DSH 插件管理器中安装 `dsh-workflow-tracker`，或执行：

```powershell
dsh plugin --profile web add dsh-workflow-tracker
```

更新时执行 `dsh plugin --profile web add dsh-workflow-tracker@latest`，然后重新加载或重启 DSH。安装后打开已选择项目目录的 DSH 会话，展开右侧栏点击 `+` → `工作流面板`。面板默认读取项目根目录的 `WORKFLOW.md`；可用 profile 配置项 `workflowFile` 指定其它项目内相对路径。

面板可见时每 5 秒检查 `WORKFLOW.md` 变化并在顶部提示“重新读取”，不会自动覆盖当前内容或草稿。

## 提示词与外置模板

提示词页提供**完整**（自包含任务说明）与**简短**（只给下一步/等待事项和必要规则）两种版本，可按 active 分支切换并一键复制；预览上方显示当前模板来源和回退诊断。

### 方式 1：WORKFLOW.md frontmatter（推荐，最高优先级）

在项目根目录的 `WORKFLOW.md` 顶层声明模板路径：

```yaml
promptTemplateFile: examples/prompts/workflow-prompt.md
shortPromptTemplateFile: examples/prompts/workflow-short-prompt.md
```

路径相对当前项目根目录，必须指向项目根目录内的 `.md` / `.markdown` 普通文件（最大 64 KiB）。保存后点击“重新读取”生效，来源显示“工作流模板 <路径>”。

### 方式 2：项目约定路径（无需配置）

- 完整模板：`.dsh/workflow-prompt.md`
- 简短模板：`.dsh/workflow-short-prompt.md`

### 方式 3：Profile 配置（未写 frontmatter 字段时生效）

在 profile 的 `cordis.patch.yml` 中配置：

```yaml
- id: dsh-workflow-tracker
  config:
    promptTemplateFile: docs/prompts/workflow-prompt.md
    shortPromptTemplateFile: docs/prompts/workflow-short-prompt.md
```

### 优先级与规则

`WORKFLOW.md` frontmatter > profile 配置 > `.dsh` 约定路径 > 内置默认模板；完整与简短模板独立解析。字段省略才继续下一级；明确写了非空路径但文件缺失/无效时直接回退内置并记录诊断，不再回退下一级；显式写 `""` 禁用该级及更低优先级模板。仅修改模板内容后需重新读取或重新打开面板。

![外置模板示例：完整提示词示例与工作流模板来源](docs/screenshots/workflow-prompt-template-view.png)

示例模板见 [examples/prompts/workflow-prompt.md](examples/prompts/workflow-prompt.md) 与 [examples/prompts/workflow-short-prompt.md](examples/prompts/workflow-short-prompt.md)；全部占位符、内置提示词结构与模板示例见 [提示词模板与内置提示词](docs/PROMPT-TEMPLATES.md)。

## 工作流协作模式

本插件同时提供名为「工作流协作」的 DSH agent 模式：新建或打开会话时在模式选择器中选择即可。该模式会在用户授权范围内执行当前阶段并维护 `WORKFLOW.md` 状态与执行清单，每次授权默认只结算一个 active 阶段。只有选择该模式时 Agent 才会直接执行阶段；工作流面板本身不调用外部 AI，手动复制的提示词仍由用户回到面板推进。若之前安装过独立的 `dsh-workflow-copilot-mode`，请先移除。

## WORKFLOW.md 格式

默认读取会话项目根目录的 `WORKFLOW.md`；支持 `version: 1` 线性流程与 `version: 2` 并行分支组，阶段状态只写在 YAML frontmatter 的 `status`（`pending` / `active` / `done`）。面板只改 `status`，正文、注释、换行风格、BOM 与其它字段保持原样；`### 执行清单` 用于维护流程待办小步骤（例如项目发生变更或执行出现问题时补充修复待办），不改变大阶段状态。完整字段、推荐骨架与并行示例见 [WORKFLOW.md 格式](docs/FORMAT.md)，可直接复制的示例见 [三阶段示例](examples/three-stage-project/WORKFLOW.md) 与 [并行分支示例](examples/parallel-branches/WORKFLOW.md)。

## 面板行为

- **流程页**：阶段/并行分支进度、小步骤清单、完成与回撤；顶部“总览”默认打开紧凑浮窗，“放大查看”进入可缩放、可定位节点的完整流程图，可导出 SVG / PNG。
- **提示词页**：完整/简短版本、分支切换与模板来源标签；来源标签与界面控件不进入复制内容。
- **源码页**：直接编辑 `WORKFLOW.md` 原文，保留 BOM/换行与版本冲突保护；可在面板内修复未解析文件。
- **搜索**：流程、提示词、源码页各自支持当前页签搜索（`Ctrl/Cmd+F` 或“搜索”按钮）；源码页提供只读命中片段与定位，不修改草稿。
- **历史回滚**：流程加载外部修改前保留历史版本（默认最多 10 个，可配置 `historyLimit`），支持回滚并再次回滚；历史仅保存在当前 DSH 运行内存。
- **更新与降级**：面板可见时每 5 秒检查 `WORKFLOW.md` revision 并提示更新；文件缺失、解析错误或只读降级会给出诊断，不阻断源码查看与修复。
- 更详细的交互、导出、历史、容错与已知限制见 [面板与行为说明](docs/USAGE.md)。

## 权限、隐私与范围

- 仅读写会话项目根目录内配置的 `WORKFLOW.md` 与可选提示词模板；客户端只传 `sessionId`，不能指定任意路径。
- 没有 HTTP API、遥测、外发请求或第三方服务；面板不调用 AI，复制只写本机剪贴板。

## 许可

插件代码采用 MIT License；内置的第三方 `yaml` 采用其自身 ISC License，见 `vendor/yaml/LICENSE`。
