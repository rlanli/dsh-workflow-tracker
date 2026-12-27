# Workflow tracker · DSH 工作流进度插件

在 DeepSeek Harness 的右侧栏中查看项目的 `WORKFLOW.md`，点亮已完成阶段，并为当前阶段复制一段可直接交给 Claude Code、Cursor、Codex 或其它 AI 助手的独立任务提示词。

插件是**人机协作的进度面板**，不是自动化代理：它只维护文件和生成提示词，不调用任何外部 AI，不另建数据库，也不依赖当前 DSH 会话的聊天记录生成提示词。

version 1 是线性流程；version 2 支持**并行分支组**：每个分支内部按顺序推进、分支之间互不依赖，可以任意选择先后或同时进行，所有分支完成后统一汇合到下一阶段。已完成的阶段可以回撤，并同步回退依赖它的步骤。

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

## 数据契约 v1 与 v2

完整字段说明见 [WORKFLOW.md 格式](docs/FORMAT.md)，可直接复制的三阶段线性样例见 [examples/three-stage-project/WORKFLOW.md](examples/three-stage-project/WORKFLOW.md)，并行分支组样例见 [examples/parallel-branches/WORKFLOW.md](examples/parallel-branches/WORKFLOW.md)。

核心约定：

- YAML frontmatter 是唯一的状态来源：`version`、`workflow`、`project`、`notes` 和 `stages`。
- `version: 1` 是线性流程：每个 stage 的 `id`、`title`、`status` 必填；`status` 只能是 `pending`、`active`、`done`，且最多一个 `active`。
- `version: 2` 允许并行分支组：分支内顺序推进，分支之间互不依赖，所有分支完成后才继续后续流程块。
- 不硬编码任何阶段名或数量。version 1 按 `stages` 顺序渲染和推进；version 2 按顶层流程块顺序推进，并行组内按分支顺序推进。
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

### 并行分支组（version: 2）

```yaml
---
workflow: software-dev
version: 2
project: 我的项目
notes: []
stages:
  - id: A
    title: 共用基础
    status: active
  - type: parallel
    id: implementation
    title: 并行业务
    branches:
      - id: burning
        title: 烧录分支
        stages:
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

这条工作流的推进语义：

1. `A` 完成后，`B1`、`B2`、`B3` 同时变为 `active`，三个分支可以任意选择先后或同时推进。
2. `C1` 只依赖同一分支的 `B1`，与 `B2`、`B3` 无关；`C2` 只依赖 `B2`；`C3` 及后续阶段只依赖所在分支的前一阶段。
3. 每个分支的阶段按 `B1 → C1 → D1`、`B2 → C2`、`B3 → C3 → D3 → E3` 顺序推进，插件每次只激活同一分支的下一阶段。
4. 一个分支的尾节点完成而其它分支尚未完成时，只完成该阶段，不激活后续流程；面板提示等待其它并行分支。
5. 只有 `D1`、`C2`、`E3` 全部完成后，并行组才算完成，`F` 才变为 `active`。若组后的流程块还是并行组，则同时激活它的各分支首阶段。
6. 阶段正文仍按 stage `id` 或 `title` 匹配 H2 小节，分支内阶段与普通阶段写法相同。

每个分支的 H2/H3 说明都会进入该阶段的提示词；分支阶段的提示词额外包含“并行组协作边界”和本分支前置条件，不会把其它并行分支当作本阶段的前置依赖。

并行组是**结构化的一层并行**：分支内顺序推进，分支之间互不依赖，所有分支完成后统一汇合。它不表达分支中途的跨分支依赖；分支内也不能嵌套第二个并行组。需要任意依赖图时应使用更通用的 DAG 方案，当前格式不做推断。

## 面板行为

- **步骤条**：位于当前阶段摘要之前，打开面板即可看到全部阶段；已完成、进行中和未开始阶段有清晰的文字和视觉区分，并适配浅色与深色主题。version 2 会显示并行组标题、组内进度和每个分支的阶段列表、分支进度与状态。
- **阶段摘要**：显示当前选中 `active` 阶段的序号、标题、目标摘要和完整提示词预览。并行组有多个 `active` 时，摘要上方显示分支切换按钮；切换分支会同时切换提示词、复制目标和“标记完成”的对象。
- **复制当前阶段提示词**：将所选分支阶段预览中的自包含 Markdown 原文写入系统剪贴板，按钮短暂显示“已复制到剪贴板”。预览只是代码块样式，不会把外层预览控件带入剪贴板。
- **标记完成并进入下一阶段**：重新读取磁盘，确认所选 `active` 与页面显示一致后，把该阶段写成 `done`，再按流程语义激活下一阶段，一次写入并回读校验。version 1 激活顺序上下一个 `pending`；version 2 只激活同一分支的下一阶段，分支尾节点完成且同组其它分支未完成时只完成当前阶段，最后一个分支完成时才激活下一个流程块。全部阶段为 `done` 时按钮与反馈显示“结束流程／全部阶段已完成”。
- **回撤已完成阶段**：每个已完成阶段旁都有“回撤”按钮。回撤会把该阶段恢复为 `active`，并把依赖它的后续阶段恢复为 `pending`：version 1 是它之后的所有阶段；version 2 是同一分支内的后续阶段以及并行组之后的所有流程块，同组其它分支保持不变。version 1 若存在更早的 `active`（跳步状态），目标阶段恢复为 `pending`，其原依赖阶段仍会回退。回撤只改相关 `status`，一次写入并回读校验；只读降级模式下按钮禁用。
- **并发保护**：如果 `WORKFLOW.md` 在页面显示后被外部编辑，推进或回撤会被拒绝并显示最新状态，避免覆盖别人的改动。
- **仅手动推进**：插件没有外部回写 HTTP API、没有文件监听自动推进、不会代替用户确认外部 AI 的产出。
- **不调用外部 AI**：插件没有网络请求或模型调用代码；生成提示词在宿主本地完成。

### 提示词包含什么

生成的提示词以独立 Markdown 文本提供（界面用代码块展示并一键复制），包括：

1. 项目名、工作流名/版本、工作流文件路径、当前阶段的位置。
2. `notes` 中的全部项目注意事项；无注意事项时明确说明。
3. 当前阶段的职责目标与边界（来自正文对应小节）。
4. 前置条件：前一个阶段 `done` 时声明“前置阶段已完成”；否则明确提醒先完成前置阶段；首阶段单独说明。version 2 分支内阶段只检查同一分支的前置阶段；分支首阶段检查上一流程块；并行组后的阶段声明前序并行组已全部完成。
5. version 2 并行分支阶段的“并行组协作边界”：所属组与分支、组内分支/阶段数量、其它分支可能同时进行、本分支完成后仍需等待全部分支汇合。
6. 本阶段必须产出、验收标准，以及面向外部 AI 的执行约定和最终报告要求。
7. 明确的边界：“不要修改 WORKFLOW.md 的阶段状态，完成后由用户回到 Workflow 面板手动推进。”

提示词不包含 DSH 会话 ID、聊天记录、内部工具名或对本插件/特定工具的依赖；只描述目标项目、当前阶段和交付要求。

## 持久化与容错

- 写入直接作用于会话工作目录下的 `WORKFLOW.md`；不写数据库，也不写 profile 状态。
- 写入时只更新相关阶段的 `status`；一次推进或回撤可能更新多个阶段的 `status`（例如开启并行组时同时激活各分支首阶段，或回撤时同步回退依赖阶段）。正文、换行风格（LF/CRLF）、UTF-8 BOM、引号、注释、未知字段、末尾空行和其余 frontmatter 内容保持不变。
- 同一文件的写入按顺序执行；写入后会重新读取并确认目标状态正确、正文未变。失败时返回可展示的原因，不会把整个文件重新序列化。
- `WORKFLOW.md` 不存在：显示空状态，指引在项目根目录创建。
- 空状态提供“复制三阶段模板”按钮，可把一份合法、带完整目标/边界/产出/验收说明的三阶段样例复制到剪贴板，再由用户自行粘贴保存为项目根目录的 `WORKFLOW.md`。
- YAML 语法/schema 无效：显示错误代码与诊断，不提供推进操作。
- frontmatter 无法解析但正文包含有效标记：只读降级恢复；能复制该阶段的提示词，但**禁用推进与回撤**，必须修复 frontmatter。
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
- 当前版本已知限制：没有 UI 内修改 `workflowFile` 的表单（改 profile 补丁）；没有文件系统监听（使用重新读取按钮）；`status` 必须为无引号纯量；并行组只支持一层，分支之间不能声明中途依赖，也不能在分支内嵌套并行组；不自动验证外部 AI 产出；没有外部回写 API。

## 许可

插件代码采用 MIT License；内置的第三方 `yaml` 采用其自身 ISC License，见 `vendor/yaml/LICENSE`。
