---
# Workflow Tracker 自己的三阶段验收项目。
# 状态只写在 frontmatter；正文是给外部 AI 的任务约束来源。
workflow: software-dev
version: 1
project: DeepSeek Harness Workflow Tracker
notes:
  - "所有设计文档放在 docs/ 下"
  - "实测通过前不登记版本"
  - "开发阶段只通过 link: 本地路径安装到 web profile，实测通过后再考虑打包"
  - "状态写入必须保留 WORKFLOW.md 原有正文，只更新 frontmatter 中的 status"
  - "插件不调用外部 AI；由用户复制提示词，再回到面板手动推进"
stages:
  - id: contract
    title: 整体方案与数据契约
    status: active
  - id: implementation
    title: 插件实现与安装
    status: pending
  - id: acceptance
    title: 实测验收与交付
    status: pending
---

# DeepSeek Harness Workflow Tracker · 工作流说明

这份文件既是三阶段验收夹具，也是项目实际使用的 `WORKFLOW.md` 初始模板。示例项目目录只包含这份文件；将其复制到任意项目的根目录，即可在 DSH 的 Workflow 面板中查看。

## contract — 整体方案与数据契约

### 目标

确认 `WORKFLOW.md` v1 的格式与边界，设计不硬编码流程的解析器、提示词生成器和保留正文的状态写入方案。

### 边界

只定义数据契约、解析/校验规则、提示词结构和持久化策略；不实现侧栏 UI，不调用外部 AI，不把阶段名称硬编码进插件。

### 必须产出

- `docs/FORMAT.md`：frontmatter、正文阶段说明、降级标记和错误代码的数据契约
- 解析、提示词与状态推进边界的自动化测试用例
- 一份可直接复用的三阶段 `WORKFLOW.md` 样例

### 验收标准

- 格式覆盖项目上下文、注意事项、阶段职责/边界、必须产出和验收标准
- 前置条件规则明确：前一个阶段 `done` 时声明已完成，否则提醒先完成前置阶段
- 说明只更新 frontmatter `status`、正文逐字节保留的写入约束
- 用户确认格式后再进入实现

### 执行清单

- [ ] 起草数据契约与阶段说明规则
- [ ] 提交用户审核并记录结论
- [ ] 按审核意见修订后再次确认

## implementation — 插件实现与安装

### 目标

按照已确认的契约实现可安装的 DeepSeek Harness 插件：宿主解析与持久化、右侧栏步骤条、当前阶段摘要、提示词预览/复制以及手动推进。

### 边界

只实现本插件所需的最小能力；使用 DSH 原生 `--dsw-*` 设计令牌与右侧栏扩展点；不调用外部 AI，不另建数据库，不实现外部回写 HTTP API。

### 必须产出

- 宿主 Typert Remote 服务：按会话工作目录读取 `WORKFLOW.md`、生成当前提示词、推进并回读校验
- 右侧栏 `Workflow` 标签页：三态步骤条、提示词代码块、复制与推进按钮、缺失/错误/只读降级反馈
- 插件清单、图标、双语元数据、使用文档与自动化测试
- 通过 `dsh plugin --profile web add "link:..."` 安装的 web profile 记录

### 验收标准

- 解析器不硬编码阶段，能处理中文/英文正文标题、注释、CRLF/BOM 与缺失说明
- 推进只改变当前 `active` 与下一个 `pending` 的 `status`，其余字节保持不变
- 提示词自包含，包含项目名、`notes`、当前目标/边界、产出、验收和前置条件，不依赖 DSH 会话上下文
- 文件缺失、frontmatter 无效和无 active 阶段都有明确反馈；降级模式只读
- 插件安装后能在现有 Web GUI 的右侧栏打开

## acceptance — 实测验收与交付

### 目标

在现有 Web GUI 中，用本项目的三阶段 `WORKFLOW.md` 完成端到端验收，并整理可复用的安装、配置和格式说明。

### 边界

只按已确认范围和验收方式测试与修复；不自动调用外部 AI，不替用户登记版本，不将测试过程中的临时状态当成持久化成功。

### 必须产出

- 初始步骤条、自包含提示词复制、手动推进、重载后状态保持的实测证据
- `WORKFLOW.md` 推进前后的差异核对：仅 frontmatter 中对应状态改变，正文不变
- 最终使用说明、已知限制与验收记录

### 验收标准

- 初始：第一阶段 `active`，其余 `pending`，步骤条正确渲染
- 复制：剪贴板是一段自包含 Markdown，包含项目注意事项和当前阶段目标
- 推进：第一阶段变 `done` 并点亮，第二阶段变 `active`，文件内容与预期一致
- 重载：刷新页面/重载后状态保持不变，仍为第一阶段 `done`、第二阶段 `active`、第三阶段 `pending`
