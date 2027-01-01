# WORKFLOW.md 数据契约（version 1 / version 2）

本文档是插件与项目工作流描述文件之间的稳定接口。插件不内置任何项目阶段；所有阶段顺序、状态、注意事项、小步骤清单和提示词内容都来自目标项目的 Markdown 文件。小步骤是可选的正文扩展，不改变 `version: 1` / `version: 2` 的既有结构。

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
- `status` 是唯一会被插件写入的 frontmatter 业务字段。未知的 frontmatter 字段合法且会被保留；阶段正文里可选的 `### 执行清单` 是另一类由面板单独写入的小步骤内容，不参与阶段状态校验。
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
- `status` 是唯一会被插件写入的 frontmatter 业务字段；YAML 注释、引号、键顺序、缩进和未知字段保持原样。阶段正文里可选的 `### 执行清单` 由独立的小步骤写入器维护，不改变阶段状态。
- 只有 `status` 应当写为无引号纯量。若写成 `"active"`，读取仍成功，但推进操作会以 `UNSUPPORTED_STATUS_STYLE` 拒绝，避免破坏原格式。

### 提示词模板路径（可选，version 1 / 2 通用）

可在 frontmatter 顶层声明提示词模板路径，让模板选择随项目文件一起版本管理：

```yaml
promptTemplateFile: docs/prompts/workflow-prompt.md
shortPromptTemplateFile: docs/prompts/workflow-short-prompt.md
```

规则：

- 路径相对当前 DSH 会话的项目根目录解析，必须是项目根目录内的 `.md` / `.markdown` 普通文件（最大 64 KiB），不能是绝对路径或通过 `..` 越出项目目录。
- 模板解析优先级：`WORKFLOW.md` frontmatter > profile 插件配置同名字段 > 项目约定路径 `.dsh/workflow-prompt.md` / `.dsh/workflow-short-prompt.md` > 内置默认模板。完整与简短模板分别独立解析。
- 省略字段时继续检查下一优先级；较高优先级明确写了非空路径但文件缺失、读取失败、超限、不是普通文件、为空或路径无效时，直接回退内置模板并记录诊断，不再继续回退下一级，避免来源不明确。
- 显式写为空字符串 `""` 时禁用该级及更低优先级的模板，直接使用内置模板。
- 字段是可选扩展，不影响现有版本 1 / 2 的解析、推进与回滚；状态写入只改 `status`，这些字段保持原样。快照 `promptTemplates.full` / `.short` 的 `kind` 为 `workflow` 时表示来源为 `WORKFLOW.md` 声明。
- 仅修改模板文件内容不会改变 `WORKFLOW.md` 的 revision，需点击“重新读取”或重新打开面板生效；修改 `WORKFLOW.md` 中的模板路径会改变 revision，面板可检测到更新提示，重新读取后生效。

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

### 3.1 小步骤清单（可选）

小步骤是阶段内部的待办事项式执行清单，可供 Agent 或其它协作者明确当前阶段的具体实施方案与待办流程（例如审核不通过时补充修复待办）。每个阶段可以在匹配的 H2 下增加一个或多个小步骤 H3 小节，内容为扁平的 Markdown 任务列表：

```markdown
## layer-detail — 本层细节方案

### 目标
...

### 执行清单
- [ ] 填充细节方案
- [x] 用户审核细节方案
- [ ] 落实代码骨架
- [ ] 用户审核架构实现
- [ ] 登记版本变动
```

约定：

- 小节标题支持 `执行清单`、`小步骤`、`子步骤`、`任务清单`、`子任务`、`检查清单`、`核对清单`，以及英文 `Checklist`、`Substeps`、`Subtasks`（可带括号说明）。
- 任务行使用 `- [ ]` 或 `- [x]` / `- [X]`，也接受 `*`、`+` 作为列表符号和少量缩进；只解析非空文本的行。受支持的小步骤是扁平列表，不表达父子关系或依赖。
- 一个小步骤的完成状态只由它自己的 `[ ]` / `[x]` 决定；可以任意勾选或取消，不要求顺序，也不要求前置项完成。
- 小步骤不写入 frontmatter，不计入阶段 `counts`、流程块状态、分支状态或并行汇合。小步骤全部勾选不会把阶段改为 `done`，阶段完成仍只由用户通过面板推进。
- 面板的 `setStageChecklist` 保存会重写对应阶段的全部小步骤项，允许新增、修改文字、删除、调整顺序；只改动任务行及必要的插入点，保留阶段状态、frontmatter、其它阶段、代码围栏和清单小节中的普通说明文字。
- 如果阶段还没有任何小步骤小节，面板新增小步骤时会在该阶段正文末尾插入 `### 执行清单`；已有小节但任务列表为空时，会在小节标题后插入任务项。
- 任务行中的文字最长 `4000` 字符，单阶段最多 `500` 项；不能包含换行，空文本会被拒绝。
- 保存前按 UTF-8 字节数检查生成后的完整文件；超过 1 MiB 时以 `WORKFLOW_TOO_LARGE` 拒绝且不写入，不只在读取原文件时检查。
- 每个阶段的小步骤独立；更新一个阶段不会影响其它阶段。并行分支阶段与普通阶段使用相同规则。
- 外部 AI 可以按同一约定直接编辑 `WORKFLOW.md`；修改后需在面板重新读取。小步骤写入同样用 revision 拒绝基于旧快照的覆盖；revision 检查与写入之间不是文件系统原子事务，外部工具若在同一极窄窗口内并发写入，仍可能发生覆盖。

## 4. 推进规则

本文“由用户通过面板手动推进、外部 AI/提示词不修改阶段状态”的边界适用于工作流面板和复制给其它 AI 的提示词。用户在 DSH 会话中选择随包提供的「工作流协作」agent 模式并授权时，该模式可以按相同的文件格式、阶段语义和授权边界直接更新 `WORKFLOW.md`；不遵循该模式授权的普通外部 AI 仍不应修改阶段状态。

### 4.1 version 1（线性）

“标记完成并进入下一阶段”只做两步：

1. 当前 `active` 阶段的 `status`：`active` → `done`。
2. 在数组顺序中，从当前阶段之后找到的第一个 `pending` 阶段：`pending` → `active`。

其余阶段（包括当前之前仍为 `pending` 的阶段、中间已经 `done` 的阶段）不变。找不到后续 `pending` 时只完成当前阶段，不再激活其它阶段：

- 若所有阶段都是 `done`，workflow 全部完成；面板的成功反馈为“全部阶段已完成”。
- 若当前阶段之前仍有 `pending`（例如 `[pending, active]` → `[pending, done]`），不会把它偷偷改成 `active`，也不宣称全部完成；面板会说明没有后续待开始阶段且仍有未开始阶段，请用户手动在 frontmatter 设置下一个 `active`。此时 `activeStageId` 为 `null`，提示词为 `null`，再次推进返回 `NO_ACTIVE_STAGE`。

当前一开始就没有 `active` 时同样返回 `NO_ACTIVE_STAGE`，不会擅自选择一个阶段。

宿主在写入前还检查请求携带的 `stageId` 与 `revision`（源文件 SHA-256）。如果页面陈旧或文件被其他工具改过，返回 `STALE_STAGE` / `STALE_REVISION` 与最新快照，避免基于旧快照覆盖；读取校验与写入之间不是跨进程文件锁。多个写入请求按文件串行。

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

### 4.4 小步骤更新（setStageChecklist）

宿主 Remote 方法 `setStageChecklist(sessionId, stageId, items, revision)` 更新一个阶段的执行清单：

- `items` 是完整替换列表，每项必须是 `{ text: string, checked: boolean }`；空文本、换行、非布尔 `checked` 或超过限制会返回 `INVALID_CHECKLIST` / `CHECKLIST_TOO_LARGE`。
- `stageId` 不存在返回 `STAGE_NOT_FOUND`；目标阶段缺少可匹配正文 H2 返回 `STAGE_SECTION_NOT_FOUND`；缺少目标返回 `INVALID_CHECKLIST_TARGET`。
- `revision` 与当前文件不一致时返回 `STALE_REVISION`，不写入文件。多个写入请求按文件串行。
- revision 校验只防止基于旧快照的写入，不提供跨进程文件锁；服务读取校验与写入之间若被外部工具并发修改，仍存在窄窗口风险。
- 只替换任务行或插入任务行；frontmatter 必须逐字节不变。更新后重新解析并校验目标阶段清单与请求一致，否则返回 `VERIFY_WRITE_FAILED` 且不写入。
- 生成后的完整文件超过 1 MiB 时返回 `WORKFLOW_TOO_LARGE`，不写入文件。
- 小步骤变化不改变任何阶段的 `status`、`counts`、活动阶段、并行分支或流程块状态；也不会自动触发 `advance`。
- 成功结果包含最新快照；快照中的完整提示词和简短提示词都由新的小步骤重新生成。

### 4.5 源码读取与保存（getSource / saveSource）

面板顶部提供“流程 / 提示词 / 源码”三个互斥页签；其中源码页提供始终可直接编辑的 `WORKFLOW.md` 整文件编辑器，对应两个按需调用的宿主 Remote 方法；源码不随每 5 秒的 `getState` 轮询返回。

- `getSource(sessionId)` 返回当前项目配置文件中未经解析的完整文本、`workflowFile`、`projectRoot`、`readAt`、源码 revision，以及用于源码视图诊断的 `snapshot`。正常文件返回 `exists: true`；文件不存在返回 `exists: false`、`source: ""`、`revision: null`，用于在面板中新建文件。解析失败的文件仍可读取，以便修复 frontmatter。
- `saveSource(sessionId, source, revision)` 接受完整源码字符串和当前源码的 revision，写入后重新读取并返回最新快照、`source`、`revision` 与 `workflowFile`。客户端不能指定文件路径，目标仍只能是会话项目根目录下由 `workflowFile` 配置的单个 Markdown 文件。
- 保存按 UTF-8 写入用户提交的完整文本，不重排 frontmatter、不规范化换行、不去除或添加 BOM；回读内容必须与提交字符串逐字符一致，否则返回 `VERIFY_WRITE_FAILED`。
- 浏览器文本框会把换行归一化为 LF；面板客户端在字段变化后按原文件的 BOM 和主导换行风格（统一 CRLF 或 LF）重建待保存文本，因此常见统一换行文件编辑后仍保持原有换行。混用多种换行符的文件在首次编辑后会按主导风格统一。
- 若当前文件存在，`revision` 必须等于当前文件全文的 SHA-256；不一致返回 `STALE_REVISION`，不写入。若当前文件不存在，只接受 `revision: null` 来创建文件；其它值返回 `STALE_REVISION`。缺少 revision、源码不是字符串或 revision 非字符串/非 `null` 返回 `INVALID_REQUEST`。
- 原文件或提交文本超过 1 MiB 时返回 `WORKFLOW_TOO_LARGE`，不写入。目标不是普通文件时返回 `WORKFLOW_NOT_FILE`；读写失败返回 `READ_FAILED` / `WRITE_FAILED` / `VERIFY_READ_FAILED`。
- 允许保存暂时无法解析的内容：写入成功后的快照可以是 `error` 或 `fallback`，源码视图保持可编辑并显示解析诊断，用户可以继续修复。保存只更新源码视图，不立即替换流程视图；后续流程加载时才记录历史。是否可推进、回撤或编辑小步骤仍由流程快照状态决定。
- revision 校验、写入与文件队列协调避免基于旧源码的覆盖；与其它写入一样，校验与写入之间不是跨进程文件系统原子事务，外部工具在极窄窗口内并发写入仍可能被覆盖。
- 面板切到源码视图时才调用 `getSource`；该视图始终显示可编辑的整文件文本框，不渲染步骤条、阶段摘要或提示词，只显示源码和解析诊断，并让编辑框占满右侧栏剩余高度。视图切换不丢失未保存草稿；草稿存在时不会自动用磁盘内容覆盖，“放弃修改并重新载入”才会丢弃草稿。保存后不自动替换流程快照，切回流程时走外部更新的提示与重新读取流程。

### 4.6 流程加载历史与回滚（getFlowState / rollbackHistory）

- `getFlowState(sessionId)` 返回 `{ snapshot, history, historyLimit }`，用于面板初始加载和用户点击“重新读取”。每次调用时，如果当前源码 revision 与上一次流程加载的基线不同，就把上一个基线版本放入历史，再更新基线；初始加载只建立基线，不产生历史。
- 每 5 秒的 `getState` 轮询不写历史。面板的推进、回撤和小步骤写入成功后，直接把当前基线同步到写入后的源码，不追加历史；`saveSource` 不更新流程基线，所以源码保存本身不产生历史，只有之后切回流程并实际加载新源码时才记录。
- 历史条目按源码 revision 去重，最新在前，最多保留 `historyLimit` 个；默认 `10`，最大 `100`，无效配置回退到默认值。`history` 只返回 `id`、`revision`、`status`、`readAt`、`recordedAt` 等元数据，历史源码由宿主保存，不随列表返回。
- `rollbackHistory(sessionId, versionId, revision)` 要求当前文件 revision 与流程显示时传入的 `revision` 一致，否则返回 `STALE_REVISION`；目标条目不存在返回 `HISTORY_NOT_FOUND`。它恢复目标源码、回读校验、更新流程快照与基线，并把被替换的当前版本加入历史、移除已恢复的目标条目。因此回滚本身也可以再次回滚。
- 历史保存在宿主进程内存中，按目标文件隔离；不写入项目目录或 profile。重载插件或重启 DSH 后历史清空。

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
- 降级模式下仍会从阶段正文的 `### 执行清单` 读取小步骤用于显示和提示词，但不允许通过面板修改。
- frontmatter 失败且没有可用标记：`status: "error"`，面板显示 `error.code` 与诊断。

降级标记是容错通道，不是第二状态源；正常文件只在 frontmatter 中维护状态。

## 6. 提示词契约

快照为每个 `active` 阶段同时生成完整提示词和简短提示词：`prompt` / `prompts` 对应完整版，`shortPrompt` / `shortPrompts` 对应简短版。`shortPrompt` 与 `prompt` 一样指向文件顺序中的第一个 active 阶段；并行分支可通过 `prompts[stageId]` / `shortPrompts[stageId]` 取得各自版本。

对每个 `active` 阶段生成的完整提示词是完整 Markdown，顶层结构固定为：

1. `# 软件开发任务：<project> — <stage.title>`
2. `## 项目上下文`：项目、workflow/version、工作流文件、阶段位置、`notes` 编号列表。
3. `## 当前阶段的目标与边界`：正文 `goal` / `boundary`。
4. version 2 并行分支阶段还会插入 `## 并行组协作边界`：所属并行组与分支、组内分支/阶段总数、本分支独立推进的边界，以及“本分支完成后仍需等待所有分支完成”。
5. `## 当前阶段执行清单`：当前阶段的 `checklist`（`- [ ]` / `- [x]`）；没有小步骤时说明可自行补充。
6. `## 前置条件检查`：首阶段声明、前置阶段 `done` 声明，或前置未完成提醒。version 2 中分支内阶段只检查同一分支的前一阶段；分支首阶段检查上一流程块（普通阶段或已完成并行组）；并行组之后的普通阶段声明前序并行组全部分支已完成。
7. `## 输出要求与验收标准`：正文 `outputs` / `acceptance`。
8. `## 执行约定`：只做当前阶段、核对现状、逐项自检、汇报产出与验证；允许编辑当前阶段的小步骤并将其勾选为 `- [x]`，但不要修改任何阶段的 `status`，大阶段完成仍由用户在面板确认。

简短提示词同样由当前快照在宿主本地构造，结构为：

1. `# 下一步：<stage.title>`
2. `## 当前下一步`：项目、工作流文件、当前阶段位置、下一步小步骤、`已完成 / 总数` 进度。
3. `## 执行约定`：本次只推进下一条未勾选小步骤，完成后在 `### 执行清单` 中改为 `- [x]`；不要修改阶段 `status`；需要完整目标/边界/产出/验收标准时读取 `WORKFLOW.md` 当前阶段小节。

“下一步”按执行清单顺序取第一条未勾选的小步骤；取消更早项的勾选会让简短提示词重新指向它。所有项都已勾选时，简短提示词提示等待用户确认大阶段或补充新小步骤；没有清单时提示先补充清单。小步骤变化后，宿主从最新文件重新生成两种提示词并随快照返回。

提示词完全由 `WORKFLOW.md` 状态和正文内容在宿主本地构造，不读取聊天上下文、不调用模型或网络、不引用 DSH 私有工具。界面在独立的“提示词”页签中，用一个占满剩余高度、可滚动的等宽 `<pre>` 代码块展示当前选择的版本；复制按钮把同一段原文写入剪贴板，不加额外围栏或 UI 文案。提示词页默认展示完整提示词，可切换到简短提示词；并行分支可按页内分支选择切换当前提示词。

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
| `INVALID_CHECKLIST_TARGET` / `INVALID_CHECKLIST` / `CHECKLIST_TOO_LARGE` / `CHECKLIST_RANGE_ERROR` / `STAGE_SECTION_NOT_FOUND` | 小步骤更新缺少目标、项结构非法、超过数量/长度限制、原始文本范围不符或阶段缺少可匹配正文 H2 |
| `INVALID_REQUEST` | 请求缺少必要参数或参数类型无效（例如源码保存没有提供字符串源码或有效 revision） |
| `HISTORY_NOT_FOUND` | 要回滚的历史版本已不存在或已被更新 |
| `BODY_MARKER_ERROR` | 降级标记本身非法 |
| `INVALID_CONFIG_PATH` / `NO_WORKSPACE` / `SESSION_NOT_FOUND` | 配置、会话或目录不可用 |
| `WORKFLOW_NOT_FOUND` | 推进时文件已不存在 |
| `WORKFLOW_NOT_FILE` / `WORKFLOW_TOO_LARGE` / `READ_FAILED` / `WRITE_FAILED` | 文件系统读写失败或超出限制 |
