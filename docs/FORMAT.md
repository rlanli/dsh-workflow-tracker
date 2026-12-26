# WORKFLOW.md 数据契约（version 1）

本文档是插件与项目工作流描述文件之间的稳定接口。插件不内置任何项目阶段；所有阶段顺序、状态、注意事项和提示词内容都来自目标项目的 Markdown 文件。

## 1. 文件位置与编码

- 默认位置：DSH 会话工作目录（项目根目录）下的 `WORKFLOW.md`。
- 可在插件配置中用 `workflowFile` 指定另一个项目根目录内的相对路径，例如 `docs/WORKFLOW.md`。
- 编码：UTF-8；UTF-8 BOM 与 LF/CRLF 换行都支持，写入时保留原样。
- 文件大小上限：1 MiB。
- YAML frontmatter 必须从文件第一行（允许 BOM）的 `---` 开始，到独占一行的 `---` 结束。正文是从结束分隔线之后开始的全部 Markdown。

## 2. Frontmatter

```yaml
---
workflow: software-dev          # 必填，非空字符串
version: 1                     # 必填，只支持整数 1
project: 示例项目               # 必填，非空字符串
notes:                         # 可选，字符串列表；也可写 notes: []
  - 所有设计文档放在 docs/ 下
  - 实测通过前不登记版本
stages:                        # 必填，非空列表
  - id: arch                   # 必填，匹配 [A-Za-z0-9][A-Za-z0-9._-]*
    title: 整体方案             # 必填，非空字符串
    status: active             # 必填，pending | active | done，不带引号
  - id: verify
    title: 实测验收
    status: pending
---
```

规则：

- `stages` 的顺序就是流程顺序；至少一个阶段，id 不可重复；stage `title` 不必唯一，但正文匹配优先用 `id`。
- 最多允许一个 `active`。`pending` 和 `done` 可以有多个；通常保持一个 `active`，全部完成后全部为 `done`。
- `status` 是唯一会被插件写入的业务字段。未知的 frontmatter 字段合法且会被保留。
- YAML 的注释、引号、键顺序、缩进和空行不会被重写；插件直接替换原文件中状态单词的文本范围。
- 只有 `status` 应当写为无引号纯量。若写成 `"active"`，读取仍成功，但推进操作会以 `UNSUPPORTED_STATUS_STYLE` 拒绝，避免破坏原格式。
- YAML 必须是单个映射。重复键、语法错误、非法类型、无效状态、重复 id、多个 active 会产生明确错误，不猜测或自动修复。

## 3. 正文的阶段说明

正文中每个阶段对应一个二级标题（H2）。标题可以包含 id 和人类可读名称，也可以只用 id，例如：

```markdown
## arch — 整体方案

### 目标
...

### 边界
...

### 必须产出
...

### 验收标准
...
```

匹配优先级：

1. H2 文本以 stage `id` 开头，后面紧跟空白、冒号（`:`/`：`）、破折号（`-`/`–`/`—`）或直接结束。
2. 若没有匹配到 id，则 H2 文本精确等于 stage `title`。

每个 H2 内的三级标题（H3）映射到提示词字段：

| 字段 | 中文标题示例 | 英文标题示例 | 在提示词中的作用 |
|---|---|---|---|
| `goal` | 目标、阶段目标 | Goal、Objective | 当前阶段要达成什么 |
| `boundary` | 边界、职责边界、范围边界 | Boundary、Scope | 做什么、不做什么、禁止抢跑什么 |
| `outputs` | 产出、输出、必须产出、交付物、输出要求 | Outputs、Deliverables | 完成后必须提交的文件/结果 |
| `acceptance` | 验收标准、验收、完成标准 | Acceptance criteria、Definition of done | 如何判断阶段完成 |

说明：

- 标题的 Markdown 强调符号（如 `**目标**`）、编号前缀（如 `1. 目标`）和末尾冒号会被忽略。
- Markdown 围栏代码块里的 `##`/`###` 不会被误认成标题。
- 同一个字段出现多个同义 H3 时，内容按出现顺序拼接。
- 若一个匹配的 H2 内没有任何可识别的小节，则该 H2 其余非空内容作为 `goal` 兜底；若只有无法识别的 H3，则 H3 之前的引言可作为 `goal`。
- 缺失的字段不阻止显示或复制：提示词会使用通用兜底，并在面板显示“当前阶段说明不完整”。建议在项目模板中写全四项。
- 最后一个匹配 H2/H3 的内容可持续到文件末尾或下一个同级/更高级标题；请按正常 Markdown 结构结束每个小节。

正文其余不匹配任何阶段 id/标题的 H2、说明、模板、ASCII 图都合法，并永远不被插件修改。

## 4. 推进规则

“标记完成并进入下一阶段”只做两步：

1. 当前 `active` 阶段的 `status`：`active` → `done`。
2. 在数组顺序中，从当前阶段之后找到的第一个 `pending` 阶段：`pending` → `active`。

其余阶段（包括当前之前仍为 `pending` 的阶段、中间已经 `done` 的阶段）不变。找不到后续 `pending` 时只完成当前阶段，不再激活其它阶段：

- 若所有阶段都是 `done`，workflow 全部完成；面板的成功反馈为“全部阶段已完成”。
- 若当前阶段之前仍有 `pending`（例如 `[pending, active]` → `[pending, done]`），不会把它偷偷改成 `active`，也不宣称全部完成；面板会说明没有后续待开始阶段且仍有未开始阶段，请用户手动在 frontmatter 设置下一个 `active`。此时 `activeStageId` 为 `null`，提示词为 `null`，再次推进返回 `NO_ACTIVE_STAGE`。

当前一开始就没有 `active` 时同样返回 `NO_ACTIVE_STAGE`，不会擅自选择一个阶段。

宿主在写入前还检查请求携带的 `stageId` 与 `revision`（源文件 SHA-256）。如果页面陈旧或文件被其他工具改过，返回 `STALE_STAGE` / `STALE_REVISION` 与最新快照；不会覆盖新内容。多个写入请求按文件串行。

## 5. 失败时的正文降级标记

YAML frontmatter 解析或 schema 校验失败时，插件扫描正文中的 HTML 注释：

```html
<!-- workflow-stage {"id":"arch","title":"整体方案","status":"active","project":"示例项目","notes":["注意事项"],"workflow":"software-dev"} -->
<!-- workflow-stage {"id":"verify","title":"实测验收","status":"pending"} -->
```

- 注释体必须是 `workflow-stage` 后跟单行合法 JSON 对象；字段规则同 stage：`id`/`title`/`status` 必填。
- `project`、`notes`、`workflow` 从第一条标记读取；`goal`、`boundary`、`outputs`、`acceptance` 可作为字符串直接写在任意标记中，也可继续由正文 H2/H3 提供。
- 只有存在至少一条有效标记才可降级；标记的 JSON 无效或字段非法会返回 `BODY_MARKER_ERROR`。
- 降级模式 `status: "fallback"`，只读：提示词、步骤条、摘要可用，但“标记完成”禁用，宿主也拒绝写入。修复 frontmatter 后重新读取即可恢复推进。
- frontmatter 失败且没有可用标记：`status: "error"`，面板显示 `error.code` 与诊断。

降级标记是容错通道，不是第二状态源；正常文件只在 frontmatter 中维护状态。

## 6. 提示词契约

对当前 `active` 阶段生成的文本是完整 Markdown，顶层结构固定为：

1. `# 软件开发任务：<project> — <stage.title>`
2. `## 项目上下文`：项目、workflow/version、工作流文件、阶段位置、`notes` 编号列表。
3. `## 当前阶段的目标与边界`：正文 `goal` / `boundary`。
4. `## 前置条件检查`：首阶段声明、前置阶段 `done` 声明，或前置未完成提醒。
5. `## 输出要求与验收标准`：正文 `outputs` / `acceptance`。
6. `## 执行约定`：只做当前阶段、核对现状、逐项自检、汇报产出与验证、不要修改 `WORKFLOW.md` 的阶段状态。

提示词完全由 `WORKFLOW.md` 状态和正文内容在宿主本地构造，不读取聊天上下文、不调用模型或网络、不引用 DSH 私有工具。界面在一个可滚动的等宽 `<pre>` 代码块中展示全文；复制按钮把同一段原文写入剪贴板，不加额外围栏或 UI 文案。

## 7. 错误代码

| 代码 | 含义 |
|---|---|
| `MISSING_FRONTMATTER` / `UNCLOSED_FRONTMATTER` | 缺少开始或结束分隔线 |
| `YAML_PARSE_ERROR` | YAML 语法错误，`details.line/column` 在可得时给出 |
| `INVALID_FRONTMATTER` / `INVALID_WORKFLOW` / `INVALID_PROJECT` / `INVALID_NOTES` | frontmatter 顶层或元信息类型错误 |
| `UNSUPPORTED_VERSION` | 不是 `version: 1` |
| `INVALID_STAGES` / `INVALID_STAGE` / `INVALID_STAGE_ID` / `INVALID_STAGE_TITLE` / `INVALID_STAGE_STATUS` | stages 结构或字段错误 |
| `DUPLICATE_STAGE_ID` / `MULTIPLE_ACTIVE_STAGES` | 状态歧义 |
| `UNSUPPORTED_STATUS_STYLE` / `STATUS_RANGE_ERROR` / `VERIFY_WRITE_FAILED` | 写入器无法安全定位/验证目标标量，文件未写入 |
| `STALE_REVISION` / `STALE_STAGE` | 页面或文件已陈旧，拒绝覆盖 |
| `NO_ACTIVE_STAGE` | 没有可完成的 active 阶段 |
| `BODY_MARKER_ERROR` | 降级标记本身非法 |
| `INVALID_CONFIG_PATH` / `NO_WORKSPACE` / `SESSION_NOT_FOUND` | 配置、会话或目录不可用 |
| `WORKFLOW_NOT_FOUND` | 推进时文件已不存在 |
| `WORKFLOW_NOT_FILE` / `WORKFLOW_TOO_LARGE` / `READ_FAILED` / `WRITE_FAILED` | 文件系统读写失败或超出限制 |
