window.__ModuleLoader__.load({
  id: 'dsh-workflow-tracker',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const NS = 'workflowTracker'
    const KIND = 'workflow-tracker'
    const TAB_ID = 'dsh-workflow-tracker/workflow'
    const RPC_PREFIX = 'workflowTracker/'
    const WORKFLOW_UPDATE_POLL_MS = 5000

    const zh = {
      'tab.title': 'Workflow',
      'guide.title': 'Workflow',
      'guide.description': '跟踪 WORKFLOW.md 阶段与并行分支，展开维护小步骤清单，复制完整或简短提示词给其它 AI，并支持回撤已完成阶段',
      'head.eyebrow': '工作流进度',
      'action.refresh': '重新读取 WORKFLOW.md',
      'action.refreshShort': '重新读取',
      'update.available': '检测到 WORKFLOW.md 已更新',
      'update.action': '重新读取',
      'view.label': '面板视图',
      'view.flow': '流程',
      'view.prompt': '提示词',
      'view.source': '源码',
      'source.heading': 'WORKFLOW.md 源码',
      'source.missing': '文件尚不存在。直接在下方编写内容并保存即可创建。',
      'source.save': '保存源码',
      'source.saving': '正在保存源码…',
      'source.reload': '重新载入源码',
      'source.discard': '放弃修改并重新载入',
      'source.loading': '正在读取源码…',
      'source.revision': '版本',
      'source.unsaved': '未保存',
      'source.editHint': '可直接编辑完整 Markdown。保存会按 UTF-8 写入当前项目的 WORKFLOW.md；保存后可在切回流程时按更新提示重新加载。',
      'source.saved': '源码已保存。切回流程后，按更新提示重新加载即可。',
      'source.savedNeedsFix': '源码已保存，但 WORKFLOW.md 当前仍无法正常解析；请继续修复。',
      'source.failed': '保存源码失败：',
      'source.readFailed': '读取源码失败：',
      'source.conflict': 'WORKFLOW.md 已在外部更新。你的草稿仍保留，但已过期；请点击“重新载入”获取最新版本。',
      'action.locked': '请等待当前操作完成',
      'history.title': '历史版本',
      'history.toggle': '展开或收起历史版本',
      'history.hint': '流程每次加载新的源码前，会自动保留上一个版本。',
      'history.limitPrefix': '最多保留',
      'history.limitSuffix': ' 个',
      'history.select': '选择要回滚的历史版本',
      'history.rollback': '回滚到此版本',
      'history.rollingBack': '正在回滚…',
      'history.rolledBack': '已回滚到历史版本：',
      'history.failed': '回滚历史版本失败：',
      'history.stale': '文件在流程显示后已被修改，请先重新读取流程，再回滚历史版本。',
      'history.status.ready': '格式正常',
      'history.status.fallback': '只读降级',
      'history.status.error': '格式错误',
      'history.status.missing': '文件缺失',
      'overview.title': '流程总览',
      'overview.button': '总览',
      'overview.close': '关闭总览',
      'overview.locate': '选择并定位到该阶段',
      'action.retry': '重试',
      'state.loading': '正在读取 WORKFLOW.md…',
      'state.missingTitle': '尚未找到工作流文件',
      'state.missingBodyPrefix': '请在项目根目录创建 ',
      'state.missingBodySuffix': '。插件会读取 YAML frontmatter 中的阶段，并在正文中查找对应说明。',
      'state.missingHint': '当前项目目录来自本会话的工作目录；不会读取其它项目的文件。',
      'state.copyTemplate': '复制三阶段模板',
      'state.copyParallelTemplate': '复制并行任务示例',
      'state.templateCopied': '模板已复制。请粘贴到项目根目录的 WORKFLOW.md，保存后重新读取。',
      'state.parallelTemplateCopied': '并行任务示例已复制。请粘贴到项目根目录的 WORKFLOW.md，保存后重新读取。',
      'state.templateCopyFailed': '复制模板失败，请重试；也可以检查浏览器剪贴板权限。',
      'state.errorTitle': 'WORKFLOW.md 暂时无法解析',
      'state.errorHint': '请按下面的诊断修复文件，然后重新读取。',
      'state.readOnlyTitle': '只读降级模式',
      'state.readOnlyBody': 'YAML frontmatter 无法使用，已从正文的 workflow-stage 标记恢复阶段。修复 frontmatter 后才能推进。',
      'state.readOnlyBadge': '只读',
      'state.transportTitle': '无法连接工作流服务',
      'state.transportHint': '请确认插件已启用且 DSH 会话仍然有效，然后重试。',
      'summary.currentStage': '当前阶段',
      'summary.parallelBranch': '并行分支',
      'summary.switchBranch': '选择分支',
      'summary.doneLabel': '已完成',
      'summary.allDoneTitle': '所有阶段已完成',
      'summary.allDoneBody': '流程已走到终点。可以回顾交付物，或为下一轮开发更新 WORKFLOW.md。',
      'summary.noActiveTitle': '当前没有进行中的阶段',
      'summary.noActiveBody': '请把下一个待开始阶段在 WORKFLOW.md 中的 status 改为 active，然后重新读取。',
      'summary.preview': '提示词预览',
      'summary.shortPreview': '简短提示词预览',
      'summary.previewMeta': '自包含 Markdown',
      'summary.promptMode': '提示词版本',
      'summary.promptFull': '完整提示词',
      'summary.promptShort': '简短提示词',
      'summary.promptShortMeta': '只给下一步',
      'summary.incomplete': '当前阶段说明不完整，提示词已使用通用兜底：',
      'status.done': '已完成',
      'status.active': '进行中',
      'status.pending': '未开始',
      'action.copy': '复制当前阶段提示词',
      'action.copyPrompt': '复制提示词',
      'action.copyShort': '复制简短提示词',
      'action.copied': '已复制到剪贴板',
      'action.copyFailed': '复制失败，请选中上面的提示词后手动复制。',
      'action.advance': '标记完成并进入下一阶段',
      'action.advanceLast': '标记完成并结束流程',
      'action.advanceNoNext': '标记本阶段完成',
      'action.advancing': '正在写入 WORKFLOW.md…',
      'action.rollback': '回撤',
      'action.rollbackTitle': '回撤此阶段并回退依赖步骤',
      'action.complete': '标记完成',
      'action.completing': '正在完成…',
      'action.hint': '外部 AI 完成后，回到这里手动推进；展开阶段可维护小步骤，小步骤不会改变大步骤状态。外部工具改过 WORKFLOW.md 后，请先重新读取。',
      'notice.completed': '已完成：',
      'notice.next': ' → 当前阶段：',
      'notice.allDone': ' · 全部阶段已完成',
      'notice.noNext': ' · 没有后续待开始阶段；仍有未开始阶段，请手动设置下一个 active 阶段',
      'notice.branchDone': ' · 本分支已完成，等待其它并行分支',
      'notice.rolledBack': '已回撤：',
      'notice.rollbackDependents': ' · 依赖步骤已回退：',
      'notice.rollbackPending': ' · 目标阶段保持未开始（前置阶段未完成）',
      'notice.rollbackFailed': '回撤失败：',
      'notice.refreshFailed': '重新读取失败：',
      'notice.advanceFailed': '推进失败：',
      'steps.title': '流程步骤',
      'steps.parallelGroup': '并行组',
      'steps.parallelHint': '各分支独立推进；全部分支完成后才进入下一步',
      'notes.title': '项目注意事项',
      'notes.empty': '项目未声明额外注意事项。',
      'footer': '状态以 WORKFLOW.md 的 frontmatter 为准 · 仅手动推进',
      'field.goal': '目标',
      'field.boundary': '边界',
      'field.outputs': '产出',
      'field.acceptance': '验收标准',
      'list.sep': '、',
      'checklist.title': '小步骤',
      'checklist.toggle': '展开或收起小步骤',
      'checklist.hint': '小步骤只记录当前大步骤内的进展；可自由勾选，不会改变大步骤状态，大步骤仍需在面板中手动确认。',
      'checklist.empty': '还没有小步骤。可以在面板中添加，或由外部 AI 在 WORKFLOW.md 当前阶段的 ### 执行清单 中填写。',
      'checklist.edit': '编辑小步骤',
      'checklist.add': '添加小步骤',
      'checklist.save': '保存小步骤',
      'checklist.cancel': '取消',
      'checklist.remove': '删除',
      'checklist.moveUp': '上移',
      'checklist.moveDown': '下移',
      'checklist.placeholder': '填写小步骤内容',
      'checklist.saved': '小步骤已更新，提示词已同步：',
      'checklist.failed': '更新小步骤失败：',
      'checklist.saving': '正在保存小步骤…',
      'checklist.readOnly': '只读模式下不能修改小步骤。',
      'checklist.conflict': '当前阶段的小步骤已被外部更新。你的草稿仍保留但已过期；请取消编辑后重新载入最新清单。',
      'checklist.toggleEditingHint': '正在编辑小步骤，请先保存或取消',
    }

    const en = {
      'tab.title': 'Workflow',
      'guide.title': 'Workflow',
      'guide.description': 'Track WORKFLOW.md stages and parallel branches, expand and edit substep checklists, copy full or short prompts for other AI assistants, and roll back completed stages',
      'head.eyebrow': 'Workflow progress',
      'action.refresh': 'Reload WORKFLOW.md',
      'action.refreshShort': 'Reload',
      'update.available': 'WORKFLOW.md changed',
      'update.action': 'Reload',
      'view.label': 'Panel view',
      'view.flow': 'Flow',
      'view.prompt': 'Prompt',
      'view.source': 'Source',
      'source.heading': 'WORKFLOW.md source',
      'source.missing': 'The file does not exist yet. Type directly below and save to create it.',
      'source.save': 'Save source',
      'source.saving': 'Saving source…',
      'source.reload': 'Reload source',
      'source.discard': 'Discard changes and reload',
      'source.loading': 'Reading source…',
      'source.revision': 'Revision',
      'source.unsaved': 'Unsaved',
      'source.editHint': 'Edit the complete Markdown directly. Saving writes this project’s WORKFLOW.md as UTF-8; after saving, switch back to Flow and reload when prompted.',
      'source.saved': 'Source saved. Switch back to Flow and reload when prompted.',
      'source.savedNeedsFix': 'Source saved, but WORKFLOW.md still cannot be parsed. Keep repairing it.',
      'source.failed': 'Could not save the source: ',
      'source.readFailed': 'Could not read the source: ',
      'source.conflict': 'WORKFLOW.md changed externally. Your draft is still here but is out of date; choose reload to fetch the latest source.',
      'action.locked': 'Wait for the current operation to finish',
      'history.title': 'History',
      'history.toggle': 'Expand or collapse history',
      'history.hint': 'Each time Flow loads a changed source, the previous version is kept here.',
      'history.limitPrefix': 'Keep up to',
      'history.limitSuffix': '',
      'history.select': 'Choose a history version to roll back to',
      'history.rollback': 'Roll back to this version',
      'history.rollingBack': 'Rolling back…',
      'history.rolledBack': 'Rolled back to history version: ',
      'history.failed': 'Could not roll back the history version: ',
      'history.stale': 'The file changed after Flow was displayed. Reload Flow before rolling back to a history version.',
      'history.status.ready': 'Format OK',
      'history.status.fallback': 'Read-only fallback',
      'history.status.error': 'Invalid format',
      'history.status.missing': 'File missing',
      'overview.title': 'Workflow overview',
      'overview.button': 'Overview',
      'overview.close': 'Close overview',
      'overview.locate': 'Select and locate this stage',
      'action.retry': 'Try again',
      'state.loading': 'Reading WORKFLOW.md…',
      'state.missingTitle': 'No workflow file yet',
      'state.missingBodyPrefix': 'Create ',
      'state.missingBodySuffix': ' at the project root. The plugin reads stages from YAML frontmatter and their descriptions from the Markdown body.',
      'state.missingHint': 'The project directory comes from this session and never points at another project.',
      'state.copyTemplate': 'Copy three-stage template',
      'state.copyParallelTemplate': 'Copy parallel-task example',
      'state.templateCopied': 'Template copied. Paste it into WORKFLOW.md at the project root, save it, then reload.',
      'state.parallelTemplateCopied': 'Parallel-task example copied. Paste it into WORKFLOW.md at the project root, save it, then reload.',
      'state.templateCopyFailed': 'Could not copy the template. Try again, or check the browser clipboard permission.',
      'state.errorTitle': 'WORKFLOW.md could not be parsed',
      'state.errorHint': 'Fix the file using the diagnostic below, then reload.',
      'state.readOnlyTitle': 'Read-only recovery mode',
      'state.readOnlyBody': 'The YAML frontmatter is unusable; stages were recovered from workflow-stage markers in the body. Repair the frontmatter before advancing.',
      'state.readOnlyBadge': 'Read-only',
      'state.transportTitle': 'Cannot reach the workflow service',
      'state.transportHint': 'Check that the plugin is enabled and the DSH session is still live, then try again.',
      'summary.currentStage': 'Current stage',
      'summary.parallelBranch': 'Parallel branch',
      'summary.switchBranch': 'Choose branch',
      'summary.doneLabel': 'Done',
      'summary.allDoneTitle': 'Every stage is complete',
      'summary.allDoneBody': 'The workflow reached its end. Review the deliverables, or update WORKFLOW.md for the next round of work.',
      'summary.noActiveTitle': 'No active stage',
      'summary.noActiveBody': 'Set the next pending stage to active in WORKFLOW.md, then reload.',
      'summary.preview': 'Prompt preview',
      'summary.shortPreview': 'Short prompt preview',
      'summary.previewMeta': 'Self-contained Markdown',
      'summary.promptMode': 'Prompt version',
      'summary.promptFull': 'Full prompt',
      'summary.promptShort': 'Short prompt',
      'summary.promptShortMeta': 'Next step only',
      'summary.incomplete': 'This stage description is incomplete; generic fallbacks are used for:',
      'status.done': 'Done',
      'status.active': 'In progress',
      'status.pending': 'Pending',
      'action.copy': 'Copy current-stage prompt',
      'action.copyPrompt': 'Copy prompt',
      'action.copyShort': 'Copy short prompt',
      'action.copied': 'Copied to clipboard',
      'action.copyFailed': 'Copy failed. Select the prompt above and copy it manually.',
      'action.advance': 'Mark done and continue',
      'action.advanceLast': 'Mark done and finish',
      'action.advanceNoNext': 'Mark this stage done',
      'action.advancing': 'Writing WORKFLOW.md…',
      'action.rollback': 'Undo',
      'action.rollbackTitle': 'Roll back this stage and its dependent steps',
      'action.complete': 'Mark done',
      'action.completing': 'Marking done…',
      'action.hint': 'After an external AI finishes, return here to advance manually. Expand a stage to maintain its substeps; checking substeps never changes the stage status. If an external tool edits WORKFLOW.md, reload it first.',
      'notice.completed': 'Completed: ',
      'notice.next': ' → Current stage: ',
      'notice.allDone': ' · Every stage is complete',
      'notice.noNext': ' · No later pending stage exists. Pending stages remain, so set the next active stage manually.',
      'notice.branchDone': ' · This branch is complete; waiting for the other parallel branches',
      'notice.rolledBack': 'Rolled back: ',
      'notice.rollbackDependents': ' · Dependent steps reset: ',
      'notice.rollbackPending': ' · the target stays pending because an earlier stage is still in progress',
      'notice.rollbackFailed': 'Could not roll back: ',
      'notice.refreshFailed': 'Reload failed: ',
      'notice.advanceFailed': 'Could not advance: ',
      'steps.title': 'Workflow steps',
      'steps.parallelGroup': 'Parallel group',
      'steps.parallelHint': 'Branches advance independently; the next step unlocks after all finish',
      'notes.title': 'Project notes',
      'notes.empty': 'The project declared no extra notes.',
      'footer': 'Status comes from WORKFLOW.md frontmatter · Manual advancement only',
      'field.goal': 'goal',
      'field.boundary': 'boundary',
      'field.outputs': 'outputs',
      'field.acceptance': 'acceptance criteria',
      'list.sep': ', ',
      'checklist.title': 'Substeps',
      'checklist.toggle': 'Expand or collapse substeps',
      'checklist.hint': 'Substeps only record progress inside this stage. They can be checked freely and never change the stage status; confirm the stage manually in this panel.',
      'checklist.empty': 'No substeps yet. Add them here, or have an external AI fill the current stage section ### 执行清单 in WORKFLOW.md.',
      'checklist.edit': 'Edit substeps',
      'checklist.add': 'Add substep',
      'checklist.save': 'Save substeps',
      'checklist.cancel': 'Cancel',
      'checklist.remove': 'Remove',
      'checklist.moveUp': 'Move up',
      'checklist.moveDown': 'Move down',
      'checklist.placeholder': 'Describe this substep',
      'checklist.saved': 'Substeps updated; prompts refreshed: ',
      'checklist.failed': 'Could not update substeps: ',
      'checklist.saving': 'Saving substeps…',
      'checklist.readOnly': 'Substeps cannot be edited in read-only mode.',
      'checklist.conflict': 'The substeps for this stage changed externally. Your draft is still here but is out of date; cancel editing to reload the latest list.',
      'checklist.toggleEditingHint': 'Finish or cancel editing substeps first',
    }

    const STARTER_TEMPLATE = [
      '---',
      'workflow: software-dev',
      'version: 1',
      'project: 新项目',
      'notes:',
      '  - "设计文档放在 docs/ 下；文档与注释中的易变数值只写常量名，数值以代码为准"',
      '  - "先方案后代码；每个阶段经用户审核，实测通过前不登记版本"',
      'stages:',
      '  - id: plan',
      '    title: 整体方案',
      '    status: active',
      '  - id: build',
      '    title: 实现与示例',
      '    status: pending',
      '  - id: verify',
      '    title: 实测验收',
      '    status: pending',
      '---',
      '',
      '# 新项目工作流',
      '',
      '这份模板包含三个阶段：整体方案、实现与示例、实测验收。每个阶段都有目标、边界、必须产出、验收标准和执行清单；执行清单可直接在面板展开维护，或由外部 AI 在 WORKFLOW.md 中更新。',
      '',
      '## plan — 整体方案',
      '',
      '### 目标',
      '明确整体架构、模块边界、依赖方向、对外接口和实施顺序，形成可供评审与后续开发使用的方案。',
      '',
      '### 边界',
      '只定架构与路线图，不提前展开实现细节，不写业务代码；未决事项登记为待定项，不擅自扩大范围。',
      '',
      '### 必须产出',
      '- docs/architecture.md：总体架构图、模块职责、层间契约和实施顺序',
      '- 对外接口或能力清单（名称、职责、输入输出形态）',
      '- 待定项与风险清单，以及评审结论',
      '',
      '### 验收标准',
      '- 模块边界、依赖方向和实施顺序清晰，没有未决的高风险阻塞',
      '- 任意需求都能唯一落到某个模块或阶段',
      '- 用户评审通过并确认进入下一阶段',
      '',
      '### 执行清单',
      '- [ ] 梳理模块、边界与依赖方向',
      '- [ ] 整理待定项并提交用户评审',
      '- [ ] 起草架构图、接口职责清单与实施顺序',
      '- [ ] 根据审核结论修订并冻结方案',
      '',
      '## build — 实现与示例',
      '',
      '### 目标',
      '按已审核的方案完成可运行实现、必要的单元测试、可运行示例和阶段说明文档，并自测主要流程与异常路径。',
      '',
      '### 边界',
      '只实现已确认范围；不擅自扩展接口，不跳过自测，不在实现阶段修改未评审的架构边界。',
      '',
      '### 必须产出',
      '- 可编译、可导入的实现代码与自测',
      '- examples/ 下可运行的最小调用示例',
      '- 本阶段说明文档：作用、调用关系、接口、配置与已知限制',
      '- 自测记录与新增/修改文件清单',
      '',
      '### 验收标准',
      '- 自动化测试与示例运行通过，异常分支有明确处理',
      '- 实现与已审核方案一致，没有未说明的接口变化',
      '- 文档写明作用、调用关系、接口与注意事项',
      '',
      '### 执行清单',
      '- [ ] 确认方案审核结论并冻结接口',
      '- [ ] 建立目录、模块骨架与最小可运行路径',
      '- [ ] 填充实现细节和异常处理',
      '- [ ] 编写自动化测试与运行示例',
      '- [ ] 同步阶段说明文档与已知限制',
      '',
      '## verify — 实测验收',
      '',
      '### 目标',
      '由用户在真实环境或完整场景下确认示例和交付物满足需求，记录实测结果，并完成必要的修复与复测。',
      '',
      '### 边界',
      '不代替用户伪造实测结论；发现方案问题先回到设计阶段，不直接堆补丁；不在验收阶段擅自增加新功能。',
      '',
      '### 必须产出',
      '- 实测记录：步骤、输入、结果、问题与修复验证',
      '- 已确认可以交付的文件清单',
      '- 版本变动登记与交付说明',
      '',
      '### 验收标准',
      '- 用户明确确认通过，或问题已修复并复测通过',
      '- 关键异常路径有记录，未验证事项明确登记',
      '- 交付文件清单、文档和版本记录一致',
      '',
      '### 执行清单',
      '- [ ] 准备实测环境、输入数据与复现步骤',
      '- [ ] 用户按场景实测并记录结果',
      '- [ ] 修复问题并重新验证',
      '- [ ] 整理交付文件、文档和版本记录',
      '',
    ].join('\n')

    const PARALLEL_TEMPLATE = [
      '---',
      'workflow: software-dev',
      'version: 2',
      'project: 并行任务示例',
      'notes:',
      '  - "公共基础完成后，各并行分支独立推进，互不等待，也不提前执行其它分支的步骤"',
      '  - "只有并行组全部分支完成后，才进入整合层；所有阶段仍由用户审核确认"',
      'stages:',
      '  - id: foundation',
      '    title: 方案与公共基础',
      '    status: active',
      '  - type: parallel',
      '    id: delivery',
      '    title: 并行业务交付',
      '    branches:',
      '      - id: backend',
      '        title: 后端实现分支',
      '        stages:',
      '          - id: backend-api',
      '            title: 接口与数据模型',
      '            status: pending',
      '          - id: backend-core',
      '            title: 核心逻辑与测试',
      '            status: pending',
      '      - id: frontend',
      '        title: 前端实现分支',
      '        stages:',
      '          - id: frontend-flow',
      '            title: 页面流程与交互',
      '            status: pending',
      '          - id: frontend-integration',
      '            title: 接口接入与联调',
      '            status: pending',
      '      - id: docs',
      '        title: 文档分支',
      '        stages:',
      '          - id: docs-guide',
      '            title: 接口与使用说明',
      '            status: pending',
      '          - id: docs-example',
      '            title: 示例与验收记录',
      '            status: pending',
      '  - id: integration',
      '    title: 整合与系统联调',
      '    status: pending',
      '  - id: acceptance',
      '    title: 整线验收与交付',
      '    status: pending',
      '---',
      '',
      '# 并行任务工作流',
      '',
      '这份 version 2 示例展示“公共基础 → 并行分支 → 整合 → 验收”。不同分支可以同时进行；每个分支内仍按阶段顺序推进。只有所有分支完成后，面板才会解锁整合阶段。',
      '',
      '## foundation — 方案与公共基础',
      '',
      '### 目标',
      '明确整体架构、公共契约和并行分工，并为所有分支准备可独立依赖的基础模块、接口或 fake 实现。',
      '',
      '### 边界',
      '只做公共方案、接口契约、公共基础和最小验证；不为任何单一业务分支提前实现其内部细节。',
      '',
      '### 必须产出',
      '- 总体架构图、并行分支划分和汇合条件',
      '- 公共接口契约、数据形状与错误约定',
      '- 公共基础模块与最小可运行验证',
      '- 待定项、风险和评审结论',
      '',
      '### 验收标准',
      '- 各分支的职责、边界和依赖方向清晰，没有相互等待',
      '- 公共契约足以支持各分支独立开发和替换下层',
      '- 用户确认公共基础稳定，可以开启并行分支',
      '',
      '### 执行清单',
      '- [ ] 梳理整体架构与并行分支划分',
      '- [ ] 定义公共接口契约和汇合条件',
      '- [ ] 实现公共基础与最小验证',
      '- [ ] 提交用户审核并开启并行分支',
      '',
      '## backend-api — 接口与数据模型',
      '',
      '### 目标',
      '定义后端对外接口、请求响应数据模型、错误返回和数据结构边界。',
      '',
      '### 边界',
      '只做接口与数据模型设计及必要骨架；不实现核心业务逻辑，不修改前端与文档分支的文件。',
      '',
      '### 必须产出',
      '- 接口清单、入参出参、错误码与示例',
      '- 数据模型或 schema 文件',
      '- 接口级自测或契约测试',
      '',
      '### 验收标准',
      '- 接口、数据模型和错误约定与公共契约一致',
      '- 关键输入输出有可复核示例，异常路径有定义',
      '- 用户审核通过并确认进入核心实现',
      '',
      '### 执行清单',
      '- [ ] 确认公共契约与后端边界',
      '- [ ] 定义接口、数据模型和错误码',
      '- [ ] 补齐契约测试与接口示例',
      '- [ ] 提交用户审核',
      '',
      '## backend-core — 核心逻辑与测试',
      '',
      '### 目标',
      '按已审核的接口与数据模型实现后端核心逻辑、持久化或状态处理，并完成自动化测试。',
      '',
      '### 边界',
      '只实现后端分支范围；不修改前端页面，不提前做整合层编排。',
      '',
      '### 必须产出',
      '- 后端核心实现与单元测试',
      '- 可运行的最小示例或接口调用脚本',
      '- 后端接口说明、配置和已知限制',
      '',
      '### 验收标准',
      '- 核心流程、异常分支和边界条件测试通过',
      '- 接口行为与已审核契约一致',
      '- 分支可独立运行和验证，不等待其它分支',
      '',
      '### 执行清单',
      '- [ ] 实现核心逻辑和异常处理',
      '- [ ] 编写并运行自动化测试',
      '- [ ] 提供独立示例并记录验证结果',
      '- [ ] 提交用户审核后端交付',
      '',
      '## frontend-flow — 页面流程与交互',
      '',
      '### 目标',
      '实现前端页面流程、交互状态、错误提示和可视化结果，优先使用 fake 或契约数据独立开发。',
      '',
      '### 边界',
      '只做前端分支页面与交互；不改后端实现和文档分支内容，不直接依赖后端内部私有实现。',
      '',
      '### 必须产出',
      '- 页面流程与组件实现',
      '- 交互状态、加载、空态、错误态处理',
      '- 离屏或可自动化的界面冒烟用例',
      '',
      '### 验收标准',
      '- 主流程与关键异常路径可操作、可复核',
      '- 界面只通过已约定接口或 fake 数据工作',
      '- 用户确认页面流程符合预期',
      '',
      '### 执行清单',
      '- [ ] 确认页面流程和交互口径',
      '- [ ] 实现主流程与加载、空态、错误态',
      '- [ ] 编写界面冒烟或交互测试',
      '- [ ] 提交用户审核',
      '',
      '## frontend-integration — 接口接入与联调',
      '',
      '### 目标',
      '把前端页面接入约定的后端接口，完成真实数据流转、异常提示和端到端联调。',
      '',
      '### 边界',
      '只做前端接线与联调；接口契约需要调整时回到对应分支或公共方案评审，不直接修改后端内部实现。',
      '',
      '### 必须产出',
      '- 前端接口接入实现',
      '- 端到端联调记录与问题修复',
      '- 前端使用说明与已知限制',
      '',
      '### 验收标准',
      '- 后端接口返回与前端展示、错误提示一致',
      '- 端到端流程在约定环境中可复现',
      '- 不依赖未冻结的临时 mock 或私有字段',
      '',
      '### 执行清单',
      '- [ ] 核对接口契约和错误约定',
      '- [ ] 完成前端接口接入',
      '- [ ] 联调正常、异常和边界场景',
      '- [ ] 提交用户审核前端交付',
      '',
      '## docs-guide — 接口与使用说明',
      '',
      '### 目标',
      '编写面向使用者的接口说明、配置方式、运行步骤和已知限制，确保文档与实现和契约一致。',
      '',
      '### 边界',
      '只做文档分支；不改业务代码，不复制其它分支已经维护的事实，引用对应文件即可。',
      '',
      '### 必须产出',
      '- 接口与使用说明文档',
      '- 配置项、运行步骤和常见问题',
      '- 文档中引用的文件与链接核对记录',
      '',
      '### 验收标准',
      '- 新读者可按文档完成安装、运行和主要操作',
      '- 易变数值写常量名或代码位置，不写死过期值',
      '- 文档链接与引用路径可访问',
      '',
      '### 执行清单',
      '- [ ] 梳理接口、配置和运行流程',
      '- [ ] 编写使用说明并逐个核对链接',
      '- [ ] 补充已知限制和常见问题',
      '- [ ] 提交用户审核',
      '',
      '## docs-example — 示例与验收记录',
      '',
      '### 目标',
      '提供可运行示例和验收记录，展示真实调用路径与关键异常处理，并保留可复核的证据。',
      '',
      '### 边界',
      '只做示例与验收文档；不代替代码分支实现功能，不代替用户伪造实测结论。',
      '',
      '### 必须产出',
      '- 与接口说明对应的一组可运行示例',
      '- 验收步骤、结果和问题处理记录',
      '- 交付文件清单和未验证事项',
      '',
      '### 验收标准',
      '- 示例可按说明运行并覆盖主要调用路径',
      '- 验收记录包含环境、步骤、结果和问题结论',
      '- 未验证事项明确登记，不写成已通过',
      '',
      '### 执行清单',
      '- [ ] 按使用说明编写可运行示例',
      '- [ ] 记录验收步骤、环境和结果',
      '- [ ] 登记问题、修复与复测结论',
      '- [ ] 提交用户审核',
      '',
      '## integration — 整合与系统联调',
      '',
      '### 目标',
      '在三条并行分支全部完成后，把后端、前端和文档示例串成完整流程并完成系统联调。',
      '',
      '### 边界',
      '只做整合编排和跨分支联调；不复制下层实现，不绕过已冻结的接口，不修改单一分支的内部逻辑。',
      '',
      '### 必须产出',
      '- 整合层或编排入口实现',
      '- 端到端联调测试、示例与记录',
      '- 各分支接口与协作边界的最终说明',
      '',
      '### 验收标准',
      '- 完整流程可从入口跑通，异常和中断路径可控',
      '- 整合层只通过各分支对外接口或信号协作',
      '- 用户确认整合结果满足完整场景',
      '',
      '### 执行清单',
      '- [ ] 确认并行组三个分支全部完成',
      '- [ ] 接入各分支对外接口并实现编排',
      '- [ ] 完成端到端正常与异常联调',
      '- [ ] 提交用户审核整合结果',
      '',
      '## acceptance — 整线验收与交付',
      '',
      '### 目标',
      '在完整场景下完成验收、文档校对、版本记录和交付收口，形成可交付的最终版本。',
      '',
      '### 边界',
      '只做验收、缺陷修复、文档校对与交付；不新增未经评审的功能，不代用户执行上传或发布。',
      '',
      '### 必须产出',
      '- 完整验收记录：环境、步骤、结果、异常与修复',
      '- 文档、示例和交付文件清单的最终校对',
      '- 版本变动记录与未决事项清零或登记',
      '',
      '### 验收标准',
      '- 完整流程与关键异常路径验收通过并有实测记录',
      '- 文档、示例、接口说明和版本记录一致',
      '- 遗留事项已清零或明确登记',
      '',
      '### 执行清单',
      '- [ ] 按完整场景执行验收并记录结果',
      '- [ ] 修复验收缺陷并复测',
      '- [ ] 校对文档、示例和交付清单',
      '- [ ] 登记版本变动并提交用户确认',
      '',
    ].join('\n')

    const styles = `
      .dsh-wft-root {
        box-sizing: border-box;
        width: 100%;
        height: 100%;
        min-width: 0;
        overflow-y: auto;
        padding: 18px 16px 24px;
        color: var(--dsw-alias-label-primary);
        background: var(--dsw-alias-bg-base);
        --dsh-wft-success-ink: color-mix(in srgb, var(--dsw-alias-state-success-primary) 42%, var(--dsw-alias-label-primary));
        --dsh-wft-warn-ink: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, var(--dsw-alias-label-primary));
        --dsh-wft-error-ink: color-mix(in srgb, var(--dsw-alias-state-error-primary) 55%, var(--dsw-alias-label-primary));
        font: inherit;
        font-size: 13px;
        line-height: 1.5;
        text-align: left;
      }
      .dsh-wft-root *, .dsh-wft-root *::before, .dsh-wft-root *::after { box-sizing: border-box; }
      .dsh-wft-root button { font: inherit; }
      .dsh-wft-root button:focus-visible, .dsh-wft-prompt:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 2px;
      }
      .dsh-wft-head-wrap {
        position: sticky; top: 0; z-index: 10;
        display: flex; flex-direction: column; gap: 8px;
        margin: -18px -16px 0; padding: 18px 16px 10px;
        border-bottom: 1px solid var(--dsw-alias-border-l1);
        background: var(--dsw-alias-bg-base);
      }
      .dsh-wft-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
      .dsh-wft-head-main { min-width: 0; }
      .dsh-wft-head-actions { display: flex; flex: none; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
      .dsh-wft-view-tabs {
        display: inline-flex; align-self: flex-start; gap: 2px; padding: 2px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-wft-view-tab {
        appearance: none; border: 0; border-radius: 6px; padding: 4px 12px;
        color: var(--dsw-alias-label-secondary); background: transparent;
        font-size: 12px; font-weight: 600; line-height: 1.5; cursor: pointer;
      }
      .dsh-wft-view-tab:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
      .dsh-wft-view-tab.is-selected {
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
        box-shadow: 0 0 0 1px var(--dsw-alias-border-l1);
      }
      .dsh-wft-view-tab:disabled { opacity: .5; cursor: not-allowed; }
      .dsh-wft-eyebrow {
        display: flex; align-items: center; gap: 6px;
        color: var(--dsw-alias-label-secondary);
        font-size: 11px; font-weight: 650; letter-spacing: .09em; line-height: 1.4;
        text-transform: uppercase;
      }
      .dsh-wft-project {
        margin: 4px 0 0; color: var(--dsw-alias-label-primary);
        font-size: 20px; font-weight: 650; line-height: 1.28; letter-spacing: -.015em;
        overflow-wrap: anywhere;
      }
      .dsh-wft-icon-btn {
        display: inline-flex; align-items: center; justify-content: center; flex: none;
        width: auto; min-width: 30px; height: 30px; padding: 0 9px; gap: 5px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1);
        font-size: 12px; font-weight: 600;
        cursor: pointer; transition: background-color .15s ease, color .15s ease, border-color .15s ease;
      }
      .dsh-wft-icon-btn:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary);
        background: var(--dsw-alias-bg-layer-2);
        border-color: var(--dsw-alias-border-l2);
      }
      .dsh-wft-icon-btn:disabled { cursor: default; opacity: .55; }
      .dsh-wft-icon-btn.is-active {
        color: var(--dsw-alias-brand-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-update {
        appearance: none; display: flex; align-items: center; gap: 7px; width: 100%;
        padding: 7px 9px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, var(--dsw-alias-border-l1));
        border-radius: 8px; color: var(--dsw-alias-label-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1));
        font-size: 12px; font-weight: 600; line-height: 1.45; text-align: left; cursor: pointer;
      }
      .dsh-wft-update:hover:not(:disabled) {
        border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-update > svg { flex: none; color: var(--dsw-alias-brand-primary); }
      .dsh-wft-update-action { margin-left: auto; color: var(--dsw-alias-brand-primary); font-size: 11px; white-space: nowrap; }
      .dsh-wft-update:disabled { opacity: .55; cursor: not-allowed; }
      .dsh-wft-source {
        margin-top: 14px; padding: 12px 13px; border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px; background: var(--dsw-alias-bg-layer-1);
      }
      .dsh-wft-source-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 9px; }
      .dsh-wft-source-head .dsh-wft-section-title { margin: 0; }
      .dsh-wft-source-badges { display: flex; flex: none; align-items: center; gap: 6px; }
      .dsh-wft-source-revision {
        flex: none; padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10.5px; line-height: 1.5;
      }
      .dsh-wft-source-unsaved {
        flex: none; padding: 1px 6px; border: 1px solid color-mix(in srgb, var(--dsh-wft-warn-ink) 34%, transparent);
        border-radius: 999px; color: var(--dsh-wft-warn-ink);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent);
        font-size: 10.5px; font-weight: 650; line-height: 1.5;
      }
      .dsh-wft-source-loading {
        display: flex; align-items: center; gap: 8px; min-height: 74px; justify-content: center;
        color: var(--dsw-alias-label-secondary); font-size: 12px;
      }
      .dsh-wft-source-view {
        margin: 0; padding: 11px 12px; max-height: 520px; overflow: auto;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px; line-height: 1.62; white-space: pre; tab-size: 2;
      }
      .dsh-wft-source-missing {
        margin: 0 0 9px; padding: 8px 10px; text-align: left;
        border: 1px dashed var(--dsw-alias-border-l2); border-radius: 8px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-base);
        font-size: 12px; line-height: 1.55; overflow-wrap: anywhere;
      }
      .dsh-wft-source-editor {
        display: block; width: 100%; min-height: 420px; max-height: 68vh; margin: 0; padding: 11px 12px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; resize: vertical;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px; line-height: 1.62; tab-size: 2; white-space: pre; overflow: auto;
      }
      .dsh-wft-source-editor:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
      }
      .dsh-wft-source-editor:disabled { opacity: .6; }
      .dsh-wft-source-hint { margin: 8px 1px 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.58; overflow-wrap: anywhere; }
      .dsh-wft-source-actions { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
      .dsh-wft-source .dsh-wft-alert { margin: 0 0 9px; }
      .dsh-wft-history {
        margin-top: 14px; border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px; background: var(--dsw-alias-bg-layer-1);
      }
      .dsh-wft-history-details { padding: 9px 12px; }
      .dsh-wft-history-summary {
        display: flex; align-items: center; gap: 6px; cursor: pointer; list-style: none;
        color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 650; line-height: 1.5;
      }
      .dsh-wft-history-summary::-webkit-details-marker { display: none; }
      .dsh-wft-history-caret { flex: none; color: var(--dsw-alias-label-secondary); transition: transform .15s ease; }
      .dsh-wft-history-details[open] .dsh-wft-history-caret { transform: rotate(90deg); }
      .dsh-wft-history-count {
        margin-left: auto; padding: 0 6px; border-radius: 999px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
        font-size: 10.5px; font-variant-numeric: tabular-nums;
      }
      .dsh-wft-history-body { display: flex; flex-direction: column; gap: 8px; margin-top: 9px; }
      .dsh-wft-history-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }
      .dsh-wft-history-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .dsh-wft-history-select {
        flex: 1 1 170px; min-width: 0; padding: 6px 8px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font: inherit; font-size: 12px; line-height: 1.45;
      }
      .dsh-wft-history-select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .dsh-wft-history-select:disabled { opacity: .55; }
      .dsh-wft-history-row .dsh-wft-btn { width: auto; flex: none; min-height: 32px; padding: 5px 10px; font-size: 12px; }
      .dsh-wft-overview-popover {
        position: absolute; top: calc(100% + 6px); left: 16px; right: 16px; z-index: 30;
        padding: 11px 12px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
        box-shadow: 0 10px 28px rgba(0, 0, 0, .28);
      }
      .dsh-wft-overview-popover-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
      .dsh-wft-overview-popover-head strong { font-size: 12px; font-weight: 650; }
      .dsh-wft-overview-close {
        appearance: none; display: inline-flex; align-items: center; justify-content: center;
        width: 24px; height: 24px; padding: 0; border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 7px; color: var(--dsw-alias-label-secondary); background: transparent;
        font-size: 16px; line-height: 1; cursor: pointer;
      }
      .dsh-wft-overview-close:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
      .dsh-wft-overview-scroll { max-height: min(62vh, 460px); overflow: auto; padding: 2px 2px 0; }
      .dsh-wft-map { display: flex; flex-direction: column; align-items: center; min-width: 0; }
      .dsh-wft-map-row { display: flex; justify-content: center; width: 100%; min-width: 0; }
      .dsh-wft-map-link { display: block; flex: none; width: 1px; height: 11px; background: var(--dsw-alias-border-l2); }
      .dsh-wft-map-node {
        appearance: none; max-width: 100%; padding: 4px 8px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2);
        font: inherit; font-size: 11px; font-weight: 600; line-height: 1.4;
        text-align: center; overflow-wrap: anywhere; cursor: pointer;
      }
      .dsh-wft-map-node:hover { border-color: var(--dsw-alias-border-l2); }
      .dsh-wft-map-node.is-active {
        border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 52%, var(--dsw-alias-border-l1));
        color: var(--dsw-alias-brand-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-map-node.is-done { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
      .dsh-wft-map-node.is-pending {
        color: var(--dsw-alias-label-secondary); background: transparent;
        border-style: dashed;
      }
      .dsh-wft-map-node.is-selected { box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
      .dsh-wft-map-parallel { width: 100%; min-width: 0; }
      .dsh-wft-map-branches {
        position: relative; display: grid;
        grid-template-columns: repeat(var(--wf-map-branches, 2), minmax(0, 1fr));
        gap: 8px; padding: 12px 0;
      }
      .dsh-wft-map-branches::before, .dsh-wft-map-branches::after {
        content: ''; position: absolute; left: calc(50% / var(--wf-map-branches, 2));
        right: calc(50% / var(--wf-map-branches, 2)); height: 1px;
        background: var(--dsw-alias-border-l2);
      }
      .dsh-wft-map-branches::before { top: 0; }
      .dsh-wft-map-branches::after { bottom: 0; }
      .dsh-wft-map-branch {
        position: relative; display: flex; flex-direction: column; align-items: center;
        gap: 0; min-width: 0;
      }
      .dsh-wft-map-branch::before, .dsh-wft-map-branch::after {
        content: ''; position: absolute; left: 50%; width: 1px;
        background: var(--dsw-alias-border-l2);
      }
      .dsh-wft-map-branch::before { top: -12px; height: 12px; }
      .dsh-wft-map-branch::after { bottom: -12px; height: 12px; }
      .dsh-wft-map-branch .dsh-wft-map-link { height: 10px; }
      .dsh-wft-prompt-view {
        margin-top: 14px; padding: 12px 13px 13px; border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 14px; background: linear-gradient(135deg,
          color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)),
          var(--dsw-alias-bg-layer-1) 58%);
        display: flex; flex-direction: column; min-height: 0;
      }
      .dsh-wft-prompt-view .dsh-wft-branch-tabs { margin-top: 0; }
      .dsh-wft-prompt-view-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
      .dsh-wft-prompt-view-head-main { min-width: 0; }
      .dsh-wft-prompt-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
      .dsh-wft-prompt-view-title { margin: 0; color: var(--dsw-alias-label-primary); font-size: 17px; font-weight: 650; line-height: 1.36; overflow-wrap: anywhere; }
      .dsh-wft-prompt-copy { width: auto; flex: none; min-height: 32px; padding: 5px 10px; font-size: 12px; }
      .dsh-wft-prompt-view .dsh-wft-prompt-fill { flex: 1 1 0; height: auto; min-height: 180px; max-height: none; }
      .dsh-wft-prompt-empty { flex: 1 1 0; display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 180px; }
      .dsh-wft-prompt-empty h3 { margin: 0; font-size: 14px; font-weight: 650; }
      .dsh-wft-prompt-empty p { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55; }
      .dsh-wft-root[data-wf-view="source"] { display: flex; flex-direction: column; overflow-y: hidden; }
      .dsh-wft-root[data-wf-view="source"] > .dsh-wft-head-wrap,
      .dsh-wft-root[data-wf-view="source"] > .dsh-wft-path-row,
      .dsh-wft-root[data-wf-view="source"] > .dsh-wft-alert { flex: none; }
      .dsh-wft-root[data-wf-view="source"] > .dsh-wft-source {
        flex: 1 1 0; min-height: 0; display: flex; flex-direction: column;
      }
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-head,
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source > .dsh-wft-alert,
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-missing,
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-hint,
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-actions { flex: none; }
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-editor,
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-view {
        flex: 1 1 0; height: auto; min-height: 180px; max-height: none;
      }
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-editor { resize: none; }
      .dsh-wft-root[data-wf-view="source"] .dsh-wft-source-loading {
        flex: 1 1 0; min-height: 140px; display: flex; align-items: center; justify-content: center;
      }
      .dsh-wft-root[data-wf-view="prompt"] { display: flex; flex-direction: column; overflow-y: hidden; }
      .dsh-wft-root[data-wf-view="prompt"] > .dsh-wft-head-wrap,
      .dsh-wft-root[data-wf-view="prompt"] > .dsh-wft-path-row,
      .dsh-wft-root[data-wf-view="prompt"] > .dsh-wft-alert { flex: none; }
      .dsh-wft-root[data-wf-view="prompt"] > .dsh-wft-prompt-view { flex: 1 1 0; min-height: 0; }
      .dsh-wft-root[data-wf-view="prompt"] .dsh-wft-branch-tabs,
      .dsh-wft-root[data-wf-view="prompt"] .dsh-wft-prompt-view-head,
      .dsh-wft-root[data-wf-view="prompt"] .dsh-wft-prompt-mode,
      .dsh-wft-root[data-wf-view="prompt"] .dsh-wft-preview-head,
      .dsh-wft-root[data-wf-view="prompt"] .dsh-wft-incomplete { flex: none; }
      .dsh-wft-path-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 12px; min-width: 0; }
      .dsh-wft-path {
        display: inline-flex; align-items: center; gap: 5px; min-width: 0; padding: 2px 7px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px;
        overflow-wrap: anywhere;
      }
      .dsh-wft-version {
        padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
        color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5;
      }
      .dsh-wft-readonly {
        padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 650;
        color: var(--dsh-wft-warn-ink);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent);
        border: 1px solid color-mix(in srgb, var(--dsh-wft-warn-ink) 32%, transparent);
      }
      .dsh-wft-alert {
        display: flex; align-items: flex-start; gap: 8px; margin-top: 12px; padding: 9px 11px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
        font-size: 12px; line-height: 1.55;
      }
      .dsh-wft-alert > svg { flex: none; margin-top: 2px; }
      .dsh-wft-alert-text { min-width: 0; overflow-wrap: anywhere; }
      .dsh-wft-alert-success {
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 32%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-alert-success > svg { color: var(--dsh-wft-success-ink); }
      .dsh-wft-alert-error {
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-alert-error > svg { color: var(--dsh-wft-error-ink); }
      .dsh-wft-alert-warn {
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-alert-warn > svg { color: var(--dsh-wft-warn-ink); }
      .dsh-wft-alert-detail { display: block; margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
      .dsh-wft-loading {
        display: flex; align-items: center; justify-content: center; gap: 9px;
        min-height: 180px; color: var(--dsw-alias-label-secondary); font-size: 12px;
      }
      .dsh-wft-spinner {
        width: 15px; height: 15px; flex: none; border-radius: 50%;
        border: 2px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary);
        animation: dsh-wft-spin .8s linear infinite;
      }
      .dsh-wft-spin { animation: dsh-wft-spin .8s linear infinite; }
      @keyframes dsh-wft-spin { to { transform: rotate(360deg); } }
      .dsh-wft-empty {
        margin-top: 16px; padding: 22px 18px; text-align: center;
        border: 1px dashed var(--dsw-alias-border-l2); border-radius: 14px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .dsh-wft-empty-art {
        display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px;
        margin-bottom: 10px; border-radius: 14px;
        color: var(--dsw-alias-brand-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1));
        border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, var(--dsw-alias-border-l1));
      }
      .dsh-wft-empty h3 { margin: 0; font-size: 15px; line-height: 1.4; font-weight: 650; }
      .dsh-wft-empty p { margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
      .dsh-wft-empty code {
        display: inline-block; margin-top: 9px; padding: 2px 7px; border-radius: 6px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2);
        border: 1px solid var(--dsw-alias-border-l1);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px;
        overflow-wrap: anywhere;
      }
      .dsh-wft-diagnostic {
        margin: 11px 0 0; padding: 9px 10px; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.55;
      }
      .dsh-wft-meter { margin-top: 15px; }
      .dsh-wft-meter-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
      .dsh-wft-meter-head strong { color: var(--dsw-alias-label-primary); font-weight: 650; }
      .dsh-wft-meter-track {
        height: 6px; overflow: hidden; border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
      }
      .dsh-wft-meter-fill {
        height: 100%; min-width: 0; border-radius: inherit;
        background: var(--dsh-wft-success-ink);
        transition: width .28s ease;
      }
      .dsh-wft-current {
        margin-top: 14px; padding: 14px 14px 13px 16px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px;
        background: linear-gradient(135deg,
          color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)),
          var(--dsw-alias-bg-layer-1) 58%);
        box-shadow: inset 3px 0 0 var(--dsw-alias-brand-primary);
      }
      .dsh-wft-current-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px; }
      .dsh-wft-kicker { color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 600; letter-spacing: .025em; }
      .dsh-wft-current-title { margin: 0; font-size: 17px; line-height: 1.36; font-weight: 650; overflow-wrap: anywhere; }
      .dsh-wft-goal {
        display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;
        margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55;
        overflow-wrap: anywhere;
      }
      .dsh-wft-badge {
        display: inline-flex; align-items: center; flex: none; padding: 1px 7px;
        border: 1px solid transparent; border-radius: 999px;
        font-size: 11px; font-weight: 600; line-height: 1.55; white-space: nowrap;
      }
      .dsh-wft-badge-active {
        color: var(--dsw-alias-brand-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
        border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, transparent);
      }
      .dsh-wft-badge-done {
        color: var(--dsh-wft-success-ink);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
        border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent);
      }
      .dsh-wft-badge-pending {
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-2);
        border-color: var(--dsw-alias-border-l1);
      }
      .dsh-wft-incomplete {
        margin-top: 10px; padding: 7px 9px; border-radius: 8px;
        color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-layer-1));
        border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, var(--dsw-alias-border-l1));
        font-size: 12px; line-height: 1.55; overflow-wrap: anywhere;
      }
      .dsh-wft-preview-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 13px 0 6px; }
      .dsh-wft-preview-title { font-size: 12px; font-weight: 650; }
      .dsh-wft-preview-meta {
        flex: none; padding: 1px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
        font-size: 11px; line-height: 1.5; white-space: nowrap;
      }
      .dsh-wft-prompt-mode {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        margin: 13px 0 7px;
      }
      .dsh-wft-prompt-mode-label { color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 650; }
      .dsh-wft-prompt-mode-tabs {
        display: inline-flex; gap: 2px; padding: 2px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-wft-prompt-mode-tab {
        appearance: none; border: 0; border-radius: 6px; padding: 3px 8px;
        color: var(--dsw-alias-label-secondary); background: transparent;
        font-size: 11px; font-weight: 600; line-height: 1.5; cursor: pointer;
      }
      .dsh-wft-prompt-mode-tab:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
      .dsh-wft-prompt-mode-tab.is-selected {
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
        box-shadow: 0 0 0 1px var(--dsw-alias-border-l1);
      }
      .dsh-wft-prompt-mode-tab:disabled { opacity: .5; cursor: not-allowed; }
      .dsh-wft-prompt {
        margin: 0; padding: 11px 12px; max-height: 264px; overflow: auto;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px; line-height: 1.62; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2;
      }
      .dsh-wft-actions { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
      .dsh-wft-btn {
        appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 7px;
        width: 100%; min-height: 36px; padding: 7px 11px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2);
        font-size: 13px; font-weight: 600; line-height: 1.4; text-align: center; cursor: pointer;
        transition: background-color .15s ease, border-color .15s ease, color .15s ease;
      }
      .dsh-wft-btn:hover:not(:disabled) {
        border-color: var(--dsw-alias-border-l2);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-2));
      }
      .dsh-wft-btn-primary {
        color: var(--dsw-alias-bg-base);
        background: var(--dsw-alias-brand-primary);
        border-color: var(--dsw-alias-brand-primary);
      }
      .dsh-wft-btn-primary:hover:not(:disabled) {
        color: var(--dsw-alias-bg-base);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary));
        border-color: transparent;
      }
      .dsh-wft-btn-primary.dsh-wft-is-copied {
        color: var(--dsw-alias-bg-base);
        background: var(--dsh-wft-success-ink);
        border-color: var(--dsh-wft-success-ink);
      }
      .dsh-wft-btn-primary.dsh-wft-is-copied:hover:not(:disabled) {
        color: var(--dsw-alias-bg-base);
        background: color-mix(in srgb, var(--dsh-wft-success-ink) 88%, var(--dsw-alias-label-primary));
        border-color: transparent;
      }
      .dsh-wft-inline-spinner { width: 12px; height: 12px; border-width: 1.5px; border-color: currentColor; border-right-color: transparent; }
      .dsh-wft-btn:disabled { opacity: .52; cursor: not-allowed; }
      .dsh-wft-hint { margin: 8px 1px 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.58; overflow-wrap: anywhere; }
      .dsh-wft-complete { display: flex; align-items: flex-start; gap: 10px; }
      .dsh-wft-complete-icon {
        display: inline-flex; align-items: center; justify-content: center; flex: none;
        width: 30px; height: 30px; border-radius: 50%;
        color: var(--dsh-wft-success-ink);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, var(--dsw-alias-bg-layer-1));
        border: 1px solid color-mix(in srgb, var(--dsh-wft-success-ink) 34%, var(--dsw-alias-border-l1));
      }
      .dsh-wft-complete h3 { margin: 1px 0 0; font-size: 14px; line-height: 1.4; font-weight: 650; }
      .dsh-wft-complete p { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55; }
      .dsh-wft-section { margin-top: 18px; }
      .dsh-wft-section-title { margin: 0 0 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.4; font-weight: 650; letter-spacing: .025em; }
      .dsh-wft-steps { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
      .dsh-wft-step { position: relative; display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 10px; padding-bottom: 15px; }
      .dsh-wft-step:last-child { padding-bottom: 0; }
      .dsh-wft-step:not(:last-child)::before {
        content: ''; position: absolute; top: 27px; bottom: 0; left: 12px; width: 2px; border-radius: 1px;
        background: var(--dsw-alias-border-l1);
      }
      .dsh-wft-step.is-done:not(:last-child)::before {
        background: color-mix(in srgb, var(--dsh-wft-success-ink) 66%, var(--dsw-alias-border-l1));
      }
      .dsh-wft-step.is-active:not(:last-child)::before {
        background: linear-gradient(to bottom, var(--dsw-alias-brand-primary), var(--dsw-alias-border-l1) 92%);
      }
      .dsh-wft-marker {
        position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; flex: none;
        width: 26px; height: 26px; border-radius: 50%;
        border: 1.5px solid var(--dsw-alias-border-l2);
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1);
        font-size: 12px; font-weight: 650; line-height: 1;
      }
      .dsh-wft-marker.is-pending {
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
        border-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 46%, var(--dsw-alias-border-l1));
      }
      .dsh-wft-marker.is-done {
        color: var(--dsh-wft-success-ink);
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, var(--dsw-alias-bg-layer-1));
        border-color: var(--dsh-wft-success-ink);
      }
      .dsh-wft-marker.is-active {
        color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary);
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent);
      }
      .dsh-wft-step-body { min-width: 0; padding-top: 3px; }
      .dsh-wft-step-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
      .dsh-wft-step-title { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 550; line-height: 1.5; overflow-wrap: anywhere; }
      .dsh-wft-step.is-pending .dsh-wft-step-title { color: var(--dsw-alias-label-secondary); font-weight: 500; }
      .dsh-wft-step.is-active .dsh-wft-step-title { font-weight: 650; }
      .dsh-wft-step-id {
        display: block; margin-top: 1px; color: var(--dsw-alias-label-secondary);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.55;
        overflow-wrap: anywhere;
      }
      .dsh-wft-step-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 1px; }
      .dsh-wft-step-meta .dsh-wft-step-id { margin-top: 0; }
      .dsh-wft-step-rollback {
        appearance: none; flex: none; padding: 0 6px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
        color: var(--dsw-alias-label-secondary); background: transparent;
        font-size: 10.5px; font-weight: 550; line-height: 1.65; cursor: pointer;
        transition: color .15s ease, border-color .15s ease, background-color .15s ease;
      }
      .dsh-wft-step-rollback:hover:not(:disabled) {
        color: var(--dsw-alias-brand-primary);
        border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent);
      }
      .dsh-wft-step-rollback:disabled { opacity: .42; cursor: not-allowed; }
      .dsh-wft-step-advance {
        appearance: none; flex: none; display: inline-flex; align-items: center; gap: 4px;
        padding: 1px 7px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 36%, var(--dsw-alias-border-l1));
        border-radius: 999px; color: var(--dsw-alias-brand-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent);
        font-size: 10.5px; font-weight: 650; line-height: 1.65; cursor: pointer;
        transition: color .15s ease, border-color .15s ease, background-color .15s ease;
      }
      .dsh-wft-step-advance:hover:not(:disabled) {
        border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 56%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent);
      }
      .dsh-wft-step-advance:disabled { opacity: .48; cursor: not-allowed; }
      .dsh-wft-step.is-selectable { cursor: pointer; }
      .dsh-wft-step.is-selectable:hover .dsh-wft-step-body { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, transparent); border-radius: 9px; }
      .dsh-wft-step.is-selected .dsh-wft-step-body {
        outline: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-border-l1));
        outline-offset: 3px; border-radius: 8px;
      }
      .dsh-wft-stage-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
      .dsh-wft-checklist-toggle {
        appearance: none; display: inline-flex; align-items: center; gap: 5px;
        padding: 2px 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
        color: var(--dsw-alias-label-secondary); background: transparent;
        font-size: 11px; font-weight: 600; line-height: 1.5; cursor: pointer;
      }
      .dsh-wft-checklist-toggle:hover {
        color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-wft-checklist-toggle[aria-expanded="true"] {
        color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-wft-checklist-caret { transition: transform .15s ease; }
      .dsh-wft-checklist-toggle[aria-expanded="true"] .dsh-wft-checklist-caret { transform: rotate(90deg); }
      .dsh-wft-checklist-toggle-count {
        padding: 0 4px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2);
        font-size: 10.5px; font-variant-numeric: tabular-nums;
      }
      .dsh-wft-checklist {
        margin-top: 7px; padding: 9px 10px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-wft-checklist-hint {
        margin: 0 0 7px; color: var(--dsw-alias-label-secondary);
        font-size: 11px; line-height: 1.55; overflow-wrap: anywhere;
      }
      .dsh-wft-checklist-conflict {
        margin: 0 0 7px; padding: 6px 8px;
        border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, var(--dsw-alias-border-l1));
        border-radius: 7px; color: var(--dsh-wft-warn-ink);
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1));
        font-size: 11px; line-height: 1.5; overflow-wrap: anywhere;
      }
      .dsh-wft-checklist-empty {
        margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.55; overflow-wrap: anywhere;
      }
      .dsh-wft-checklist-list, .dsh-wft-checklist-form {
        display: flex; flex-direction: column; gap: 5px; margin: 0; padding: 0; list-style: none;
      }
      .dsh-wft-checklist-row { display: flex; align-items: flex-start; gap: 6px; min-width: 0; }
      .dsh-wft-checklist-check {
        flex: none; width: 14px; height: 14px; margin: 3px 0 0; padding: 0;
        accent-color: var(--dsw-alias-brand-primary); cursor: pointer;
      }
      .dsh-wft-checklist-check:disabled { cursor: not-allowed; opacity: .55; }
      .dsh-wft-checklist-text {
        flex: 1; min-width: 0; color: var(--dsw-alias-label-primary);
        font-size: 12px; line-height: 1.55; overflow-wrap: anywhere;
      }
      .dsh-wft-checklist-text.is-done {
        color: var(--dsw-alias-label-secondary);
        text-decoration: line-through;
        text-decoration-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 52%, transparent);
      }
      .dsh-wft-checklist-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .dsh-wft-checklist-action {
        appearance: none; padding: 2px 7px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1);
        font-size: 11px; font-weight: 600; line-height: 1.5; cursor: pointer;
      }
      .dsh-wft-checklist-action:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2);
      }
      .dsh-wft-checklist-action-primary {
        color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary);
        border-color: var(--dsw-alias-brand-primary);
      }
      .dsh-wft-checklist-action-primary:hover:not(:disabled) {
        color: var(--dsw-alias-bg-base); border-color: transparent;
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary));
      }
      .dsh-wft-checklist-action:disabled { opacity: .5; cursor: not-allowed; }
      .dsh-wft-checklist-edit-row {
        display: flex; flex-wrap: wrap; align-items: center; gap: 5px; min-width: 0;
      }
      .dsh-wft-checklist-edit-row .dsh-wft-checklist-check { margin: 0; }
      .dsh-wft-checklist-input {
        flex: 1 1 120px; min-width: 0; padding: 4px 6px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font: inherit; font-size: 12px; line-height: 1.45;
      }
      .dsh-wft-checklist-input:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
      }
      .dsh-wft-checklist-input:disabled { opacity: .55; }
      .dsh-wft-checklist-row-actions { display: inline-flex; flex: none; align-items: center; gap: 3px; }
      .dsh-wft-checklist-mini {
        appearance: none; display: inline-flex; align-items: center; justify-content: center;
        width: 22px; height: 22px; padding: 0;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1);
        font-size: 12px; line-height: 1; cursor: pointer;
      }
      .dsh-wft-checklist-mini:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2);
      }
      .dsh-wft-checklist-mini:disabled { opacity: .38; cursor: not-allowed; }
      .dsh-wft-parallel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
      .dsh-wft-parallel-title { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 650; line-height: 1.5; overflow-wrap: anywhere; }
      .dsh-wft-parallel.is-done .dsh-wft-parallel-title,
      .dsh-wft-parallel.is-pending .dsh-wft-parallel-title { color: var(--dsw-alias-label-secondary); }
      .dsh-wft-parallel-meta {
        margin-top: 1px; color: var(--dsw-alias-label-secondary);
        font-size: 11px; line-height: 1.55; font-variant-numeric: tabular-nums;
      }
      .dsh-wft-parallel-hint {
        margin: 2px 0 9px; color: var(--dsw-alias-label-secondary);
        font-size: 11px; line-height: 1.5; overflow-wrap: anywhere;
      }
      .dsh-wft-branches { display: flex; flex-direction: column; gap: 9px; }
      .dsh-wft-branch {
        padding: 9px 10px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .dsh-wft-branch.is-pending { background: transparent; }
      .dsh-wft-branch.is-done {
        background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 5%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-branch-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
      .dsh-wft-branch-title { margin-right: auto; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 650; line-height: 1.45; overflow-wrap: anywhere; }
      .dsh-wft-branch.is-pending .dsh-wft-branch-title { color: var(--dsw-alias-label-secondary); font-weight: 550; }
      .dsh-wft-branch-meta {
        color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5; font-variant-numeric: tabular-nums;
      }
      .dsh-wft-branch-stages .dsh-wft-step { padding-bottom: 11px; }
      .dsh-wft-branch-stages .dsh-wft-step-title { font-size: 12.5px; }
      .dsh-wft-branch-stages .dsh-wft-marker { width: 24px; height: 24px; font-size: 11px; }
      .dsh-wft-branch-stages .dsh-wft-step { grid-template-columns: 24px minmax(0, 1fr); gap: 9px; }
      .dsh-wft-branch-stages .dsh-wft-step:not(:last-child)::before { left: 11px; top: 25px; }
      .dsh-wft-branch-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
      .dsh-wft-branch-tabs-label {
        flex-basis: 100%; margin-bottom: 1px; color: var(--dsw-alias-label-secondary);
        font-size: 11.5px; font-weight: 600; letter-spacing: .02em;
      }
      .dsh-wft-branch-tab {
        appearance: none; display: flex; flex-direction: column; align-items: flex-start; gap: 1px;
        min-width: 0; padding: 5px 9px 6px; text-align: left; cursor: pointer;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2);
        transition: background-color .15s ease, border-color .15s ease;
      }
      .dsh-wft-branch-tab:hover { border-color: var(--dsw-alias-border-l2); }
      .dsh-wft-branch-tab.is-selected {
        border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-border-l1));
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1));
        box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary);
      }
      .dsh-wft-branch-tab-title { max-width: 100%; font-size: 12px; font-weight: 650; line-height: 1.45; overflow-wrap: anywhere; }
      .dsh-wft-branch-tab-stage { max-width: 100%; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.45; overflow-wrap: anywhere; }
      .dsh-wft-notes { margin-top: 17px; padding: 12px 13px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
      .dsh-wft-notes .dsh-wft-section-title { margin-bottom: 8px; }
      .dsh-wft-notes ul { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
      .dsh-wft-notes li { position: relative; padding-left: 13px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.58; overflow-wrap: anywhere; }
      .dsh-wft-notes li::before {
        content: ''; position: absolute; top: .68em; left: 2px; width: 4px; height: 4px; border-radius: 50%;
        background: var(--dsw-alias-brand-primary);
      }
      .dsh-wft-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }
      .dsh-wft-footer {
        display: flex; align-items: flex-start; gap: 5px; margin-top: 14px;
        color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.55; overflow-wrap: anywhere;
      }
      .dsh-wft-footer svg { flex: none; margin-top: 1px; }
      .dsh-wft-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
      @media (max-width: 380px) {
        .dsh-wft-root { padding-left: 12px; padding-right: 12px; }
        .dsh-wft-preview-meta { display: none; }
        .dsh-wft-step-head { flex-direction: column; gap: 2px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .dsh-wft-root *, .dsh-wft-root *::before, .dsh-wft-root *::after {
          animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important;
        }
      }
    `

    function WorkflowIcon({ size = 18, ...rest }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      },
      h('rect', { x: 3, y: 4, width: 6, height: 5, rx: 1.5 }),
      h('rect', { x: 15, y: 4, width: 6, height: 5, rx: 1.5 }),
      h('rect', { x: 9, y: 15, width: 6, height: 5, rx: 1.5 }),
      h('path', { d: 'M6 9v2.5h12V9M12 11.5V15' }))
    }

    function RefreshIcon({ size = 15, ...rest }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      },
      h('path', { d: 'M20 7v5h-5' }),
      h('path', { d: 'M4.6 9.2A8 8 0 0 1 18.5 7L20 12' }),
      h('path', { d: 'M4 17v-5h5' }),
      h('path', { d: 'M19.4 14.8A8 8 0 0 1 5.5 17L4 12' }))
    }

    function CheckIcon({ size = 14, ...rest }) {
      return h('svg', {
        viewBox: '0 0 16 16', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      }, h('path', { d: 'm3.2 8.4 3 2.9 6.6-7' }))
    }

    function CopyIcon({ size = 14, ...rest }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      },
      h('rect', { x: 8, y: 8, width: 11, height: 11, rx: 2 }),
      h('path', { d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2' }))
    }

    function ChevronIcon({ size = 11, ...rest }) {
      return h('svg', {
        viewBox: '0 0 16 16', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      }, h('path', { d: 'm6 3.5 4.5 4.5L6 12.5' }))
    }

    function FileIcon({ size = 12, ...rest }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      }, h('path', { d: 'M6 3h8l4 4v14H6zM14 3v4h4' }))
    }

    function AlertIcon({ size = 15, ...rest }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      }, h('circle', { cx: 12, cy: 12, r: 9 }), h('path', { d: 'M12 7.5v5.3M12 16.4v.1' }))
    }

    function ShieldIcon({ size = 12, ...rest }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      }, h('path', { d: 'M12 3 5 6v5c0 4.2 2.7 7.8 7 10 4.3-2.2 7-5.8 7-10V6z' }), h('path', { d: 'm8.8 12 2.1 2.1 4.3-4.5' }))
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard !== undefined && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch { /* try the DOM selection fallback below */ }
      let textarea
      try {
        textarea = document.createElement('textarea')
        textarea.value = text
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.left = '-9999px'
        textarea.style.top = '0'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.focus()
        textarea.select()
        return document.execCommand('copy')
      } catch {
        return false
      } finally {
        if (textarea !== undefined) textarea.remove()
      }
    }

    function isCompleteState(state) {
      return state !== null && state !== undefined && state.counts.done === state.counts.total
    }

    function workflowSnapshotChanged(current, next) {
      if (current === null || current === undefined || next === null || next === undefined) return false
      return (current.status ?? null) !== (next.status ?? null)
        || (current.revision ?? null) !== (next.revision ?? null)
    }

    function isInteractiveEventTarget(target) {
      return target !== null
        && typeof target === 'object'
        && typeof target.closest === 'function'
        && target.closest('button, a, input, textarea, select, label, summary, [role="button"], [contenteditable="true"]') !== null
    }

    function resolveActiveStages(state) {
      if (state === null || state === undefined || !Array.isArray(state.stages)) return []
      const ids = Array.isArray(state.activeStageIds) && state.activeStageIds.length > 0
        ? state.activeStageIds
        : (state.activeIndex >= 0 ? [state.stages[state.activeIndex]?.id] : [])
      return ids.map(id => state.stages.find(stage => stage.id === id)).filter(stage => stage !== undefined)
    }

    function promptForStage(snapshot, state, stageId) {
      if (typeof stageId !== 'string' || stageId === '') return ''
      const prompts = snapshot?.prompts
      if (prompts !== null && typeof prompts === 'object' && typeof prompts[stageId] === 'string') return prompts[stageId]
      if (state?.activeStageId === stageId && typeof snapshot?.prompt === 'string') return snapshot.prompt
      return ''
    }

    function shortPromptForStage(snapshot, state, stageId) {
      if (typeof stageId !== 'string' || stageId === '') return ''
      const prompts = snapshot?.shortPrompts
      if (prompts !== null && typeof prompts === 'object' && typeof prompts[stageId] === 'string') return prompts[stageId]
      if (state?.activeStageId === stageId && typeof snapshot?.shortPrompt === 'string') return snapshot.shortPrompt
      return ''
    }

    function checklistOf(stage) {
      if (!Array.isArray(stage?.checklist)) return []
      return stage.checklist
        .filter(item => item !== null && typeof item === 'object' && typeof item.text === 'string')
        .map(item => ({ text: item.text, checked: item.checked === true }))
    }

    function checklistCounts(items) {
      const total = items.length
      const done = items.filter(item => item.checked === true).length
      return { total, done }
    }

    let checklistUidSeed = 0

    function toChecklistDraft(items) {
      return (Array.isArray(items) ? items : []).map(item => ({
        text: typeof item?.text === 'string' ? item.text : '',
        checked: item?.checked === true,
        uid: `cl-${++checklistUidSeed}`,
      }))
    }

    function checklistSignature(items) {
      return JSON.stringify((Array.isArray(items) ? items : []).map(item => [
        typeof item?.text === 'string' ? item.text : '',
        item?.checked === true,
      ]))
    }

    function pruneEditingChecklists(previous, snapshot) {
      const entries = Object.entries(previous ?? {})
      if (entries.length === 0) return previous ?? {}
      if (snapshot?.status !== 'ready' || !Array.isArray(snapshot?.state?.stages)) return {}
      const stageIds = new Set(snapshot.state.stages.map(stage => stage.id))
      const retained = entries.filter(([stageId, editing]) => editing === true && stageIds.has(stageId))
      if (retained.length === entries.length) return previous
      return Object.fromEntries(retained)
    }

    function toggleChecklistItem(items, index, checked) {
      return items.map((item, itemIndex) => itemIndex === index ? { ...item, checked: checked === true } : { ...item })
    }

    function moveChecklistItem(items, index, delta) {
      const target = index + delta
      if (target < 0 || target >= items.length) return items.map(item => ({ ...item }))
      const next = items.map(item => ({ ...item }))
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    }

    function normalizeChecklistDraft(items) {
      return (Array.isArray(items) ? items : [])
        .map(item => ({ text: typeof item?.text === 'string' ? item.text.trim() : '', checked: item?.checked === true }))
        .filter(item => item.text !== '')
    }

    function sourceTextStyle(source) {
      const text = typeof source === 'string' ? source : ''
      const crlf = (text.match(/\r\n/g) ?? []).length
      const lf = (text.match(/(?<!\r)\n/g) ?? []).length
      return {
        bom: text.startsWith('\uFEFF'),
        lineEnding: crlf > 0 && crlf >= lf ? '\r\n' : '\n',
      }
    }

    function applySourceTextStyle(value, style) {
      const text = typeof value === 'string' ? value : ''
      const normalized = text.replace(/\r\n?/g, '\n')
      const withBom = style?.bom === true && !normalized.startsWith('\uFEFF') ? `\uFEFF${normalized}` : normalized
      return style?.lineEnding === '\r\n' ? withBom.replace(/\n/g, '\r\n') : withBom
    }

    function formatHistoryTime(value) {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      const pad = number => String(number).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    }

    function historyStatusLabel(status, t) {
      const key = `history.status.${status}`
      const label = t(key)
      return label === key ? String(status ?? '') : label
    }

    function historyOptionLabel(entry, t) {
      const revision = typeof entry?.revision === 'string' ? entry.revision.slice(0, 8) : '—'
      const time = formatHistoryTime(entry?.recordedAt)
      return [time, revision, historyStatusLabel(entry?.status, t)].filter(part => part !== '').join(' · ')
    }

    function advanceActionKey(state, active) {
      if (state !== null && state !== undefined && Array.isArray(state.blocks) && active.blockType === 'parallel') {
        if (active.branchStageIndex + 1 < active.branchStageCount) return 'action.advance'
        const group = state.blocks[active.blockIndex]
        const statusById = new Map(state.stages.map(stage => [stage.id, stage.status]))
        const otherBranchPending = group.branches.some(branch => branch.id !== active.branchId
          && branch.stageIds.some(id => statusById.get(id) !== 'done'))
        if (otherBranchPending) return 'action.advanceNoNext'
        return state.blocks[active.blockIndex + 1] === undefined ? 'action.advanceLast' : 'action.advance'
      }
      if (state !== null && state !== undefined && Array.isArray(state.blocks) && active.blockType === 'stage') {
        return state.blocks[active.blockIndex + 1] === undefined ? 'action.advanceLast' : 'action.advance'
      }
      const pendingAfter = state.stages.slice(active.index + 1).some(stage => stage.status === 'pending')
      if (pendingAfter) return 'action.advance'
      const pendingBefore = state.stages.slice(0, active.index).some(stage => stage.status === 'pending')
      return pendingBefore ? 'action.advanceNoNext' : 'action.advanceLast'
    }

    function transitionNotice(snapshot, transition, t) {
      let text = `${t('notice.completed')}${transition.completed.title}`
      const state = snapshot?.state
      if (isCompleteState(state)) return text + t('notice.allDone')
      if (state !== null && state !== undefined && Array.isArray(state.blocks) && Array.isArray(transition.activated)) {
        if (transition.activated.length > 0) {
          return text + `${t('notice.next')}${transition.activated.map(stage => stage.title).join(t('list.sep'))}`
        }
        if (transition.branchCompleted === true && transition.groupCompleted !== true) {
          return text + t('notice.branchDone')
        }
      }
      if (state !== undefined && state !== null && state.activeIndex >= 0) {
        return text + `${t('notice.next')}${state.stages[state.activeIndex].title}`
      }
      if (transition.current !== null && transition.current !== undefined) return text + `${t('notice.next')}${transition.current.title}`
      return text + t('notice.noNext')
    }

    function rollbackNotice(rollback, t) {
      if (rollback === null || rollback === undefined) return t('notice.rolledBack')
      const title = rollback.stage?.title ?? ''
      let text = `${t('notice.rolledBack')}${title}`
      if (rollback.status === 'active') {
        text += `${t('notice.next')}${title}`
      } else {
        text += t('notice.rollbackPending')
        if (rollback.current !== null && rollback.current !== undefined && rollback.current.id !== rollback.stage?.id) {
          text += `${t('notice.next')}${rollback.current.title}`
        }
      }
      const dependents = Array.isArray(rollback.dependents) ? rollback.dependents : []
      if (dependents.length > 0) {
        text += `${t('notice.rollbackDependents')}${dependents.map(stage => stage.title).join(t('list.sep'))}`
      }
      return text
    }

    function RollbackButton({ t, stage, onRollback, canRollback }) {
      if (stage.status !== 'done' || typeof onRollback !== 'function') return null
      return h('button', {
        type: 'button', className: 'dsh-wft-step-rollback',
        onClick: () => onRollback(stage.id),
        disabled: canRollback === false,
        title: t('action.rollbackTitle'),
        'aria-label': `${t('action.rollback')} ${stage.title}`,
        'data-wf-rollback': stage.id,
      }, t('action.rollback'))
    }

    function ChecklistRows({
      t, stage, items, editing = false, draft = [], busy = false, saving = false, conflict = false,
      readOnly = false, actionRef, onEdit, onCancel, onSave, onDraftChange, onAdd, onRemove, onMove, onToggle,
    }) {
      const editingMode = editing === true
      const source = editingMode ? draft : items
      const disabled = busy === true || readOnly === true
      const hint = readOnly ? t('checklist.readOnly') : t('checklist.hint')
      const itemLabel = (item, index) => {
        const text = typeof item?.text === 'string' && item.text.trim() !== '' ? item.text : t('checklist.placeholder')
        return `${t('checklist.title')} ${index + 1}: ${text}`
      }
      const list = editingMode
        ? (source.length === 0
          ? h('p', { className: 'dsh-wft-checklist-empty' }, t('checklist.empty'))
          : h('div', { className: 'dsh-wft-checklist-form' }, source.map((item, index) => {
            const label = itemLabel(item, index)
            return h('div', {
              key: item.uid ?? String(index), className: 'dsh-wft-checklist-edit-row',
              'data-wf-checklist-edit-row': index,
            },
            h('input', {
              type: 'checkbox', className: 'dsh-wft-checklist-check', checked: item.checked === true,
              disabled, onChange: () => onDraftChange?.(index, { checked: item.checked !== true }),
              'aria-label': label, 'data-wf-checklist-edit-check': index,
            }),
            h('input', {
              type: 'text', className: 'dsh-wft-checklist-input', value: item.text,
              placeholder: t('checklist.placeholder'), disabled, autoFocus: index === 0,
              onChange: event => onDraftChange?.(index, { text: event.target.value }),
              'aria-label': label, 'data-wf-checklist-input': index,
            }),
            h('span', { className: 'dsh-wft-checklist-row-actions' },
              h('button', {
                type: 'button', className: 'dsh-wft-checklist-mini', disabled: disabled || index === 0,
                onClick: () => onMove?.(index, -1), title: t('checklist.moveUp'),
                'aria-label': `${t('checklist.moveUp')} ${label}`, 'data-wf-checklist-move-up': index,
              }, '↑'),
              h('button', {
                type: 'button', className: 'dsh-wft-checklist-mini', disabled: disabled || index === source.length - 1,
                onClick: () => onMove?.(index, 1), title: t('checklist.moveDown'),
                'aria-label': `${t('checklist.moveDown')} ${label}`, 'data-wf-checklist-move-down': index,
              }, '↓'),
              h('button', {
                type: 'button', className: 'dsh-wft-checklist-mini', disabled,
                onClick: () => onRemove?.(index), title: t('checklist.remove'),
                'aria-label': `${t('checklist.remove')} ${label}`, 'data-wf-checklist-remove': index,
              }, '×')))
          })))
        : (source.length === 0
          ? h('p', { className: 'dsh-wft-checklist-empty' }, t('checklist.empty'))
          : h('ul', { className: 'dsh-wft-checklist-list' }, source.map((item, index) => h('li', {
            key: item.uid ?? String(index), className: 'dsh-wft-checklist-row',
            'data-wf-checklist-item': index,
          },
          h('input', {
            type: 'checkbox', className: 'dsh-wft-checklist-check', checked: item.checked === true,
            disabled, onChange: () => onToggle?.(index, item.checked !== true),
            'aria-label': itemLabel(item, index),
            'data-wf-checklist-check': index,
          }),
          h('span', { className: `dsh-wft-checklist-text${item.checked === true ? ' is-done' : ''}` }, item.text)))))
      const actions = editingMode
        ? h('div', { className: 'dsh-wft-checklist-actions' },
          !readOnly ? h('button', {
            type: 'button', className: 'dsh-wft-checklist-action', disabled: busy,
            onClick: onAdd, autoFocus: source.length === 0, 'data-wf-checklist-add': stage.id,
          }, t('checklist.add')) : null,
          !readOnly ? h('button', {
            type: 'button', className: 'dsh-wft-checklist-action dsh-wft-checklist-action-primary',
            disabled: busy || conflict, onClick: onSave, title: conflict ? t('checklist.conflict') : undefined,
            'data-wf-checklist-save': stage.id,
          }, saving ? t('checklist.saving') : t('checklist.save')) : null,
          !readOnly ? h('button', {
            type: 'button', className: 'dsh-wft-checklist-action', disabled: busy,
            onClick: onCancel, 'data-wf-checklist-cancel': stage.id,
          }, t('checklist.cancel')) : null)
        : (!readOnly ? h('div', { className: 'dsh-wft-checklist-actions' },
          h('button', {
            type: 'button', className: 'dsh-wft-checklist-action', disabled: busy,
            onClick: onEdit, ref: actionRef, 'data-wf-checklist-edit': stage.id,
          }, source.length === 0 ? t('checklist.add') : t('checklist.edit'))) : null)
      return h('div', {
        className: 'dsh-wft-checklist', 'data-wf-checklist': stage.id,
        'data-wf-checklist-editing': editingMode ? 'true' : 'false',
      },
      h('p', { className: 'dsh-wft-checklist-hint' }, hint),
      conflict === true && editingMode
        ? h('p', {
          className: 'dsh-wft-checklist-conflict', role: 'alert',
          'data-wf-checklist-conflict': stage.id,
        }, t('checklist.conflict'))
        : null,
      list,
      actions)
    }

    function ChecklistEditor(props) {
      const { stage, items, onSave, onEditingChange, busy = false, saving = false, readOnly = false } = props
      const signature = checklistSignature(items)
      const [editing, setEditing] = useState(false)
      const [draft, setDraft] = useState(() => toChecklistDraft(items))
      const [baseSignature, setBaseSignature] = useState(signature)
      const actionRef = useRef(null)
      const returnFocusRef = useRef(false)
      const conflict = editing === true && signature !== baseSignature
      useEffect(() => {
        if (!editing) {
          setDraft(toChecklistDraft(items))
          setBaseSignature(signature)
        }
      }, [signature, editing, stage.id])
      useEffect(() => {
        if (!editing && returnFocusRef.current) {
          returnFocusRef.current = false
          if (actionRef.current !== null && typeof actionRef.current.focus === 'function') {
            actionRef.current.focus()
          }
        }
      }, [editing])
      useEffect(() => {
        if (readOnly === true && editing === true) {
          setDraft(toChecklistDraft(items))
          setBaseSignature(signature)
          returnFocusRef.current = false
          setEditing(false)
          onEditingChange?.(stage.id, false)
        }
      }, [readOnly, editing, signature, stage.id])
      const setEditingState = (value) => {
        setEditing(value)
        onEditingChange?.(stage.id, value)
      }
      const startEditing = () => {
        setDraft(toChecklistDraft(items))
        setBaseSignature(signature)
        returnFocusRef.current = false
        setEditingState(true)
      }
      const cancelEditing = () => {
        setDraft(toChecklistDraft(items))
        setBaseSignature(signature)
        returnFocusRef.current = true
        setEditingState(false)
      }
      const changeDraft = (index, patch) => {
        setDraft(previous => previous.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item))
      }
      const addDraft = () => setDraft(previous => [...previous, {
        text: '', checked: false, uid: `cl-${++checklistUidSeed}`,
      }])
      const removeDraft = index => setDraft(previous => previous.filter((_, itemIndex) => itemIndex !== index))
      const moveDraft = (index, delta) => setDraft(previous => moveChecklistItem(previous, index, delta))
      const saveDraft = async () => {
        if (typeof onSave !== 'function' || conflict || busy) return
        const next = normalizeChecklistDraft(draft)
        const ok = await onSave(stage.id, next)
        if (ok !== false) {
          returnFocusRef.current = true
          setEditingState(false)
        }
      }
      return h(ChecklistRows, {
        ...props,
        editing,
        draft,
        busy,
        saving,
        conflict,
        actionRef,
        onEdit: startEditing,
        onCancel: cancelEditing,
        onSave: saveDraft,
        onDraftChange: changeDraft,
        onAdd: addDraft,
        onRemove: removeDraft,
        onMove: moveDraft,
      })
    }

    function StageRow(props) {
      const {
        t, stage, expanded = false, onToggleStage, savingChecklist = false, checklistBusy = false,
        editingChecklist = false, readOnly = false, onChecklistToggle, onChecklistSave,
        onChecklistEditingChange, onRollback, canRollback, onAdvance, canAdvance,
        advancing = false, selected = false, onSelectStage,
      } = props
      const checklist = checklistOf(stage)
      const counts = checklistCounts(checklist)
      const panelId = `dsh-wft-checklist-panel-${stage.id}`
      const selectable = stage.status === 'active' && typeof onSelectStage === 'function'
      return h('li', {
        className: `dsh-wft-step is-${stage.status}${selected ? ' is-selected' : ''}${selectable ? ' is-selectable' : ''}`,
        'data-wf-stage': stage.id, 'data-wf-stage-status': stage.status,
        'data-wf-stage-selected': selected ? 'true' : undefined,
        'aria-current': stage.status === 'active' ? 'step' : undefined,
        onClick: selectable
          ? event => {
            if (isInteractiveEventTarget(event?.target)) return
            onSelectStage(stage.id)
          }
          : undefined,
      },
      h('span', { className: `dsh-wft-marker is-${stage.status}`, 'aria-hidden': true },
        stage.status === 'done' ? h(CheckIcon, { size: 14 }) : String(stage.index + 1)),
      h('div', { className: 'dsh-wft-step-body' },
        h('div', { className: 'dsh-wft-step-head' },
          h('span', { className: 'dsh-wft-step-title' }, stage.title),
          h(Badge, { t, status: stage.status })),
        h('div', { className: 'dsh-wft-step-meta' },
          h('span', { className: 'dsh-wft-step-id' }, stage.id),
          stage.status === 'active' && typeof onAdvance === 'function'
            ? h('button', {
              type: 'button', className: 'dsh-wft-step-advance',
              onClick: event => {
                event?.stopPropagation?.()
                onAdvance(stage.id)
              },
              disabled: canAdvance === false || advancing === true,
              title: readOnly ? t('state.readOnlyTitle') : t('action.complete'),
              'aria-label': `${t('action.complete')} ${stage.title}`,
              'aria-busy': advancing === true ? 'true' : undefined,
              'data-wf-step-advance': stage.id,
            },
            advancing === true
              ? h('span', { className: 'dsh-wft-spinner dsh-wft-inline-spinner', 'aria-hidden': true })
              : h(CheckIcon, { size: 11 }),
            advancing === true ? t('action.completing') : t('action.complete'))
            : h(RollbackButton, { t, stage, onRollback, canRollback })),
        h('div', { className: 'dsh-wft-stage-tools' },
          h('button', {
            type: 'button', className: 'dsh-wft-checklist-toggle',
            onClick: () => onToggleStage?.(stage.id),
            disabled: editingChecklist === true,
            'aria-expanded': expanded === true ? 'true' : 'false', 'aria-controls': panelId,
            title: editingChecklist === true ? t('checklist.toggleEditingHint') : t('checklist.toggle'),
            'aria-label': editingChecklist === true ? t('checklist.toggleEditingHint') : `${t('checklist.toggle')} ${stage.title}`,
            'data-wf-checklist-toggle': stage.id,
          },
          h(ChevronIcon, { className: 'dsh-wft-checklist-caret' }),
          h('span', null, t('checklist.title')),
          h('span', { className: 'dsh-wft-checklist-toggle-count' }, `${counts.done} / ${counts.total}`))),
        expanded === true
          ? h('div', { id: panelId, 'data-wf-checklist-panel': stage.id },
            h(ChecklistEditor, {
              t, stage, items: checklist, readOnly,
              busy: checklistBusy === true || savingChecklist === true,
              saving: savingChecklist === true,
              onToggle: (index, checked) => onChecklistToggle?.(stage.id, index, checked),
              onSave: (stageId, items) => onChecklistSave?.(stageId, items),
              onEditingChange: (stageId, editing) => onChecklistEditingChange?.(stageId, editing),
            }))
          : null))
    }

    function SourcePanel({
      t, sourceInfo, loading = false, saving = false, draft = '', dirty = false, conflict = false,
      error = null, onChange, onSave, onReload,
    }) {
      const info = sourceInfo
      const revision = typeof info?.revision === 'string' ? info.revision : null
      const reloadButton = h('button', {
        type: 'button', className: 'dsh-wft-btn', onClick: onReload, disabled: loading || saving,
        'data-wf-source-reload': '', 'aria-busy': loading ? 'true' : undefined,
      },
      loading ? h('span', { className: 'dsh-wft-spinner dsh-wft-inline-spinner', 'aria-hidden': true }) : h(RefreshIcon, { size: 14 }),
      t(dirty || conflict ? 'source.discard' : 'source.reload'))
      let body
      if (info === null || info === undefined) {
        if (error !== null && error !== undefined && loading !== true) {
          body = [
            h(Notice, { key: 'source-error', kind: 'error' },
              `${t('source.readFailed')}${error.message ?? ''}`),
            h('div', { key: 'source-error-actions', className: 'dsh-wft-source-actions' }, reloadButton),
          ]
        } else {
          body = h('div', { className: 'dsh-wft-source-loading', role: 'status', 'data-wf-source-loading': '' },
            h('span', { className: 'dsh-wft-spinner', 'aria-hidden': true }), t('source.loading'))
        }
      } else {
        body = [
          error !== null && error !== undefined
            ? h(Notice, { key: 'source-read-error', kind: 'error' },
              `${t('source.readFailed')}${error.message ?? ''}`)
            : null,
          info.exists === false
            ? h('p', { key: 'source-missing', className: 'dsh-wft-source-missing', 'data-wf-source-missing': '' }, t('source.missing'))
            : null,
          conflict === true
            ? h('div', { key: 'source-conflict', className: 'dsh-wft-alert dsh-wft-alert-warn', role: 'alert', 'data-wf-source-conflict': '' },
              h(AlertIcon, { size: 15 }), h('div', { className: 'dsh-wft-alert-text' }, t('source.conflict')))
            : null,
          h('textarea', {
            key: 'source-editor', className: 'dsh-wft-source-editor', value: draft,
            onChange: event => onChange?.(event.target.value), disabled: saving,
            rows: 18, wrap: 'off', spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off',
            'aria-label': t('source.heading'), 'aria-invalid': conflict === true ? 'true' : undefined,
            'data-wf-source-editor': '',
          }),
          h('p', { key: 'source-hint', className: 'dsh-wft-source-hint' }, t('source.editHint')),
          h('div', { key: 'source-actions', className: 'dsh-wft-source-actions' },
            h('button', {
              type: 'button', className: 'dsh-wft-btn dsh-wft-btn-primary',
              onClick: onSave, disabled: saving || loading || conflict === true || dirty !== true,
              'data-wf-source-save': '', 'data-wf-source-dirty': dirty === true ? 'true' : 'false',
              'aria-busy': saving ? 'true' : undefined,
            },
            saving ? h('span', { className: 'dsh-wft-spinner dsh-wft-inline-spinner', 'aria-hidden': true }) : h(CheckIcon, { size: 14 }),
            saving ? t('source.saving') : t('source.save')),
            reloadButton),
        ]
      }
      return h('section', { className: 'dsh-wft-source', 'data-wf-source': '', 'aria-label': t('source.heading') },
        h('div', { className: 'dsh-wft-source-head' },
          h('h3', { className: 'dsh-wft-section-title' }, t('source.heading')),
          h('div', { className: 'dsh-wft-source-badges' },
            dirty === true
              ? h('span', { className: 'dsh-wft-source-unsaved', 'data-wf-source-unsaved': '' }, t('source.unsaved'))
              : null,
            revision === null ? null : h('span', {
              className: 'dsh-wft-source-revision', title: revision,
            }, `${t('source.revision')} ${revision.slice(0, 8)}`))),
        ...(Array.isArray(body) ? body : [body]))
    }

    function HistoryControl({
      t, history, selectedId, onSelect, onRollback, busy = false, rollingBack = false, historyLimit = 10,
    }) {
      const entries = Array.isArray(history) ? history : []
      if (entries.length === 0) return null
      const selected = entries.find(entry => entry.id === selectedId) ?? entries[0]
      return h('section', {
        className: 'dsh-wft-history', 'data-wf-history': '', 'aria-label': t('history.title'),
      },
      h('details', { className: 'dsh-wft-history-details' },
        h('summary', {
          className: 'dsh-wft-history-summary', title: t('history.toggle'), 'data-wf-history-toggle': '',
        },
        h(ChevronIcon, { className: 'dsh-wft-history-caret' }),
        h('span', { className: 'dsh-wft-history-summary-title' }, t('history.title')),
        h('span', { className: 'dsh-wft-history-count' }, String(entries.length))),
        h('div', { className: 'dsh-wft-history-body' },
          h('p', { className: 'dsh-wft-history-hint' },
            `${t('history.hint')} ${t('history.limitPrefix')} ${historyLimit}${t('history.limitSuffix')}.`),
          h('div', { className: 'dsh-wft-history-row' },
            h('select', {
              className: 'dsh-wft-history-select', value: selected.id,
              onChange: event => onSelect?.(event.target.value), disabled: busy,
              'aria-label': t('history.select'), 'data-wf-history-select': '',
            }, ...entries.map(entry => h('option', {
              key: entry.id, value: entry.id,
            }, historyOptionLabel(entry, t)))),
            h('button', {
              type: 'button', className: 'dsh-wft-btn dsh-wft-btn-primary',
              onClick: () => onRollback?.(selected), disabled: busy,
              'data-wf-history-rollback': '', 'aria-busy': rollingBack ? 'true' : undefined,
            },
            rollingBack ? h('span', { className: 'dsh-wft-spinner dsh-wft-inline-spinner', 'aria-hidden': true }) : h(RefreshIcon, { size: 14 }),
            rollingBack ? t('history.rollingBack') : t('history.rollback'))))))
    }

    function Header({
      t, snapshot, refreshing, onRefresh, updateAvailable = false,
      view = 'flow', onSelectView, overviewOpen = false, onToggleOverview, overviewContent = null,
    }) {
      const title = snapshot?.state?.project ?? snapshot?.projectDirectoryName ?? t('tab.title')
      const showViews = typeof onSelectView === 'function'
      const showOverview = view === 'flow' && typeof onToggleOverview === 'function' && overviewContent !== null
      const refreshButton = h('button', {
        type: 'button', className: 'dsh-wft-icon-btn', onClick: onRefresh, disabled: refreshing,
        title: t('action.refresh'), 'aria-label': t('action.refresh'), 'data-wf-refresh': '',
      }, h(RefreshIcon, { className: refreshing ? 'dsh-wft-spin' : undefined }), h('span', null, t('action.refreshShort')))
      const overviewButton = showOverview
        ? h('button', {
          type: 'button',
          className: `dsh-wft-icon-btn${overviewOpen === true ? ' is-active' : ''}`,
          onClick: onToggleOverview, 'aria-expanded': overviewOpen === true ? 'true' : 'false',
          'aria-controls': 'dsh-wft-overview-popover',
          title: overviewOpen === true ? t('overview.close') : t('overview.button'),
          'data-wf-overview-toggle': '',
        }, h(WorkflowIcon, { size: 13 }), h('span', null, t('overview.button')))
        : null
      return h('header', { className: 'dsh-wft-head-wrap' },
        h('div', { className: 'dsh-wft-head' },
          h('div', { className: 'dsh-wft-head-main' },
            h('div', { className: 'dsh-wft-eyebrow' }, h(WorkflowIcon, { size: 13 }), t('head.eyebrow')),
            h('h2', { className: 'dsh-wft-project' }, title)),
          view === 'source' ? null : h('div', { className: 'dsh-wft-head-actions' }, overviewButton, refreshButton)),
        showViews
          ? h('div', {
            className: 'dsh-wft-view-tabs', role: 'group', 'aria-label': t('view.label'), 'data-wf-view-tabs': '',
          }, ...['flow', 'prompt', 'source'].map(candidate => {
            const selected = candidate === view
            return h('button', {
              key: candidate, type: 'button',
              className: `dsh-wft-view-tab${selected ? ' is-selected' : ''}`,
              onClick: () => onSelectView(candidate),
              'aria-pressed': selected ? 'true' : 'false',
              'data-wf-view-tab': candidate,
            }, t(`view.${candidate}`))
          }))
          : null,
        view === 'source' || updateAvailable !== true
          ? null
          : h('button', {
            type: 'button', className: 'dsh-wft-update', onClick: onRefresh, disabled: refreshing,
            title: t('action.refresh'), 'aria-label': `${t('update.available')}，${t('update.action')}`,
            'data-wf-update': '',
          }, h(RefreshIcon, { size: 14 }), h('span', null, t('update.available')),
          h('span', { className: 'dsh-wft-update-action' }, t('update.action'))),
        showOverview && overviewOpen === true
          ? h('div', {
            id: 'dsh-wft-overview-popover', className: 'dsh-wft-overview-popover',
            role: 'dialog', 'aria-label': t('overview.title'), 'data-wf-overview-popover': '',
          },
          h('div', { className: 'dsh-wft-overview-popover-head' },
            h('strong', null, t('overview.title')),
            h('button', {
              type: 'button', className: 'dsh-wft-overview-close', onClick: onToggleOverview,
              'aria-label': t('overview.close'), 'data-wf-overview-close': '',
            }, '×')),
          h('div', { className: 'dsh-wft-overview-scroll' }, overviewContent))
          : null)
    }

    function PathRow({ t, snapshot }) {
      if (snapshot === null || snapshot === undefined || typeof snapshot.workflowFile !== 'string') return null
      return h('div', { className: 'dsh-wft-path-row' },
        h('span', { className: 'dsh-wft-path', title: snapshot.workflowFile },
          h(FileIcon), snapshot.workflowFile),
        snapshot.state !== null && typeof snapshot.state?.version === 'number'
          ? h('span', { className: 'dsh-wft-version' }, `v${snapshot.state.version}`)
          : null,
        snapshot.status === 'fallback' ? h('span', { className: 'dsh-wft-readonly' }, t('state.readOnlyBadge')) : null)
    }

    function Notice({ kind, children }) {
      return h('div', {
        className: `dsh-wft-alert dsh-wft-alert-${kind}`,
        role: kind === 'success' ? 'status' : 'alert',
        'data-wf-alert': kind,
      }, h(kind === 'success' ? CheckIcon : AlertIcon, { size: 15 }), h('div', { className: 'dsh-wft-alert-text' }, children))
    }

    function Badge({ t, status }) {
      return h('span', { className: `dsh-wft-badge dsh-wft-badge-${status}` }, t(`status.${status}`))
    }

    function OverviewMap({ t, state, selectedId = null, onSelectStage }) {
      const stageById = new Map(state.stages.map(stage => [stage.id, stage]))
      const blocks = state.version === 2 && Array.isArray(state.blocks)
        ? state.blocks
        : state.stages.map(stage => ({ type: 'stage', stageId: stage.id }))
      const node = (stage, key = stage.id) => h('button', {
        key, type: 'button',
        className: `dsh-wft-map-node is-${stage.status}${stage.id === selectedId ? ' is-selected' : ''}`,
        onClick: () => onSelectStage?.(stage.id),
        title: t('overview.locate'), 'aria-label': `${t('overview.locate')} ${stage.title}`,
        'aria-pressed': stage.id === selectedId ? 'true' : 'false', 'data-wf-map-stage': stage.id,
      }, stage.title)
      const elements = []
      blocks.forEach((block, blockIndex) => {
        const keyBase = block.id ?? block.stageId ?? blockIndex
        if (blockIndex > 0) {
          elements.push(h('span', {
            key: `map-link-${keyBase}`, className: 'dsh-wft-map-link', 'aria-hidden': true,
          }))
        }
        if (block.type === 'stage') {
          const stage = stageById.get(block.stageId)
          if (stage !== undefined) {
            elements.push(h('div', { key: `map-stage-${stage.id}`, className: 'dsh-wft-map-row' }, node(stage)))
          }
          return
        }
        const branches = Array.isArray(block.branches) ? block.branches : []
        elements.push(h('div', {
          key: `map-parallel-${block.id}`, className: 'dsh-wft-map-parallel',
          'data-wf-map-parallel': block.id,
        },
        h('div', {
          className: 'dsh-wft-map-branches',
          style: { '--wf-map-branches': String(Math.max(branches.length, 1)) },
        }, branches.map(branch => {
          const stages = (Array.isArray(branch.stageIds) ? branch.stageIds : [])
            .map(id => stageById.get(id)).filter(stage => stage !== undefined)
          return h('div', {
            key: branch.id, className: 'dsh-wft-map-branch', 'data-wf-map-branch': branch.id,
          }, stages.flatMap((stage, index) => [
            index > 0
              ? h('span', { key: `map-link-${branch.id}-${stage.id}`, className: 'dsh-wft-map-link', 'aria-hidden': true })
              : null,
            node(stage),
          ].filter(Boolean)))
        }))))
      })
      return h('div', {
        className: 'dsh-wft-map', 'data-wf-map': '', role: 'group', 'aria-label': t('overview.title'),
      }, elements)
    }

    function PromptPanel({
      t, snapshot, activeStages, selectedId, prompt, promptMode = 'full', copied,
      onSelectBranch, onPromptModeChange, onCopy,
    }) {
      const { state } = snapshot
      const active = activeStages.find(stage => stage.id === selectedId) ?? activeStages[0]
      if (active === undefined) {
        const allDone = state.counts.done === state.stages.length
        return h('section', {
          className: 'dsh-wft-prompt-view is-empty', 'data-wf-prompt-view': '', 'aria-label': t('summary.preview'),
        },
        h('div', { className: 'dsh-wft-prompt-empty' },
          h('span', { className: 'dsh-wft-complete-icon', 'aria-hidden': true }, h(CheckIcon, { size: 17 })),
          h('div', null,
            h('h3', null, t(allDone ? 'summary.allDoneTitle' : 'summary.noActiveTitle')),
            h('p', null, t(allDone ? 'summary.allDoneBody' : 'summary.noActiveBody')))))
      }
      const mode = promptMode === 'short' ? 'short' : 'full'
      const missing = Array.isArray(active.missingFields) ? active.missingFields : []
      const kicker = state.version === 2 && active.blockType === 'parallel'
        ? `${t('summary.parallelBranch')} · ${active.branchTitle} · ${active.branchStageIndex + 1} / ${active.branchStageCount}`
        : `${t('summary.currentStage')} · ${active.index + 1} / ${state.stages.length}`
      return h('section', {
        className: 'dsh-wft-prompt-view', 'data-wf-prompt-view': active.id, 'aria-label': t('summary.preview'),
      },
      h(BranchSwitcher, { t, activeStages, selectedId: active.id, onSelect: onSelectBranch }),
      h('div', { className: 'dsh-wft-prompt-view-head' },
        h('div', { className: 'dsh-wft-prompt-view-head-main' },
          h('span', { className: 'dsh-wft-kicker' }, kicker),
          h('div', { className: 'dsh-wft-prompt-title-row' },
            h('h3', { className: 'dsh-wft-prompt-view-title' }, active.title),
            h(Badge, { t, status: active.status }))),
        h('button', {
          type: 'button', onClick: onCopy, disabled: typeof prompt !== 'string' || prompt.length === 0,
          className: `dsh-wft-btn dsh-wft-btn-primary dsh-wft-prompt-copy${copied ? ' dsh-wft-is-copied' : ''}`,
          'data-wf-copy': '', 'data-copied': copied ? 'true' : 'false',
        }, h(copied ? CheckIcon : CopyIcon), t(copied ? 'action.copied' : 'action.copyPrompt'))),
      missing.length > 0
        ? h('div', { className: 'dsh-wft-incomplete', role: 'status' },
          `${t('summary.incomplete')} ${missing.map(field => t(`field.${field}`)).join(t('list.sep'))}`)
        : null,
      h('div', { className: 'dsh-wft-prompt-mode', 'data-wf-prompt-mode': mode },
        h('span', { className: 'dsh-wft-prompt-mode-label' }, t('summary.promptMode')),
        h('div', { className: 'dsh-wft-prompt-mode-tabs', role: 'group', 'aria-label': t('summary.promptMode') },
          ...['full', 'short'].map(candidate => h('button', {
            key: candidate, type: 'button',
            className: `dsh-wft-prompt-mode-tab${mode === candidate ? ' is-selected' : ''}`,
            onClick: () => onPromptModeChange?.(candidate),
            'aria-pressed': mode === candidate ? 'true' : 'false',
            'data-wf-prompt-mode-tab': candidate,
          }, t(candidate === 'short' ? 'summary.promptShort' : 'summary.promptFull'))))),
      h('div', { className: 'dsh-wft-preview-head' },
        h('span', { className: 'dsh-wft-preview-title' }, t(mode === 'short' ? 'summary.shortPreview' : 'summary.preview')),
        h('span', { className: 'dsh-wft-preview-meta' }, t(mode === 'short' ? 'summary.promptShortMeta' : 'summary.previewMeta'))),
      h('pre', {
        className: 'dsh-wft-prompt dsh-wft-prompt-fill', tabIndex: 0, 'data-wf-prompt': '',
        'aria-label': t(mode === 'short' ? 'summary.shortPreview' : 'summary.preview'), 'aria-readonly': true,
      }, prompt),
      h('span', { className: 'dsh-wft-sr-only', role: 'status', 'aria-live': 'polite' }, copied ? t('action.copied') : ''))
    }

    function Stepper({
      t, state, onRollback, canRollback, expandedStages = {}, onToggleStage,
      revision, savingChecklist = false, checklistBusy = false, editingChecklists = {},
      readOnly = false, onChecklistToggle, onChecklistSave, onChecklistEditingChange,
      selectedStageId = null, onSelectStage, onAdvance, canAdvance, advancingStageId = null,
    }) {
      return h('section', { className: 'dsh-wft-section', 'aria-label': t('steps.title') },
        h('h3', { className: 'dsh-wft-section-title' }, t('steps.title')),
        h('ol', { className: 'dsh-wft-steps' }, state.stages.map(stage => h(StageRow, {
          key: stage.id, t, stage, expanded: expandedStages[stage.id] === true,
          onToggleStage, savingChecklist, checklistBusy, readOnly,
          editingChecklist: editingChecklists[stage.id] === true,
          onChecklistToggle, onChecklistSave, onChecklistEditingChange, onRollback, canRollback,
          selected: selectedStageId === stage.id, onSelectStage, onAdvance, canAdvance,
          advancing: advancingStageId === stage.id,
        }))))
    }

    function BlockStepper({
      t, state, onRollback, canRollback, expandedStages = {}, onToggleStage,
      revision, savingChecklist = false, checklistBusy = false, editingChecklists = {},
      readOnly = false, onChecklistToggle, onChecklistSave, onChecklistEditingChange,
      selectedStageId = null, onSelectStage, onAdvance, canAdvance, advancingStageId = null,
    }) {
      const stageById = new Map(state.stages.map(stage => [stage.id, stage]))
      const renderStageRow = (stage) => h(StageRow, {
        key: stage.id, t, stage, expanded: expandedStages[stage.id] === true,
        onToggleStage, savingChecklist, checklistBusy, readOnly,
        editingChecklist: editingChecklists[stage.id] === true,
        onChecklistToggle, onChecklistSave, onChecklistEditingChange, onRollback, canRollback,
        selected: selectedStageId === stage.id, onSelectStage, onAdvance, canAdvance,
        advancing: advancingStageId === stage.id,
      })
      return h('section', { className: 'dsh-wft-section', 'aria-label': t('steps.title') },
        h('h3', { className: 'dsh-wft-section-title' }, t('steps.title')),
        h('ol', { className: 'dsh-wft-steps' }, state.blocks.map(block => {
          if (block.type === 'stage') return renderStageRow(stageById.get(block.stageId))
          return h('li', {
            key: `group:${block.id}`,
            className: `dsh-wft-step dsh-wft-parallel is-${block.status}`,
            'data-wf-block': block.id, 'data-wf-group': block.id, 'data-wf-group-status': block.status,
          },
          h('span', { className: `dsh-wft-marker is-${block.status}`, 'aria-hidden': true },
            block.status === 'done' ? h(CheckIcon, { size: 14 }) : String(block.index + 1)),
          h('div', { className: 'dsh-wft-step-body' },
            h('div', { className: 'dsh-wft-parallel-head' },
              h('span', { className: 'dsh-wft-parallel-title' }, block.title),
              h(Badge, { t, status: block.status })),
            h('div', { className: 'dsh-wft-parallel-meta' },
              `${t('steps.parallelGroup')} · ${block.counts.done} / ${block.counts.total}`),
            h('p', { className: 'dsh-wft-parallel-hint' }, t('steps.parallelHint')),
            h('div', { className: 'dsh-wft-branches' }, block.branches.map(branch => h('div', {
              key: branch.id,
              className: `dsh-wft-branch is-${branch.status}`,
              'data-wf-branch': branch.id, 'data-wf-branch-status': branch.status,
            },
            h('div', { className: 'dsh-wft-branch-head' },
              h('span', { className: 'dsh-wft-branch-title' }, branch.title),
              h('span', { className: 'dsh-wft-branch-meta' }, `${branch.counts.done} / ${branch.counts.total}`),
              h(Badge, { t, status: branch.status })),
            h('ol', { className: 'dsh-wft-steps dsh-wft-branch-stages' },
              branch.stageIds.map(id => renderStageRow(stageById.get(id)))))))))
        })))
    }

    function BranchSwitcher({ t, activeStages, selectedId, onSelect }) {
      if (activeStages.length < 2) return null
      return h('div', {
        className: 'dsh-wft-branch-tabs', role: 'group',
        'aria-label': t('summary.switchBranch'), 'data-wf-branch-tabs': '',
      },
      h('span', { className: 'dsh-wft-branch-tabs-label' },
        `${t('summary.switchBranch')} · ${activeStages.length}`),
      ...activeStages.map(stage => h('button', {
        key: stage.id, type: 'button',
        className: `dsh-wft-branch-tab${stage.id === selectedId ? ' is-selected' : ''}`,
        onClick: () => onSelect(stage.id),
        'aria-pressed': stage.id === selectedId ? 'true' : 'false',
        'data-wf-branch-tab': stage.id,
      },
      h('span', { className: 'dsh-wft-branch-tab-title' }, stage.branchTitle ?? stage.title),
      h('span', { className: 'dsh-wft-branch-tab-stage' }, `${stage.title} · ${stage.id}`))))
    }

    function Notes({ t, notes }) {
      return h('section', { className: 'dsh-wft-notes', 'aria-label': t('notes.title') },
        h('h3', { className: 'dsh-wft-section-title' }, t('notes.title')),
        notes.length > 0
          ? h('ul', null, notes.map((note, index) => h('li', { key: `${index}:${note}` }, note)))
          : h('p', { className: 'dsh-wft-muted' }, t('notes.empty')))
    }

    function WorkflowPanel(props) {
      const t = typeof props.t === 'function' ? props.t : key => zh[key] ?? key
      const { sessionId, connection } = props
      const [snapshot, setSnapshot] = useState(null)
      const [loading, setLoading] = useState(true)
      const [refreshing, setRefreshing] = useState(false)
      const [fatalError, setFatalError] = useState(null)
      const [message, setMessage] = useState(null)
      const [copied, setCopied] = useState(false)
      const [advancing, setAdvancing] = useState(false)
      const [advancingStageId, setAdvancingStageId] = useState(null)
      const [rollingBack, setRollingBack] = useState(false)
      const [savingChecklist, setSavingChecklist] = useState(false)
      const [selectedStageId, setSelectedStageId] = useState(null)
      const [expandedStages, setExpandedStages] = useState({})
      const [editingChecklists, setEditingChecklists] = useState({})
      const [promptMode, setPromptMode] = useState('full')
      const [updateAvailable, setUpdateAvailable] = useState(false)
      const [view, setView] = useState('flow')
      const [sourceInfo, setSourceInfo] = useState(null)
      const [sourceLoading, setSourceLoading] = useState(false)
      const [sourceSaving, setSourceSaving] = useState(false)
      const [sourceError, setSourceError] = useState(null)
      const [sourceDraft, setSourceDraft] = useState('')
      const [sourceDirty, setSourceDirty] = useState(false)
      const [sourceConflict, setSourceConflict] = useState(false)
      const [sourceSnapshot, setSourceSnapshot] = useState(null)
      const [flowHistory, setFlowHistory] = useState([])
      const [historyLimit, setHistoryLimit] = useState(10)
      const [selectedHistoryId, setSelectedHistoryId] = useState(null)
      const [historyBusy, setHistoryBusy] = useState(false)
      const [overviewOpen, setOverviewOpen] = useState(false)
      const requestId = useRef(0)
      const rootRef = useRef(null)
      const viewScrollRef = useRef({ flow: 0, prompt: 0, source: 0 })
      const sourceRequestId = useRef(0)
      const sourceDirtyRef = useRef(false)
      const sourceInfoRef = useRef(null)
      const sourceStyleRef = useRef({ bom: false, lineEnding: '\n' })
      const pollInFlight = useRef(false)
      const snapshotRef = useRef(null)
      const busyRef = useRef(true)
      const sessionRef = useRef(sessionId)
      const sourceOpen = view === 'source'

      const callRpc = useCallback(async (method, args, signal) => {
        const result = await connection.rpc.call('/api', `${RPC_PREFIX}${method}`, { args }, signal)
        if (result !== undefined && result !== null && result.ok === true) return result.value
        const error = new Error(result?.error?.message ?? 'Workflow RPC failed')
        error.code = result?.error?.code
        throw error
      }, [connection])

      const checkForFileUpdate = useCallback(async () => {
        if (pollInFlight.current || busyRef.current) return
        const current = snapshotRef.current
        if (current === null || current === undefined) return
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        pollInFlight.current = true
        try {
          const next = await callRpc('getState', { sessionId })
          if (sessionRef.current !== sessionId) return
          if (busyRef.current) return
          const latest = snapshotRef.current
          setUpdateAvailable(workflowSnapshotChanged(latest, next))
        } catch {
          // Polling is best-effort; manual reload surfaces diagnostics.
        } finally {
          pollInFlight.current = false
        }
      }, [callRpc, sessionId])

      const load = useCallback(async ({ quiet = false, signal } = {}) => {
        const id = ++requestId.current
        setMessage(null)
        setCopied(false)
        if (quiet) setRefreshing(true)
        else setLoading(true)
        try {
          const result = await callRpc('getFlowState', { sessionId }, signal)
          if (id !== requestId.current) return
          setSnapshot(result.snapshot)
          const nextHistory = Array.isArray(result.history) ? result.history : []
          setFlowHistory(nextHistory)
          setHistoryLimit(Number.isInteger(result.historyLimit) ? result.historyLimit : 10)
          setSelectedHistoryId(previous => (
            nextHistory.some(entry => entry.id === previous) ? previous : (nextHistory[0]?.id ?? null)
          ))
          if (!sourceDirtyRef.current) setSourceSnapshot(null)
          setFatalError(null)
          setUpdateAvailable(false)
        } catch (error) {
          if (signal?.aborted === true || id !== requestId.current) return
          setFatalError(error)
          setMessage({ kind: 'error', text: `${t('notice.refreshFailed')}${error instanceof Error ? error.message : String(error)}` })
        } finally {
          if (id === requestId.current) {
            setLoading(false)
            setRefreshing(false)
          }
        }
      }, [callRpc, sessionId, t])

      const loadSource = useCallback(async ({ discardDraft = false } = {}) => {
        if (sourceDirtyRef.current && !discardDraft) return
        const id = ++sourceRequestId.current
        setSourceLoading(true)
        setSourceError(null)
        try {
          const result = await callRpc('getSource', { sessionId })
          if (id !== sourceRequestId.current) return
          if (result?.ok !== true) {
            setSourceError({
              code: result?.code ?? 'SOURCE_READ_FAILED',
              message: result?.message ?? 'Unknown source read error',
            })
            return
          }
          // The user may start typing while this read is in flight. Do not
          // rebase the draft on a newer revision after that point.
          if (!discardDraft && sourceDirtyRef.current) return
          const nextSource = typeof result.source === 'string' ? result.source : ''
          const nextInfo = {
            exists: result.exists === true,
            source: nextSource,
            revision: typeof result.revision === 'string' ? result.revision : null,
            workflowFile: typeof result.workflowFile === 'string'
              ? result.workflowFile
              : (snapshotRef.current?.workflowFile ?? 'WORKFLOW.md'),
          }
          sourceInfoRef.current = nextInfo
          setSourceInfo(nextInfo)
          if (result.snapshot !== undefined) setSourceSnapshot(result.snapshot)
          if (discardDraft || !sourceDirtyRef.current) {
            sourceStyleRef.current = sourceTextStyle(nextSource)
            setSourceDraft(nextSource)
            sourceDirtyRef.current = false
            setSourceDirty(false)
            setSourceConflict(false)
          }
        } catch (error) {
          if (id !== sourceRequestId.current) return
          setSourceError({
            code: error?.code,
            message: error instanceof Error ? error.message : String(error),
          })
        } finally {
          if (id === sourceRequestId.current) setSourceLoading(false)
        }
      }, [callRpc, sessionId])

      useEffect(() => {
        setSnapshot(null)
        setFatalError(null)
        setMessage(null)
        setCopied(false)
        setAdvancing(false)
        setAdvancingStageId(null)
        setRollingBack(false)
        setSavingChecklist(false)
        setSelectedStageId(null)
        setExpandedStages({})
        setEditingChecklists({})
        setPromptMode('full')
        setUpdateAvailable(false)
        setView('flow')
        setSourceInfo(null)
        setSourceLoading(false)
        setSourceSaving(false)
        setSourceError(null)
        setSourceDraft('')
        setSourceDirty(false)
        setSourceConflict(false)
        setSourceSnapshot(null)
        setFlowHistory([])
        setHistoryLimit(10)
        setSelectedHistoryId(null)
        setHistoryBusy(false)
        setOverviewOpen(false)
        viewScrollRef.current = { flow: 0, prompt: 0, source: 0 }
        if (rootRef.current !== null && rootRef.current !== undefined) rootRef.current.scrollTop = 0
        sourceDirtyRef.current = false
        sourceInfoRef.current = null
        sourceRequestId.current += 1
        const controller = new AbortController()
        void load({ signal: controller.signal })
        return () => controller.abort()
      }, [load])

      useEffect(() => {
        sessionRef.current = sessionId
      }, [sessionId])

      useEffect(() => {
        snapshotRef.current = snapshot
      }, [snapshot])

      useEffect(() => {
        busyRef.current = loading || refreshing || advancing || rollingBack || savingChecklist
          || sourceSaving || historyBusy
      }, [loading, refreshing, advancing, rollingBack, savingChecklist, sourceSaving, historyBusy])

      const hasSnapshot = snapshot !== null
      useEffect(() => {
        if (!hasSnapshot) return undefined
        const check = () => { void checkForFileUpdate() }
        const onVisibility = () => {
          if (document.visibilityState === 'visible') check()
        }
        const timer = setInterval(() => {
          if (document.visibilityState !== 'hidden') check()
        }, WORKFLOW_UPDATE_POLL_MS)
        window.addEventListener('focus', check)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          clearInterval(timer)
          window.removeEventListener('focus', check)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [checkForFileUpdate, hasSnapshot])

      // Load the raw source only while the viewer is open. Polling still uses
      // getState; source text never bloats the five-second snapshot response.
      useEffect(() => {
        if (!sourceOpen) return
        void loadSource()
      }, [loadSource, snapshot?.readAt, snapshot?.revision, snapshot?.status, sourceOpen])

      // Switching back to Flow follows the same external-change path as the
      // poller: show the update prompt, do not replace Flow content silently.
      useEffect(() => {
        if (sourceOpen || !hasSnapshot) return
        void checkForFileUpdate()
      }, [checkForFileUpdate, hasSnapshot, sourceOpen])

      useEffect(() => {
        const root = rootRef.current
        if (root === null || root === undefined) return undefined
        const target = viewScrollRef.current[view] ?? 0
        const restore = () => {
          if (rootRef.current === root) root.scrollTop = target
        }
        restore()
        if (typeof requestAnimationFrame !== 'function') return undefined
        const frame = requestAnimationFrame(restore)
        return () => {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
        }
      }, [view])

      useEffect(() => {
        if (!overviewOpen || typeof document === 'undefined') return undefined
        const onPointerDown = (event) => {
          const target = event?.target
          if (target !== null && target !== undefined && typeof target.closest === 'function'
            && (target.closest('[data-wf-overview-toggle]') !== null
              || target.closest('[data-wf-overview-popover]') !== null)) return
          setOverviewOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOverviewOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [overviewOpen])

      useEffect(() => {
        if (overviewOpen && (snapshot?.state === null || snapshot?.state === undefined)) {
          setOverviewOpen(false)
        }
      }, [overviewOpen, snapshot?.state])

      useEffect(() => {
        setEditingChecklists(previous => pruneEditingChecklists(previous, snapshot))
      }, [snapshot])

      useEffect(() => {
        if (!copied) return undefined
        const timer = setTimeout(() => setCopied(false), 2400)
        return () => clearTimeout(timer)
      }, [copied])

      const onRefresh = useCallback(() => {
        if (refreshing || advancing || rollingBack || savingChecklist || sourceSaving || historyBusy) return
        void load({ quiet: snapshot !== null })
      }, [advancing, historyBusy, load, refreshing, rollingBack, savingChecklist, snapshot, sourceSaving])

      const onPanelPointerDown = useCallback((event) => {
        if (isInteractiveEventTarget(event?.target)) return
        void checkForFileUpdate()
      }, [checkForFileUpdate])

      const onSelectView = useCallback((nextView) => {
        if (nextView !== 'flow' && nextView !== 'prompt' && nextView !== 'source') return
        if (nextView === view) return
        const root = rootRef.current
        if (root !== null && root !== undefined && typeof root.scrollTop === 'number') {
          viewScrollRef.current[view] = root.scrollTop
        }
        if (view === 'source') {
          sourceRequestId.current += 1
          setSourceLoading(false)
        }
        setOverviewOpen(false)
        setView(nextView)
        setMessage(null)
      }, [view])

      const onSourceChange = useCallback((value) => {
        const next = applySourceTextStyle(value, sourceStyleRef.current)
        setSourceDraft(next)
        const dirty = next !== (sourceInfoRef.current?.source ?? '')
        sourceDirtyRef.current = dirty
        setSourceDirty(dirty)
      }, [])

      const onSourceReload = useCallback(() => {
        if (sourceSaving || sourceLoading) return
        void loadSource({ discardDraft: true })
      }, [loadSource, sourceLoading, sourceSaving])

      const onSourceSave = useCallback(async () => {
        if (sourceInfo === null || sourceSaving || sourceConflict || sourceDirtyRef.current !== true) return false
        const id = ++sourceRequestId.current
        setSourceSaving(true)
        setSourceLoading(false)
        setMessage(null)
        setCopied(false)
        try {
          const result = await callRpc('saveSource', {
            sessionId, source: sourceDraft, revision: sourceInfo.revision ?? null,
          })
          if (id !== sourceRequestId.current) return false
          if (result?.ok === true) {
            const savedSource = typeof result.source === 'string' ? result.source : sourceDraft
            const savedRevision = typeof result.revision === 'string'
              ? result.revision
              : (typeof result.snapshot?.revision === 'string' ? result.snapshot.revision : null)
            const nextInfo = {
              exists: true,
              source: savedSource,
              revision: savedRevision,
              workflowFile: typeof result.workflowFile === 'string'
                ? result.workflowFile
                : sourceInfo.workflowFile,
            }
            sourceInfoRef.current = nextInfo
            setSourceInfo(nextInfo)
            sourceStyleRef.current = sourceTextStyle(savedSource)
            setSourceDraft(savedSource)
            sourceDirtyRef.current = false
            setSourceDirty(false)
            setSourceConflict(false)
            if (result.snapshot !== undefined) {
              setSourceSnapshot(result.snapshot)
              setUpdateAvailable(workflowSnapshotChanged(snapshotRef.current, result.snapshot))
            }
            if (result.snapshot?.status === 'ready') {
              setMessage({ kind: 'success', text: t('source.saved') })
              return true
            }
            setMessage({ kind: 'warn', text: t('source.savedNeedsFix') })
            return false
          }
          if (result?.code === 'STALE_REVISION') {
            setSourceConflict(true)
            setMessage({ kind: 'error', text: t('source.conflict') })
            return false
          }
          setMessage({ kind: 'error', text: `${t('source.failed')}${result?.message ?? ''}` })
          return false
        } catch (error) {
          if (id !== sourceRequestId.current) return false
          setMessage({ kind: 'error', text: `${t('source.failed')}${error instanceof Error ? error.message : String(error)}` })
          return false
        } finally {
          if (id === sourceRequestId.current) setSourceSaving(false)
        }
      }, [
        callRpc, sessionId, sourceConflict, sourceDraft, sourceInfo,
        sourceSaving, t,
      ])

      const uiState = snapshot?.state ?? null
      const activeStages = resolveActiveStages(uiState)
      const selectedActiveId = activeStages.some(stage => stage.id === selectedStageId)
        ? selectedStageId
        : (activeStages[0]?.id ?? null)
      const selectedActive = activeStages.find(stage => stage.id === selectedActiveId)
      const selectedFullPrompt = selectedActive === undefined
        ? ''
        : promptForStage(snapshot, uiState, selectedActive.id)
      const selectedShortPrompt = selectedActive === undefined
        ? ''
        : shortPromptForStage(snapshot, uiState, selectedActive.id)
      const selectedPrompt = promptMode === 'short' ? selectedShortPrompt : selectedFullPrompt
      const busy = advancing || rollingBack || savingChecklist || sourceSaving || historyBusy
      const checklistBusy = advancing || rollingBack || savingChecklist || refreshing || sourceSaving || historyBusy
      const canAdvance = snapshot?.status === 'ready' && !busy && !refreshing
      const sourceViewSnapshot = sourceSnapshot ?? snapshot
      const selectedHistory = flowHistory.find(entry => entry.id === selectedHistoryId) ?? flowHistory[0]

      const onSelectBranch = useCallback((stageId) => {
        setSelectedStageId(stageId)
        setCopied(false)
        setMessage(null)
      }, [])

      const onLocateStage = useCallback((stageId) => {
        setSelectedStageId(stageId)
        setCopied(false)
        setMessage(null)
        setOverviewOpen(false)
        const root = rootRef.current
        if (root === null || root === undefined || typeof root.querySelector !== 'function') return
        const scroll = () => {
          const row = root.querySelector(`[data-wf-stage="${stageId}"]`)
          if (row !== null && typeof row.scrollIntoView === 'function') {
            row.scrollIntoView({ block: 'center', behavior: 'smooth' })
          }
        }
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(scroll)
        else scroll()
      }, [])

      const onToggleOverview = useCallback(() => {
        if (snapshot?.state === null || snapshot?.state === undefined) return
        setOverviewOpen(previous => !previous)
      }, [snapshot?.state])

      const onPromptModeChange = useCallback((mode) => {
        if (mode !== 'full' && mode !== 'short') return
        setPromptMode(mode)
        setCopied(false)
        setMessage(null)
      }, [])

      const onToggleStage = useCallback((stageId) => {
        if (editingChecklists[stageId] === true) return
        setExpandedStages(previous => ({ ...previous, [stageId]: previous[stageId] !== true }))
      }, [editingChecklists])

      const onChecklistEditingChange = useCallback((stageId, editing) => {
        setEditingChecklists(previous => {
          if (editing === true) {
            return previous[stageId] === true ? previous : { ...previous, [stageId]: true }
          }
          if (previous[stageId] !== true) return previous
          const next = { ...previous }
          delete next[stageId]
          return next
        })
      }, [])

      const onCopy = useCallback(async () => {
        if (typeof selectedPrompt !== 'string' || selectedPrompt === '') return
        const ok = await copyText(selectedPrompt)
        if (ok) {
          setCopied(true)
          setMessage(null)
        } else {
          setCopied(false)
          setMessage({ kind: 'error', text: t('action.copyFailed') })
        }
      }, [selectedPrompt, t])

      const onCopyTemplate = useCallback(async () => {
        const ok = await copyText(STARTER_TEMPLATE)
        setCopied(false)
        setMessage(ok
          ? { kind: 'success', text: t('state.templateCopied') }
          : { kind: 'error', text: t('state.templateCopyFailed') })
      }, [t])

      const onCopyParallelTemplate = useCallback(async () => {
        const ok = await copyText(PARALLEL_TEMPLATE)
        setCopied(false)
        setMessage(ok
          ? { kind: 'success', text: t('state.parallelTemplateCopied') }
          : { kind: 'error', text: t('state.templateCopyFailed') })
      }, [t])

      const applyChecklist = useCallback(async (stageId, items) => {
        if (snapshot === null || snapshot.status !== 'ready' || typeof stageId !== 'string' || stageId === ''
          || advancing || rollingBack || savingChecklist || refreshing || sourceSaving || historyBusy) return false
        const id = ++requestId.current
        setSavingChecklist(true)
        setRefreshing(false)
        setCopied(false)
        setMessage(null)
        try {
          const result = await callRpc('setStageChecklist', {
            sessionId, stageId, items, revision: snapshot.revision,
          })
          if (id !== requestId.current) return false
          if (result.snapshot !== undefined) {
            setSnapshot(result.snapshot)
            setFatalError(null)
            setUpdateAvailable(false)
          }
          if (result.ok === true) {
            const updatedStage = result.snapshot?.state?.stages?.find(stage => stage.id === stageId)
            const counts = checklistCounts(checklistOf(updatedStage))
            setMessage({ kind: 'success', text: `${t('checklist.saved')}${counts.done} / ${counts.total}` })
            return true
          }
          setMessage({ kind: 'error', text: `${t('checklist.failed')}${result.message ?? ''}` })
          return false
        } catch (error) {
          if (id !== requestId.current) return false
          setMessage({ kind: 'error', text: `${t('checklist.failed')}${error instanceof Error ? error.message : String(error)}` })
          return false
        } finally {
          if (id === requestId.current) setSavingChecklist(false)
        }
      }, [advancing, callRpc, historyBusy, refreshing, rollingBack, savingChecklist, sessionId, snapshot, sourceSaving, t])

      const onChecklistToggle = useCallback((stageId, index, checked) => {
        const stage = snapshot?.state?.stages?.find(candidate => candidate.id === stageId)
        if (stage === undefined || typeof index !== 'number') return Promise.resolve(false)
        const items = toggleChecklistItem(checklistOf(stage), index, checked)
        return applyChecklist(stageId, items)
      }, [applyChecklist, snapshot])

      const onChecklistSave = useCallback((stageId, items) => {
        return applyChecklist(stageId, normalizeChecklistDraft(items))
      }, [applyChecklist])

      const onAdvance = useCallback(async (stageId) => {
        const target = activeStages.find(stage => stage.id === stageId)
        if (snapshot === null || snapshot.status !== 'ready' || target === undefined
          || advancing || rollingBack || savingChecklist || refreshing || sourceSaving || historyBusy) return
        const id = ++requestId.current
        setAdvancing(true)
        setAdvancingStageId(target.id)
        setRefreshing(false)
        setCopied(false)
        setMessage(null)
        try {
          const result = await callRpc('advanceStage', { sessionId, stageId: target.id, revision: snapshot.revision })
          if (id !== requestId.current) return
          if (result.snapshot !== undefined) {
            setSnapshot(result.snapshot)
            setFatalError(null)
            setUpdateAvailable(false)
          }
          if (result.ok === true) {
            const nextSelected = result.transition?.activated?.[0]?.id
            setSelectedStageId(typeof nextSelected === 'string' ? nextSelected : null)
            setMessage({ kind: 'success', text: transitionNotice(result.snapshot, result.transition, t) })
          } else {
            setMessage({ kind: 'error', text: `${t('notice.advanceFailed')}${result.message ?? ''}` })
          }
        } catch (error) {
          if (id !== requestId.current) return
          setMessage({ kind: 'error', text: `${t('notice.advanceFailed')}${error instanceof Error ? error.message : String(error)}` })
        } finally {
          if (id === requestId.current) {
            setAdvancing(false)
            setAdvancingStageId(null)
          }
        }
      }, [activeStages, advancing, callRpc, historyBusy, refreshing, rollingBack, savingChecklist, sessionId, snapshot, sourceSaving, t])

      const onRollback = useCallback(async (stageId) => {
        if (snapshot === null || snapshot.status !== 'ready' || typeof stageId !== 'string' || stageId === ''
          || advancing || rollingBack || savingChecklist || refreshing || sourceSaving || historyBusy) return
        const id = ++requestId.current
        setRollingBack(true)
        setRefreshing(false)
        setCopied(false)
        setMessage(null)
        try {
          const result = await callRpc('rollbackStage', { sessionId, stageId, revision: snapshot.revision })
          if (id !== requestId.current) return
          if (result.snapshot !== undefined) {
            setSnapshot(result.snapshot)
            setFatalError(null)
            setUpdateAvailable(false)
          }
          if (result.ok === true) {
            const nextSelected = result.rollback?.current?.id
            setSelectedStageId(typeof nextSelected === 'string' ? nextSelected : null)
            setMessage({ kind: 'success', text: rollbackNotice(result.rollback, t) })
          } else {
            setMessage({ kind: 'error', text: `${t('notice.rollbackFailed')}${result.message ?? ''}` })
          }
        } catch (error) {
          if (id !== requestId.current) return
          setMessage({ kind: 'error', text: `${t('notice.rollbackFailed')}${error instanceof Error ? error.message : String(error)}` })
        } finally {
          if (id === requestId.current) setRollingBack(false)
        }
      }, [advancing, callRpc, historyBusy, refreshing, rollingBack, savingChecklist, sessionId, snapshot, sourceSaving, t])

      const onHistorySelect = useCallback((versionId) => {
        setSelectedHistoryId(versionId)
      }, [])

      const onHistoryRollback = useCallback(async (entry) => {
        if (snapshot === null || entry === undefined || entry === null || historyBusy
          || advancing || rollingBack || savingChecklist || refreshing || sourceSaving) return
        const id = ++requestId.current
        setHistoryBusy(true)
        setRefreshing(false)
        setCopied(false)
        setMessage(null)
        try {
          const result = await callRpc('rollbackHistory', {
            sessionId, versionId: entry.id, revision: snapshot.revision ?? null,
          })
          if (id !== requestId.current) return
          if (result?.history !== undefined) {
            const nextHistory = Array.isArray(result.history) ? result.history : []
            setFlowHistory(nextHistory)
            setSelectedHistoryId(nextHistory[0]?.id ?? null)
          }
          if (result?.ok === true) {
            if (result.snapshot !== undefined) {
              setSnapshot(result.snapshot)
              setFatalError(null)
            }
            setUpdateAvailable(false)
            if (!sourceDirtyRef.current) setSourceSnapshot(null)
            setSelectedStageId(null)
            const revision = typeof entry.revision === 'string' ? entry.revision.slice(0, 8) : ''
            setMessage({ kind: 'success', text: `${t('history.rolledBack')}${revision}` })
            return
          }
          if (result?.snapshot !== undefined) {
            setUpdateAvailable(workflowSnapshotChanged(snapshotRef.current, result.snapshot))
          }
          if (result?.code === 'STALE_REVISION') {
            setMessage({ kind: 'error', text: t('history.stale') })
          } else {
            setMessage({ kind: 'error', text: `${t('history.failed')}${result?.message ?? ''}` })
          }
        } catch (error) {
          if (id !== requestId.current) return
          setMessage({ kind: 'error', text: `${t('history.failed')}${error instanceof Error ? error.message : String(error)}` })
        } finally {
          if (id === requestId.current) setHistoryBusy(false)
        }
      }, [advancing, callRpc, historyBusy, refreshing, rollingBack, savingChecklist, sessionId, snapshot, sourceSaving, t])

      const status = snapshot?.status ?? (fatalError !== null ? 'transport-error' : loading ? 'loading' : 'unknown')
      // Every transient block below keeps a stable key. Without keys, showing
      // or hiding the top notice shifts the child indexes, remounts the step
      // list and prompt below it, and can reset this panel's scroll position.
      const content = []

      if (snapshot === null && loading) {
        content.push(h('div', { key: 'loading', className: 'dsh-wft-loading', role: 'status', 'data-wf-loading': '' },
          h('span', { className: 'dsh-wft-spinner', 'aria-hidden': true }), t('state.loading')))
      } else if (snapshot === null && fatalError !== null) {
        content.push(h('div', { key: 'transport-error', className: 'dsh-wft-empty', role: 'alert', 'data-wf-transport-error': '' },
          h('div', { className: 'dsh-wft-empty-art' }, h(AlertIcon, { size: 26 })),
          h('h3', null, t('state.transportTitle')),
          h('p', null, t('state.transportHint')),
          h('pre', { className: 'dsh-wft-diagnostic' }, fatalError instanceof Error ? fatalError.message : String(fatalError)),
          h('div', { className: 'dsh-wft-actions', style: { maxWidth: '190px', marginLeft: 'auto', marginRight: 'auto' } },
            h('button', { type: 'button', className: 'dsh-wft-btn', onClick: onRefresh, disabled: refreshing }, t('action.retry')))))
      } else if (snapshot !== null) {
        if (message !== null) content.push(h(Notice, { key: 'notice-message', kind: message.kind }, message.text))
        if (view === 'flow' && flowHistory.length > 0) {
          content.push(h(HistoryControl, {
            key: 'history', t, history: flowHistory, selectedId: selectedHistory?.id ?? null,
            onSelect: onHistorySelect, onRollback: onHistoryRollback,
            busy: busy || refreshing, rollingBack: historyBusy, historyLimit,
          }))
        }
        if (sourceOpen) {
          const diagnostic = sourceViewSnapshot
          if (diagnostic?.status === 'fallback') {
            content.push(h(Notice, { key: 'source-parse-fallback', kind: 'warn' },
              t('state.readOnlyBody'),
              h('span', { className: 'dsh-wft-alert-detail' }, diagnostic.error?.message ?? '')))
          } else if (diagnostic && diagnostic.status !== 'missing'
            && (diagnostic.status === 'error' || diagnostic.state === null)) {
            content.push(h(Notice, { key: 'source-parse-error', kind: 'error' },
              t('state.errorTitle'),
              h('span', { className: 'dsh-wft-alert-detail' },
                `${diagnostic.error?.message ?? 'Unknown workflow error'}${diagnostic.error?.code ? ` · ${diagnostic.error.code}` : ''}`)))
          }
          content.push(h(SourcePanel, {
            key: 'source-panel', t, sourceInfo, loading: sourceLoading, saving: sourceSaving,
            draft: sourceDraft, dirty: sourceDirty, conflict: sourceConflict, error: sourceError,
            onChange: onSourceChange, onSave: onSourceSave, onReload: onSourceReload,
          }))
        } else if (view === 'prompt' && snapshot.state !== null) {
          if (snapshot.status === 'fallback') {
            content.push(h(Notice, { key: 'notice-fallback', kind: 'warn' },
              t('state.readOnlyBody'),
              h('span', { className: 'dsh-wft-alert-detail' }, snapshot.error?.message ?? '')))
          }
          content.push(h(PromptPanel, {
            key: 'prompt-panel', t, snapshot, activeStages, selectedId: selectedActiveId,
            prompt: selectedPrompt, promptMode, copied,
            onSelectBranch, onPromptModeChange, onCopy,
          }))
        } else if (snapshot.status === 'missing') {
          content.push(h('div', { key: 'missing', className: 'dsh-wft-empty', role: 'status', 'data-wf-missing': '' },
            h('div', { className: 'dsh-wft-empty-art' }, h(WorkflowIcon, { size: 27 })),
            h('h3', null, t('state.missingTitle')),
            h('p', null, t('state.missingBodyPrefix'), h('code', null, snapshot.workflowFile), t('state.missingBodySuffix')),
            h('p', null, t('state.missingHint')),
            h('div', { className: 'dsh-wft-actions', style: { maxWidth: '230px', marginLeft: 'auto', marginRight: 'auto', marginTop: '14px' } },
              h('button', {
                type: 'button', className: 'dsh-wft-btn dsh-wft-btn-primary',
                onClick: onCopyTemplate, 'data-wf-copy-template': '',
              }, h(CopyIcon), t('state.copyTemplate')),
              h('button', {
                type: 'button', className: 'dsh-wft-btn',
                onClick: onCopyParallelTemplate, 'data-wf-copy-parallel-template': '',
              }, h(CopyIcon), t('state.copyParallelTemplate')))))
        } else if (snapshot.status === 'error' || snapshot.state === null) {
          content.push(h('div', { key: 'error', className: 'dsh-wft-empty', role: 'alert', 'data-wf-error': '' },
            h('div', { className: 'dsh-wft-empty-art' }, h(AlertIcon, { size: 27 })),
            h('h3', null, t('state.errorTitle')),
            h('p', null, t('state.errorHint')),
            h('pre', { className: 'dsh-wft-diagnostic' }, snapshot.error?.message ?? 'Unknown workflow error'),
            snapshot.error?.code ? h('code', null, snapshot.error.code) : null,
            h('div', { className: 'dsh-wft-actions', style: { maxWidth: '190px', marginLeft: 'auto', marginRight: 'auto' } },
              h('button', { type: 'button', className: 'dsh-wft-btn', onClick: onRefresh, disabled: refreshing }, t('action.retry')))))
        } else {
          if (snapshot.status === 'fallback') {
            content.push(h(Notice, { key: 'notice-fallback', kind: 'warn' },
              t('state.readOnlyBody'),
              h('span', { className: 'dsh-wft-alert-detail' }, snapshot.error?.message ?? '')))
          }
          const { state } = snapshot
          const percent = state.counts.total === 0 ? 0 : Math.round((state.counts.done / state.counts.total) * 100)
          content.push(h('div', { key: 'meter', className: 'dsh-wft-meter' },
            h('div', { className: 'dsh-wft-meter-head' },
              h('span', null, t('summary.doneLabel')),
              h('strong', null, `${state.counts.done} / ${state.counts.total}`)),
            h('div', { className: 'dsh-wft-meter-track', role: 'progressbar', 'aria-label': t('summary.doneLabel'), 'aria-valuemin': 0, 'aria-valuemax': state.counts.total, 'aria-valuenow': state.counts.done },
              h('div', { className: 'dsh-wft-meter-fill', style: { width: `${percent}%` } }))))
          content.push(state.version === 2 && Array.isArray(state.blocks)
            ? h(BlockStepper, {
              key: 'steps', t, state, onRollback, canRollback: canAdvance,
              expandedStages, onToggleStage, revision: snapshot.revision, savingChecklist, checklistBusy,
              editingChecklists, readOnly: snapshot.status !== 'ready',
              onChecklistToggle, onChecklistSave, onChecklistEditingChange,
              selectedStageId: selectedActiveId, onSelectStage: onSelectBranch, onAdvance, canAdvance, advancingStageId,
            })
            : h(Stepper, {
              key: 'steps', t, state, onRollback, canRollback: canAdvance,
              expandedStages, onToggleStage, revision: snapshot.revision, savingChecklist, checklistBusy,
              editingChecklists, readOnly: snapshot.status !== 'ready',
              onChecklistToggle, onChecklistSave, onChecklistEditingChange,
              selectedStageId: selectedActiveId, onSelectStage: onSelectBranch, onAdvance, canAdvance, advancingStageId,
            }))
          content.push(h(Notes, { key: 'notes', t, notes: state.notes }))
          content.push(h('div', { key: 'footer', className: 'dsh-wft-footer' }, h(ShieldIcon), h('span', null, t('footer'))))
        }
      }

      const overviewContent = snapshot?.state !== null && snapshot?.state !== undefined
        ? h(OverviewMap, {
          t, state: snapshot.state, selectedId: selectedActiveId, onSelectStage: onLocateStage,
        })
        : null

      return h('div', {
        ref: rootRef, className: 'dsh-wft-root', 'data-wf-root': '', 'data-wf-status': status,
        'data-wf-view': view,
        'aria-busy': loading || refreshing || busy ? 'true' : undefined,
        onPointerDown: onPanelPointerDown,
      },
      h('style', null, styles),
      h(Header, {
        t, snapshot, refreshing: refreshing || loading || busy, onRefresh, updateAvailable,
        view, onSelectView, overviewOpen, onToggleOverview, overviewContent,
      }),
      h(PathRow, { t, snapshot }),
      ...content)
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'connection'],
      _internals: {
        advanceActionKey, transitionNotice, rollbackNotice, isCompleteState, resolveActiveStages,
        promptForStage, shortPromptForStage, checklistOf, checklistCounts, toggleChecklistItem,
        moveChecklistItem, normalizeChecklistDraft, toChecklistDraft, checklistSignature, pruneEditingChecklists,
        sourceTextStyle, applySourceTextStyle, formatHistoryTime, historyStatusLabel, historyOptionLabel,
        workflowSnapshotChanged, isInteractiveEventTarget,
        components: {
          Header, SourcePanel, HistoryControl, OverviewMap, PromptPanel, Stepper, BlockStepper,
          BranchSwitcher,
          ChecklistRows, ChecklistEditor, StageRow,
        },
        STARTER_TEMPLATE, PARALLEL_TEMPLATE, messages: { zh, en },
      },
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        const BoundPanel = props => h(WorkflowPanel, { ...props, connection: ctx.connection })
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'workflow-tracker: dictionaries')
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: KIND,
          priority: 'extension',
          title: () => t('tab.title'),
          guide: [{
            id: 'workflow-tracker',
            order: 12,
            title: () => t('guide.title'),
            description: () => t('guide.description'),
            icon: WorkflowIcon,
          }],
        }), 'workflow-tracker: right-sidebar tab type')
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: TAB_ID,
          locale: NS,
        }, BoundPanel)), 'workflow-tracker: right-sidebar tab body')
      },
    }
  },
})
