# 推进 {{project}} · {{stageTitle}}

你正在按项目工作流推进当前阶段。请先阅读 `{{workflowFile}}` 中「{{stageTitle}}」阶段及项目交接文档、开发规范。

## 项目与阶段
- 项目：{{project}}
- 工作流：{{workflow}}（version {{version}}）
- 当前阶段：{{stageLocation}}

### 项目注意事项
{{notes}}

## 当前阶段目标与边界
### 目标
{{goal}}

### 边界
{{boundary}}

## 执行清单
{{checklist}}

- 小步骤进度：{{checklistProgress}}
- 下一步：{{nextStep}}

## 产出与验收
### 必须产出
{{outputs}}

### 验收标准
{{acceptance}}

## 执行约定
- 只推进当前阶段；先阅读现有代码和文档，遇到歧义、越界改动或需要用户决策的事项先询问。
- 小步骤只记录阶段内进度，完成后更新为 `- [x]`；不修改任何阶段 `status`（含当前阶段），阶段完成由用户在工作流面板确认。
- 需要完整前置条件与并行边界时，读取 `{{workflowFile}}` 当前阶段说明。
