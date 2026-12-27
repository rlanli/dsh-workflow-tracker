# WORKFLOW.md 数据契约（version 1 / version 2）

本文档是插件与项目工作流描述文件之间的稳定接口。插件不内置任何项目阶段；所有阶段顺序、状态、注意事项和提示词内容都来自目标项目的 Markdown 文件。

## 1. 文件位置与编码

- 默认位置：DSH 会话工作目录（项目根目录）下的 `WORKFLOW.md`。
- 可在插件配置中用 `workflowFile` 指定另一个项目根目录内的相对路径，例如 `docs/WORKFLOW.md`。
- 编码：UTF-8；UTF-8 BOM 与 LF/CRLF 换行都支持，写入时保留原样。
- 文件大小上限：1 MiB。
- YAML frontmatter 必须从文件第一行（允许 BOM）的 `---` 开始，到独占一行的 `---` 结束。正文是从结束分隔线之后开始的全部 Markdown。

## 2. Frontmatter

### version 1：线性流程

```yaml
---
workflow: software-dev          # 必填，非空字符串
version: 1                     # 必填，整数 1 或 2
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

### version 2：并行分支组

version 2 在顶层 `stages` 列表中允许 `type: parallel` 的并行分支组。分支内部是顺序子流程，分支之间互不依赖；所有分支完成后才继续下一个流程块。

```yaml
---
workflow: software-dev
version: 2                     # 必填，整数 1 或 2
project: 示例项目
notes: []
stages:
  - id: A                      # 普通阶段块，不需要写 type
    title: 共用基础
    status: active
  - type: parallel             # 并行分支组
    id: implementation         # 并行组 id，不能与阶段或其它组 id 重复
    title: 并行业务
    branches:                  # 至少一个分支
      - id: burning            # 分支 id，只在所属组内唯一
        title: 烧录分支
        stages:                # 分支内至少一个阶段
          - id: B1
            title: 烧录方案
            status: pending
          - id: C1
            title: 烧录实现
            status: pending
          - id: D1
            title: 烧录实测
            status: pending
      - id: testing
        title: 测试分支
        stages:
          - id: B2
            title: 测试方案
            status: pending
          - id: C2
            title: 测试实测
            status: pending
      - id: comm
        title: 机台通讯分支
        stages:
          - id: B3
            title: 通讯方案
            status: pending
          - id: C3
            title: 通讯实现
            status: pending
          - id: D3
            title: 通讯示例
            status: pending
          - id: E3
            title: 通讯实测
            status: pending
  - id: F
    title: 管理/调用层
    status: pending
---
```

version 2 规则：

- 顶层 `stages` 列表由“流程块”组成：普通阶段块（`id`、`title`、`status`）或并行组块（`type: parallel`、`id`、`title`、`branches`）。
- 并行组块不能直接包含 `status`；状态属于各分支中的阶段。并行组至少有一个分支，每个分支至少有一个阶段。
- 所有阶段 `id` 全局唯一；并行组 `id` 不能与任何阶段或其它并行组 `id` 重复。分支 `id` 只在所属组内唯一。
- 只支持一层并行组：分支内不能再出现 `type: parallel` 或 `branches`（`UNSUPPORTED_NESTED_PARALLEL`）。
- 除非所有阶段均为 `done`，否则必须恰好有一个进行中的流程块；它之前的块全部 `done`，之后的块全部 `pending`。普通阶段块进行中时，该阶段必须为 `active`。
- 进行中的并行组里，每个尚未完成的分支必须满足 `done* active pending*`，且恰好有一个 `active`；已完成分支全部为 `done`。因此一个进行中的并行组可以同时有多个 `active`（每个未完成分支各一个）。
- 尚未开始的并行组必须所有阶段均为 `pending`；由 `pending` 进入进行中时，所有分支的首阶段一起变为 `active`。
- `pending` 和 `done` 可以出现多个；所有阶段全部 `done` 是合法终态。
- 与 version 1 一样，version 2 不允许整个工作流完全未开始的状态：请先把当前普通阶段或并行组各分支的首阶段设为 `active`。并行组首阶段全部为 `pending` 只允许出现在它还是后续待开始块时。
- `status` 是唯一会被插件写入的业务字段；YAML 注释、引号、键顺序、缩进、未知字段和正文保持原样。
- 只有 `status` 应当写为无引号纯量。若写成 `"active"`，读取仍成功，但推进操作会以 `UNSUPPORTED_STATUS_STYLE` 拒绝，避免破坏原格式。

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

### 4.1 version 1（线性）

“标记完成并进入下一阶段”只做两步：

1. 当前 `active` 阶段的 `status`：`active` → `done`。
2. 在数组顺序中，从当前阶段之后找到的第一个 `pending` 阶段：`pending` → `active`。

其余阶段（包括当前之前仍为 `pending` 的阶段、中间已经 `done` 的阶段）不变。找不到后续 `pending` 时只完成当前阶段，不再激活其它阶段：

- 若所有阶段都是 `done`，workflow 全部完成；面板的成功反馈为“全部阶段已完成”。
- 若当前阶段之前仍有 `pending`（例如 `[pending, active]` → `[pending, done]`），不会把它偷偷改成 `active`，也不宣称全部完成；面板会说明没有后续待开始阶段且仍有未开始阶段，请用户手动在 frontmatter 设置下一个 `active`。此时 `activeStageId` 为 `null`，提示词为 `null`，再次推进返回 `NO_ACTIVE_STAGE`。

当前一开始就没有 `active` 时同样返回 `NO_ACTIVE_STAGE`，不会擅自选择一个阶段。

宿主在写入前还检查请求携带的 `stageId` 与 `revision`（源文件 SHA-256）。如果页面陈旧或文件被其他工具改过，返回 `STALE_STAGE` / `STALE_REVISION` 与最新快照；不会覆盖新内容。多个写入请求按文件串行。

### 4.2 version 2（并行分支组）

选择要完成的阶段：

- 客户端提交当前选中的 `stageId`。同一并行组可能有多个 `active`；未指定 `stageId` 且存在多个 active 时返回 `AMBIGUOUS_ACTIVE_STAGE`。
- `stageId` 当前不是 `active` 时返回 `STALE_STAGE` 与最新 active 列表。
- 没有 `active` 阶段时返回 `NO_ACTIVE_STAGE`。

推进只修改相关阶段的 `status` 标量：

1. 目标 `active` 阶段：`active` → `done`。
2. 普通顶层阶段完成后，按顺序取下一个流程块：
   - 下一个块是普通阶段：该阶段 `pending` → `active`。
   - 下一个块是并行组：每个分支的第一个阶段 `pending` → `active`（可能同时激活多个）。
   - 没有下一个块：工作流全部完成。
3. 并行分支中的阶段完成后：
   - 同一分支还有下一阶段：只激活该分支的下一阶段 `pending` → `active`，不影响其它分支。
   - 完成的是分支最后一个阶段，且同组还有其它分支未完成：只完成该阶段，不激活任何新阶段；面板提示“本分支已完成，等待其它并行分支”。
   - 完成的是同组最后一个未完成分支的最后一个阶段（同组所有阶段均已 `done`）：才把下一个顶层流程块激活；没有下一个块则全部完成。

对 `A → [B1→C1→D1, B2→C2, B3→C3→D3→E3] → F`：

- `A` 完成后 `B1`、`B2`、`B3` 同时为 `active`；`F` 仍为 `pending`。
- `C1` 只依赖同一分支的 `B1`，与 `B2`、`B3` 无关；`C2` 只依赖 `B2`；`C3` 及后续阶段只依赖所在分支的前一阶段。
- 分支尾节点 `D1`、`C2`、`E3` 全部完成后，`F` 才变为 `active`。
- 只有目标 status 文本范围被替换；正文、注释、换行风格（LF/CRLF）、UTF-8 BOM 和其余 frontmatter 内容保持不变。

`advanceWorkflowText` 的 v2 transition 在 v1 的 `completed`、`current` 之外还返回：

- `activated`：本次新激活阶段的数组（可为空、一个或多个）；
- `branch`：被完成阶段所属的并行分支信息，普通阶段为 `null`；
- `branchCompleted`：本次是否完成了某个分支的最后阶段；
- `groupCompleted`：本次是否完成了并行组的最后一个未完成分支。

快照中的 `activeStageIds` 按文件顺序列出所有 `active`；`activeStageId` / `activeIndex` 仍指向第一个 `active`，用于兼容旧读取方。`prompts` 是 `{ stageId: 提示词 }` 映射，包含每个 `active` 阶段；`prompt` 仍等于第一个 `active` 的提示词。`state.blocks` 提供顶层流程块与并行分支的只读摘要（类型、状态、计数、阶段 id 列表）。

### 4.3 回撤（rollback）

已完成阶段可以回撤。宿主 Remote 方法 `rollbackStage(sessionId, stageId, revision)` 调用 `rollbackWorkflowText`：

- 目标阶段必须存在且当前为 `done`；否则返回 `STAGE_NOT_FOUND` / `STAGE_NOT_DONE`。缺少 `stageId` 时引擎返回 `INVALID_ROLLBACK_TARGET`，宿主请求校验返回 `INVALID_REQUEST`。
- 目标阶段从 `done` 恢复为 `active`，其依赖阶段从 `done`/`active` 恢复为 `pending`。原本已经 `pending` 的阶段保持不变。
- version 1 的依赖范围是目标之后的所有阶段。若目标之前仍有另一个 `active` 阶段（跳步完成的历史状态），目标恢复为 `pending` 而不是 `active`，其后的依赖阶段仍恢复为 `pending`，原来的 `active` 保持不变。
- version 2 的依赖范围是同一分支内目标之后的所有阶段，以及并行组之后的所有流程块中的全部阶段。同一并行组内其它分支互相独立，不随本次回撤改变（已完成分支仍可为 `done`，进行中分支仍保持各自的 `active`）。回撤并行组内任意阶段都会重新打开该并行组；若并行组之后已有 `active`/`done` 阶段（例如汇合后的下一阶段），它们会恢复为 `pending`。
- 回撤只替换目标及依赖阶段的 `status` 标量；正文、注释、换行风格、UTF-8 BOM、未知字段和其余 frontmatter 内容保持不变，写入后重新解析验证。
- 回撤结果中的 `rollback` 对象包含：
  - `stage`：被回撤阶段；
  - `status`：回撤后目标阶段状态（`active`，或 version 1 跳步情况下的 `pending`）；
  - `dependents`：本次从 `done`/`active` 改为 `pending` 的依赖阶段（不含目标本身）；
  - `current`：回撤后应聚焦的 `active` 阶段（目标恢复为 `active` 时就是目标；跳步情况下为仍进行中的更早阶段），没有 `active` 时为 `null`；
  - `branch`：目标属于并行分支时的组/分支信息，否则为 `null`。

示例，对 `A → [B1→C1→D1, B2→C2, B3→C3→D3→E3] → F`：

- `F` 已激活时回撤 `B1`：`B1` 恢复为 `active`，`C1`、`D1`、`F` 恢复为 `pending`，`B2/C2/B3/C3/D3/E3` 保持 `done`。
- 同一状态回撤 `D1`：`D1` 恢复为 `active`，`F` 恢复为 `pending`，其它分支保持 `done`。
- 回撤汇合前的阶段（如 `A`）：该阶段恢复为 `active`，其后的并行组全部阶段与后续流程块全部恢复为 `pending`。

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
- 正文标记降级只恢复 version 1 的线性视图，不理解并行组；并行流程的 frontmatter 损坏时应先修复 frontmatter。
- frontmatter 失败且没有可用标记：`status: "error"`，面板显示 `error.code` 与诊断。

降级标记是容错通道，不是第二状态源；正常文件只在 frontmatter 中维护状态。

## 6. 提示词契约

对每个 `active` 阶段生成的文本是完整 Markdown，顶层结构固定为：

1. `# 软件开发任务：<project> — <stage.title>`
2. `## 项目上下文`：项目、workflow/version、工作流文件、阶段位置、`notes` 编号列表。
3. `## 当前阶段的目标与边界`：正文 `goal` / `boundary`。
4. version 2 并行分支阶段还会插入 `## 并行组协作边界`：所属并行组与分支、组内分支/阶段总数、本分支独立推进的边界，以及“本分支完成后仍需等待所有分支完成”。
5. `## 前置条件检查`：首阶段声明、前置阶段 `done` 声明，或前置未完成提醒。version 2 中分支内阶段只检查同一分支的前一阶段；分支首阶段检查上一流程块（普通阶段或已完成并行组）；并行组之后的普通阶段声明前序并行组全部分支已完成。
6. `## 输出要求与验收标准`：正文 `outputs` / `acceptance`。
7. `## 执行约定`：只做当前阶段、核对现状、逐项自检、汇报产出与验证、不要修改 `WORKFLOW.md` 的阶段状态。

提示词完全由 `WORKFLOW.md` 状态和正文内容在宿主本地构造，不读取聊天上下文、不调用模型或网络、不引用 DSH 私有工具。界面在一个可滚动的等宽 `<pre>` 代码块中展示全文；复制按钮把同一段原文写入剪贴板，不加额外围栏或 UI 文案。

## 7. 错误代码

| 代码 | 含义 |
|---|---|
| `MISSING_FRONTMATTER` / `UNCLOSED_FRONTMATTER` | 缺少开始或结束分隔线 |
| `YAML_PARSE_ERROR` | YAML 语法错误，`details.line/column` 在可得时给出 |
| `INVALID_FRONTMATTER` / `INVALID_WORKFLOW` / `INVALID_PROJECT` / `INVALID_NOTES` | frontmatter 顶层或元信息类型错误 |
| `UNSUPPORTED_VERSION` | 不是 `version: 1` 或 `version: 2` |
| `INVALID_STAGES` / `INVALID_STAGE` / `INVALID_STAGE_ID` / `INVALID_STAGE_TITLE` / `INVALID_STAGE_STATUS` | stages 结构或字段错误 |
| `INVALID_BLOCK` / `INVALID_BLOCK_TYPE` / `INVALID_BLOCK_ID` / `INVALID_BLOCK_TITLE` / `INVALID_PARALLEL_BLOCK` | 流程块或并行组块结构错误 |
| `INVALID_BRANCH` / `INVALID_BRANCH_ID` / `INVALID_BRANCH_TITLE` / `INVALID_BRANCH_STAGES` / `DUPLICATE_BRANCH_ID` | 并行分支结构或字段错误 |
| `DUPLICATE_STAGE_ID` / `DUPLICATE_BLOCK_ID` / `MULTIPLE_ACTIVE_STAGES` | id 或状态歧义（`MULTIPLE_ACTIVE_STAGES` 仅用于 version 1） |
| `INVALID_BLOCK_SEQUENCE` / `INVALID_BRANCH_STATE` | version 2 的流程块/分支状态不符合顺序约束 |
| `UNSUPPORTED_NESTED_PARALLEL` | version 2 分支内出现嵌套并行组 |
| `UNSUPPORTED_STATUS_STYLE` / `STATUS_RANGE_ERROR` / `VERIFY_WRITE_FAILED` | 写入器无法安全定位/验证目标标量，文件未写入 |
| `STALE_REVISION` / `STALE_STAGE` | 页面或文件已陈旧，拒绝覆盖 |
| `NO_ACTIVE_STAGE` | 没有可完成的 active 阶段 |
| `AMBIGUOUS_ACTIVE_STAGE` | 有多个 active 分支阶段但请求未指定 `stageId` |
| `STAGE_NOT_ACTIVE` | 请求生成提示词的阶段当前不是 active |
| `INVALID_ROLLBACK_TARGET` / `STAGE_NOT_FOUND` / `STAGE_NOT_DONE` | 回撤缺少目标、目标不存在或目标不是 `done` |
| `BODY_MARKER_ERROR` | 降级标记本身非法 |
| `INVALID_CONFIG_PATH` / `NO_WORKSPACE` / `SESSION_NOT_FOUND` | 配置、会话或目录不可用 |
| `WORKFLOW_NOT_FOUND` | 推进时文件已不存在 |
| `WORKFLOW_NOT_FILE` / `WORKFLOW_TOO_LARGE` / `READ_FAILED` / `WRITE_FAILED` | 文件系统读写失败或超出限制 |
