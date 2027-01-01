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
    const SEARCH_DEBOUNCE_MS = 120
    const SEARCH_HIGHLIGHT_LIMIT = 400
    const SEARCH_PREVIEW_RADIUS = 36

    const zh = {
      'tab.title': '工作流面板',
      'guide.title': '工作流面板',
      'guide.description': '记录、维护并协助推进 WORKFLOW.md 的整体流程、阶段与并行分支，支持阶段推进与回退、提示词复制与模板、源码编辑、搜索、历史回滚和总览导出。小步骤可作为流程待办，让 Agent 或其他协作者明确当前阶段的实施方案与待办事项；项目发生变更或执行出现问题时，可补充新的修复待办步骤',
      'head.eyebrow': '工作流面板',
      'action.refresh': '重新读取 WORKFLOW.md',
      'action.refreshShort': '重新读取',
      'update.available': '检测到 WORKFLOW.md 已更新',
      'update.action': '重新读取',
      'view.label': '面板视图',
      'view.flow': '流程',
      'view.prompt': '提示词',
      'view.source': '源码',
      'search.button': '搜索',
      'search.open': '搜索当前页签',
      'search.landmark': '搜索当前页签',
      'search.inputLabel': '在当前页签中搜索',
      'search.placeholder.flow': '在流程中搜索',
      'search.placeholder.prompt': '在当前提示词中搜索',
      'search.placeholder.source': '在源码草稿中搜索',
      'search.previous': '上一个匹配',
      'search.next': '下一个匹配',
      'search.clear': '清空搜索',
      'search.close': '关闭搜索并清空当前页签查询',
      'search.noResults': '无匹配',
      'search.searching': '正在搜索…',
      'search.preview': '当前匹配上下文',
      'search.sourceNote': '源码页只搜索当前草稿；这里显示命中片段并滚动定位，不修改草稿或选区。',
      'search.fallbackNote': '当前环境不支持正文内高亮，已改为显示命中片段。',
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
      'overview.expand': '放大查看',
      'overview.expandLabel': '放大查看完整流程图',
      'overview.locate': '选择并定位到该阶段',
      'overview.readAt': '读取于',
      'overview.zoomIn': '放大',
      'overview.zoomOut': '缩小',
      'overview.zoomFit': '适应宽度',
      'overview.zoomReset': '100%',
      'overview.exportFormat': '导出格式',
      'overview.exportSvg': 'SVG',
      'overview.exportPng': 'PNG',
      'overview.export': '导出',
      'overview.exporting': '正在导出…',
      'overview.exportFailed': '导出失败：',
      'overview.summary.groupPrefix': '并行组「',
      'overview.summary.groupMiddle': '」：',
      'overview.summary.groupSuffix': ' 个分支已完成',
      'overview.summary.donePrefix': '已完成 ',
      'overview.summary.doneSuffix': ' 个阶段',
      'overview.summary.current': '当前阶段：',
      'overview.summary.allDone': '全部阶段已完成',
      'overview.summary.noActive': '当前没有进行中的阶段',
      'overview.summary.separator': '；',
      'action.retry': '重试',
      'state.loading': '正在读取 WORKFLOW.md…',
      'state.missingTitle': '尚未找到工作流文件',
      'state.missingBodyPrefix': '请在项目根目录创建 ',
      'state.missingBodySuffix': '。插件会读取 YAML frontmatter 中的阶段，并在正文中查找对应说明。',
      'state.missingHint': '当前项目目录来自本会话的工作目录；不会读取其它项目的文件。',
      'state.copyTemplate': '复制三阶段模板',
      'state.copyParallelTemplate': '复制并行任务示例',
      'state.copyGenerationPrompt': '复制生成 WORKFLOW.md 的提示词',
      'state.templateCopied': '模板已复制。请粘贴到项目根目录的 WORKFLOW.md，保存后重新读取。',
      'state.parallelTemplateCopied': '并行任务示例已复制。请粘贴到项目根目录的 WORKFLOW.md，保存后重新读取。',
      'state.templateCopyFailed': '复制模板失败，请重试；也可以检查浏览器剪贴板权限。',
      'state.generationPromptCopied': '生成提示词已复制。请先确认项目整体方案，再粘贴给 AI 生成 WORKFLOW.md。',
      'state.generationPromptCopyFailed': '复制生成提示词失败，请重试；也可以检查浏览器剪贴板权限。',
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
      'summary.promptShortMeta': '聚焦当前阶段',
      'promptTemplate.source': '模板来源：',
      'promptTemplate.kind.builtin': '内置默认模板',
      'promptTemplate.kind.project': '项目模板',
      'promptTemplate.kind.config': '配置模板',
      'promptTemplate.kind.workflow': '工作流模板',
      'promptTemplate.kind.unknown': '旧版宿主（未提供模板信息）',
      'promptTemplate.fallback': '（回退原因：',
      'promptTemplate.fallbackUnused': '；未使用 ',
      'promptTemplate.fallbackEnd': '）',
      'promptTemplate.reason.missing': '未找到模板文件',
      'promptTemplate.reason.empty': '模板内容为空',
      'promptTemplate.reason.too_large': '模板超过 64 KiB',
      'promptTemplate.reason.not_file': '模板不是普通文件',
      'promptTemplate.reason.read_failed': '读取模板失败',
      'promptTemplate.reason.invalid_path': '模板路径无效',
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
      'tab.title': 'Workflow Panel',
      'guide.title': 'Workflow Panel',
      'guide.description': 'Records, maintains, and helps advance the overall workflow, stages, and parallel branches in WORKFLOW.md, with stage advancement and rollback, prompt copy and templates, source editing, search, history rollback, and overview export. Substeps act as workflow to-dos to help Agents and other collaborators clarify the current stage\'s implementation plan and pending tasks; new remediation to-dos can be added when project changes or execution issues arise',
      'head.eyebrow': 'Workflow Panel',
      'action.refresh': 'Reload WORKFLOW.md',
      'action.refreshShort': 'Reload',
      'update.available': 'WORKFLOW.md changed',
      'update.action': 'Reload',
      'view.label': 'Panel view',
      'view.flow': 'Flow',
      'view.prompt': 'Prompt',
      'view.source': 'Source',
      'search.button': 'Search',
      'search.open': 'Search current tab',
      'search.landmark': 'Search current tab',
      'search.inputLabel': 'Search in current tab',
      'search.placeholder.flow': 'Search flow',
      'search.placeholder.prompt': 'Search current prompt',
      'search.placeholder.source': 'Search source draft',
      'search.previous': 'Previous match',
      'search.next': 'Next match',
      'search.clear': 'Clear search',
      'search.close': 'Close search and clear this tab’s query',
      'search.noResults': 'No matches',
      'search.searching': 'Searching…',
      'search.preview': 'Current match context',
      'search.sourceNote': 'Source search uses the current draft only; it shows the matching snippet and scrolls without changing the draft or selection.',
      'search.fallbackNote': 'In-text highlighting is unavailable here; showing the matching snippet instead.',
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
      'overview.expand': 'Expand view',
      'overview.expandLabel': 'Open full overview',
      'overview.locate': 'Select and locate this stage',
      'overview.readAt': 'Read at',
      'overview.zoomIn': 'Zoom in',
      'overview.zoomOut': 'Zoom out',
      'overview.zoomFit': 'Fit width',
      'overview.zoomReset': '100%',
      'overview.exportFormat': 'Export format',
      'overview.exportSvg': 'SVG',
      'overview.exportPng': 'PNG',
      'overview.export': 'Export',
      'overview.exporting': 'Exporting…',
      'overview.exportFailed': 'Export failed: ',
      'overview.summary.groupPrefix': 'Parallel group “',
      'overview.summary.groupMiddle': '”: ',
      'overview.summary.groupSuffix': ' branches complete',
      'overview.summary.donePrefix': 'Completed ',
      'overview.summary.doneSuffix': ' stages',
      'overview.summary.current': 'Current stage: ',
      'overview.summary.allDone': 'All stages are complete',
      'overview.summary.noActive': 'No stage is in progress',
      'overview.summary.separator': '; ',
      'action.retry': 'Try again',
      'state.loading': 'Reading WORKFLOW.md…',
      'state.missingTitle': 'No workflow file yet',
      'state.missingBodyPrefix': 'Create ',
      'state.missingBodySuffix': ' at the project root. The plugin reads stages from YAML frontmatter and their descriptions from the Markdown body.',
      'state.missingHint': 'The project directory comes from this session and never points at another project.',
      'state.copyTemplate': 'Copy three-stage template',
      'state.copyParallelTemplate': 'Copy parallel-task example',
      'state.copyGenerationPrompt': 'Copy prompt to generate WORKFLOW.md',
      'state.templateCopied': 'Template copied. Paste it into WORKFLOW.md at the project root, save it, then reload.',
      'state.parallelTemplateCopied': 'Parallel-task example copied. Paste it into WORKFLOW.md at the project root, save it, then reload.',
      'state.templateCopyFailed': 'Could not copy the template. Try again, or check the browser clipboard permission.',
      'state.generationPromptCopied': 'Generation prompt copied. Confirm the project plan first, then paste it into an AI to generate WORKFLOW.md.',
      'state.generationPromptCopyFailed': 'Could not copy the generation prompt. Try again, or check the browser clipboard permission.',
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
      'summary.promptShortMeta': 'Current stage focus',
      'promptTemplate.source': 'Template source: ',
      'promptTemplate.kind.builtin': 'built-in default template',
      'promptTemplate.kind.project': 'project template',
      'promptTemplate.kind.config': 'configured template',
      'promptTemplate.kind.workflow': 'workflow template',
      'promptTemplate.kind.unknown': 'legacy host (template info unavailable)',
      'promptTemplate.fallback': ' (fallback: ',
      'promptTemplate.fallbackUnused': '; unused ',
      'promptTemplate.fallbackEnd': ')',
      'promptTemplate.reason.missing': 'template file not found',
      'promptTemplate.reason.empty': 'template is empty',
      'promptTemplate.reason.too_large': 'template exceeds 64 KiB',
      'promptTemplate.reason.not_file': 'template is not a regular file',
      'promptTemplate.reason.read_failed': 'could not read template',
      'promptTemplate.reason.invalid_path': 'invalid template path',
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

    const buildWorkflowGenerationPrompt = (workflowFile = 'WORKFLOW.md') => [
      '# 为当前项目生成 WORKFLOW.md',
      '',
      '在开始生成前，必须先确认当前项目的整体方案已经确定。',
      '',
      '## 前置条件（必须遵守）',
      '- 请先梳理并确认当前项目的整体方案：目标与范围、技术路线/架构、模块划分、主要交付物、阶段顺序与依赖、验收方式。',
      '- 如果整体方案尚未确定，不要生成或修改 WORKFLOW.md；请先向用户列出需要确认的关键问题和建议选项，提示用户确定整体方案，待用户确认后再生成。',
      '- 只有用户明确确认整体方案已确定，才能继续生成 WORKFLOW.md。',
      '',
      '## 参考格式与模板',
      '以下路径相对工作流面板插件包根目录；已安装时可从 DSH profile 的 dsh-workflow-tracker 包中读取：',
      '- 格式说明：docs/FORMAT.md',
      '- 三阶段线性模板：examples/three-stage-project/WORKFLOW.md',
      '- 并行分支模板：examples/parallel-branches/WORKFLOW.md',
      '在线参考：',
      '- https://github.com/rlanli/dsh-workflow-tracker/blob/main/docs/FORMAT.md',
      '- https://github.com/rlanli/dsh-workflow-tracker/blob/main/examples/three-stage-project/WORKFLOW.md',
      '- https://github.com/rlanli/dsh-workflow-tracker/blob/main/examples/parallel-branches/WORKFLOW.md',
      '',
      '## 生成要求',
      `- 目标文件：当前项目根目录下的 \`${workflowFile}\`。`,
      '- 先阅读当前项目的 README、设计文档、目录结构和已确认的整体方案，按当前项目设计阶段，不要照搬模板中的示例内容。',
      '- 若流程包含可并行的独立分支，使用 version: 2 的并行分支组；否则使用 version: 1 的线性流程。',
      '- YAML frontmatter 至少包含 workflow、version、project、notes、stages；每个阶段正文包含目标、边界、必须产出、验收标准和可选执行清单。',
      '- 当前正在执行的阶段设为 active，其余未开始阶段设为 pending；完成后汇报生成的文件路径、阶段划分和需要用户确认的事项。',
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
        --dsh-wft-active-accent: #2d68ee;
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
      .dsh-wft-view-row {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
        gap: 8px; min-width: 0;
      }
      .dsh-wft-view-row .dsh-wft-view-tabs { align-self: center; }
      .dsh-wft-search-toggle { height: 28px; min-height: 28px; padding: 0 8px; font-size: 12px; margin-left: auto; }
      .dsh-wft-search-bar {
        display: flex; flex-direction: column; gap: 6px; padding: 8px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .dsh-wft-search-input-row { display: flex; min-width: 0; }
      .dsh-wft-search-input {
        width: 100%; min-width: 0; min-height: 32px; padding: 5px 8px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font: inherit; font-size: 12px; line-height: 1.45;
      }
      .dsh-wft-search-input::placeholder { color: var(--dsw-alias-label-secondary); }
      .dsh-wft-search-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .dsh-wft-search-meta { display: flex; align-items: center; gap: 4px; min-height: 26px; }
      .dsh-wft-search-count {
        flex: 1 1 auto; min-width: 0; color: var(--dsw-alias-label-secondary);
        font-size: 11px; line-height: 1.4; font-variant-numeric: tabular-nums;
      }
      .dsh-wft-search-text-btn {
        appearance: none; border: 0; padding: 3px 5px; border-radius: 5px;
        color: var(--dsw-alias-label-secondary); background: transparent;
        font: inherit; font-size: 11px; line-height: 1.4; cursor: pointer;
      }
      .dsh-wft-search-text-btn:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
      .dsh-wft-search-nav {
        appearance: none; display: inline-flex; align-items: center; justify-content: center; flex: none;
        width: 25px; height: 25px; padding: 0; border: 1px solid transparent; border-radius: 6px;
        color: var(--dsw-alias-label-secondary); background: transparent;
        font: inherit; font-size: 15px; line-height: 1; cursor: pointer;
      }
      .dsh-wft-search-nav:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2);
        border-color: var(--dsw-alias-border-l1);
      }
      .dsh-wft-search-nav:disabled { opacity: .42; cursor: not-allowed; }
      .dsh-wft-search-prev-icon { transform: rotate(180deg); }
      .dsh-wft-search-preview {
        padding: 5px 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-base);
        font-size: 11.5px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere;
      }
      .dsh-wft-search-mark {
        padding: 0 1px; border-radius: 2px; color: var(--dsw-alias-label-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, transparent);
      }
      .dsh-wft-search-note {
        margin: 0; color: var(--dsw-alias-label-secondary);
        font-size: 10.5px; line-height: 1.45; overflow-wrap: anywhere;
      }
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
      .dsh-wft-overview-popover-actions { display: inline-flex; align-items: center; gap: 6px; }
      .dsh-wft-overview-expand {
        appearance: none; display: inline-flex; align-items: center; justify-content: center;
        height: 24px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 7px; color: var(--dsw-alias-label-primary); background: transparent;
        font-size: 11.5px; font-weight: 600; line-height: 1; cursor: pointer;
      }
      .dsh-wft-overview-expand:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
      .dsh-wft-overview-close {
        appearance: none; display: inline-flex; align-items: center; justify-content: center;
        width: 24px; height: 24px; padding: 0; border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 7px; color: var(--dsw-alias-label-secondary); background: transparent;
        font-size: 16px; line-height: 1; cursor: pointer;
      }
      .dsh-wft-overview-close:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
      .dsh-wft-overview-popover-scroll { max-height: min(62vh, 460px); overflow: auto; padding: 2px 2px 0; }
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
        border-color: color-mix(in srgb, var(--dsh-wft-active-accent) 52%, var(--dsw-alias-border-l1));
        color: color-mix(in srgb, var(--dsh-wft-active-accent) 78%, var(--dsw-alias-label-primary));
        background: color-mix(in srgb, var(--dsh-wft-active-accent) 10%, var(--dsw-alias-bg-layer-1));
      }
      .dsh-wft-map-node.is-done { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
      .dsh-wft-map-node.is-pending {
        color: var(--dsw-alias-label-secondary); background: transparent;
        border-style: dashed;
      }
      .dsh-wft-map-node.is-selected { box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsh-wft-active-accent) 26%, transparent); }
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
      .dsh-wft-overview-dialog {
        position: fixed; inset: 0; z-index: 1000;
        width: 100vw; height: 100vh; max-width: none; max-height: none;
        margin: 0; padding: 0; border: 0; overflow: hidden;
        color: var(--dsw-alias-label-primary); background: transparent;
      }
      .dsh-wft-overview-dialog:not([open]) { display: none; }
      .dsh-wft-overview-dialog::backdrop { background: transparent; }
      .dsh-wft-overview-mask { position: absolute; inset: 0; background: rgba(0, 0, 0, .42); }
      .dsh-wft-overview-panel {
        position: absolute; z-index: 1;
        top: 48px;
        top: max(48px, calc(env(titlebar-area-y, 0px) + env(titlebar-area-height, 0px) + 12px));
        right: 12px; bottom: 12px; left: 12px;
        display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        box-shadow: 0 16px 48px rgba(0, 0, 0, .35);
      }
      .dsh-wft-overview-toolbar {
        flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end;
        gap: 6px; padding: 8px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1);
        background: var(--dsw-alias-bg-layer-1);
      }
      .dsh-wft-overview-toolbar-group {
        display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; max-width: 100%;
      }
      .dsh-wft-overview-toolbar-btn {
        appearance: none; display: inline-flex; align-items: center; justify-content: center;
        min-width: 30px; height: 30px; padding: 0 8px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1);
        font: inherit; font-size: 12px; font-weight: 600; line-height: 1; cursor: pointer;
      }
      .dsh-wft-overview-toolbar-btn:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-wft-overview-toolbar-btn:disabled { opacity: .5; cursor: not-allowed; }
      .dsh-wft-overview-toolbar-btn-primary {
        color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary);
        border-color: var(--dsw-alias-brand-primary);
      }
      .dsh-wft-overview-toolbar-btn-primary:hover:not(:disabled) {
        color: var(--dsw-alias-bg-base); border-color: transparent;
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary));
      }
      .dsh-wft-overview-zoom-value {
        min-width: 44px; text-align: center; color: var(--dsw-alias-label-secondary);
        font-size: 11.5px; font-variant-numeric: tabular-nums;
      }
      .dsh-wft-overview-export-select {
        height: 30px; padding: 0 6px;
        border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
        color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
        font: inherit; font-size: 12px;
      }
      .dsh-wft-overview-export-select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .dsh-wft-overview-export-error {
        flex: 1 1 180px; min-width: 0; color: var(--dsh-wft-error-ink);
        font-size: 11.5px; line-height: 1.45; overflow-wrap: anywhere;
      }
      .dsh-wft-overview-scroll {
        flex: 1 1 0; min-height: 0; min-width: 0; overflow: auto;
        padding: 10px; background: var(--dsw-alias-bg-base);
      }
      .dsh-wft-overview-svg { display: block; }
      .dsh-wft-ov-node { cursor: pointer; outline: none; }
      .dsh-wft-ov-node:hover .dsh-wft-ov-card { stroke-width: 2.2; }
      .dsh-wft-ov-node:focus-visible .dsh-wft-ov-card { stroke-width: 3; }
      .dsh-wft-ov-node:focus-visible .dsh-wft-ov-focus { stroke: var(--dsh-wft-active-accent); stroke-width: 2; }
      @media (max-width: 520px) {
        .dsh-wft-overview-toolbar { justify-content: flex-start; }
      }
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
      .dsh-wft-prompt-template {
        flex: none; margin-top: 4px; color: var(--dsw-alias-label-secondary);
        font-size: 11px; line-height: 1.45; overflow-wrap: anywhere;
      }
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

    function SearchIcon({ size = 14, ...rest }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', ...rest,
      }, h('circle', { cx: 10.5, cy: 10.5, r: 6.2 }), h('path', { d: 'm15.2 15.2 5 5' }))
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

    function sanitizeSearchQuery(value) {
      return String(value ?? '').replace(/[\r\n]+/g, ' ')
    }

    function hasActiveSearchQuery(query) {
      return typeof query === 'string' && query.trim() !== ''
    }

    function findSearchMatches(text, query) {
      if (typeof text !== 'string' || !hasActiveSearchQuery(query)) return []
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      let pattern
      try {
        pattern = new RegExp(escaped, 'giu')
      } catch {
        pattern = new RegExp(escaped, 'gi')
      }
      const matches = []
      let found
      while ((found = pattern.exec(text)) !== null) {
        matches.push({ start: found.index, end: found.index + found[0].length })
        if (found[0].length === 0) pattern.lastIndex += 1
      }
      return matches
    }

    function clampSearchIndex(index, total) {
      if (!Number.isInteger(total) || total <= 0) return -1
      if (!Number.isInteger(index) || index < 0) return 0
      return Math.min(index, total - 1)
    }

    function stepSearchIndex(index, total, delta) {
      if (!Number.isInteger(total) || total <= 0) return -1
      const direction = delta < 0 ? -1 : 1
      if (!Number.isInteger(index) || index < 0) return direction < 0 ? total - 1 : 0
      return ((clampSearchIndex(index, total) + direction) % total + total) % total
    }

    function alignPreviewStart(text, index) {
      if (index <= 0 || index >= text.length) return index
      const current = text.charCodeAt(index)
      const previous = text.charCodeAt(index - 1)
      return current >= 0xDC00 && current <= 0xDFFF && previous >= 0xD800 && previous <= 0xDBFF
        ? index - 1
        : index
    }

    function alignPreviewEnd(text, index) {
      if (index <= 0 || index >= text.length) return index
      const previous = text.charCodeAt(index - 1)
      const current = text.charCodeAt(index)
      return previous >= 0xD800 && previous <= 0xDBFF && current >= 0xDC00 && current <= 0xDFFF
        ? index + 1
        : index
    }

    function createSearchPreview(text, start, end) {
      if (typeof text !== 'string' || !Number.isInteger(start) || !Number.isInteger(end)) return null
      const matchStart = Math.max(0, Math.min(start, text.length))
      const matchEnd = Math.max(matchStart, Math.min(end, text.length))
      let from = alignPreviewStart(text, Math.max(0, matchStart - SEARCH_PREVIEW_RADIUS))
      let to = alignPreviewEnd(text, Math.min(text.length, matchEnd + SEARCH_PREVIEW_RADIUS))
      if (from === matchStart) from = alignPreviewStart(text, Math.max(0, from - 1))
      if (to === matchEnd) to = alignPreviewEnd(text, Math.min(text.length, to + 1))
      const clean = value => value.replace(/\s+/g, ' ')
      return {
        prefix: from > 0,
        before: clean(text.slice(from, matchStart)),
        match: clean(text.slice(matchStart, matchEnd)),
        after: clean(text.slice(matchEnd, to)),
        suffix: to < text.length,
      }
    }

    function searchPreviewForMatch(view, match, sourceText) {
      const text = view === 'source' ? sourceText : match?.node?.nodeValue
      if (typeof text !== 'string') return null
      return createSearchPreview(text, match.start, match.end)
    }

    function createSearchViewState() {
      return {
        query: '', resolvedQuery: '', active: -1, count: 0, pending: false,
        preview: null, alignOnSearch: false,
      }
    }

    function createSearchState() {
      return {
        flow: createSearchViewState(),
        prompt: createSearchViewState(),
        source: createSearchViewState(),
      }
    }

    function updateSearchViewState(previous, view, patch) {
      if (view !== 'flow' && view !== 'prompt' && view !== 'source') return previous
      const current = previous?.[view] ?? createSearchViewState()
      const changes = typeof patch === 'function' ? patch(current) : patch
      if (changes === null || changes === undefined) return previous
      return { ...previous, [view]: { ...current, ...changes } }
    }

    function reconcileSearchResult(current, query, count) {
      const total = Number.isInteger(count) && count > 0 ? count : 0
      const queryChanged = query !== (current?.resolvedQuery ?? '')
      const active = queryChanged
        ? (total > 0 ? 0 : -1)
        : clampSearchIndex(current?.active ?? -1, total)
      return {
        queryChanged,
        active,
        align: current?.alignOnSearch === true && active >= 0,
      }
    }

    function searchHighlightsSupported(
      host = typeof CSS !== 'undefined' ? CSS : null,
      HighlightCtor = typeof Highlight !== 'undefined' ? Highlight : null,
    ) {
      return host !== null && host !== undefined
        && host.highlights !== null && host.highlights !== undefined
        && typeof host.highlights.set === 'function'
        && typeof host.highlights.delete === 'function'
        && typeof HighlightCtor === 'function'
    }

    function searchPreviewRequired(view, highlightsSupported) {
      return view === 'source' || highlightsSupported !== true
    }

    let searchHighlightSeed = 0

    function createSearchHighlightSet() {
      const id = `dsh-wft-search-${++searchHighlightSeed}`
      const all = `${id}-all`
      const current = `${id}-current`
      return {
        all,
        current,
        css: `::highlight(${all}) { background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); color: inherit; }
          ::highlight(${current}) { background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-label-primary); text-decoration: underline; }`,
      }
    }

    function clearSearchHighlights(set) {
      if (!searchHighlightsSupported() || set === null || set === undefined) return
      try {
        CSS.highlights.delete(set.all)
        CSS.highlights.delete(set.current)
      } catch { /* the highlight registry is best-effort */ }
    }

    function createSearchRange(match) {
      const node = match?.node
      const doc = node?.ownerDocument
      if (doc === null || doc === undefined || typeof doc.createRange !== 'function') return null
      try {
        const range = doc.createRange()
        range.setStart(node, match.start)
        range.setEnd(node, match.end)
        return range
      } catch {
        return null
      }
    }

    function applySearchHighlights(set, view, matches, active) {
      clearSearchHighlights(set)
      if (view === 'source' || !searchHighlightsSupported() || set === null || set === undefined) return false
      if (!Array.isArray(matches) || matches.length === 0) return false
      try {
        const all = new Highlight()
        let count = 0
        const visibleLimit = Math.min(matches.length, SEARCH_HIGHLIGHT_LIMIT)
        for (let index = 0; index < visibleLimit; index += 1) {
          const range = createSearchRange(matches[index])
          if (range === null) continue
          all.add(range)
          count += 1
        }
        if (count > 0) CSS.highlights.set(set.all, all)
        if (Number.isInteger(active) && active >= 0 && active < matches.length) {
          const activeRange = createSearchRange(matches[active])
          if (activeRange !== null) {
            const current = new Highlight()
            current.add(activeRange)
            CSS.highlights.set(set.current, current)
          }
        }
        return count > 0
      } catch {
        clearSearchHighlights(set)
        return false
      }
    }

    function scanSearchDom(root, query) {
      if (root === null || root === undefined || typeof root.querySelectorAll !== 'function') return []
      if (!hasActiveSearchQuery(query)) return []
      const items = []
      const elements = root.querySelectorAll('[data-wf-search-text]')
      for (let elementIndex = 0; elementIndex < elements.length; elementIndex += 1) {
        const element = elements[elementIndex]
        if (element.hidden === true) continue
        const doc = element.ownerDocument
        if (doc === null || doc === undefined || typeof doc.createTreeWalker !== 'function') continue
        const walker = doc.createTreeWalker(element, 4)
        let node = walker.nextNode()
        while (node !== null) {
          if (typeof node.nodeValue === 'string' && node.nodeValue !== '') {
            const matches = findSearchMatches(node.nodeValue, query)
            for (let matchIndex = 0; matchIndex < matches.length; matchIndex += 1) {
              items.push({ node, start: matches[matchIndex].start, end: matches[matchIndex].end })
            }
          }
          node = walker.nextNode()
        }
      }
      return items
    }

    function scrollSearchRangeIntoContainer(root, container, match) {
      if (root === null || root === undefined || container === null || container === undefined) return
      const range = createSearchRange(match)
      if (range === null) return
      let rect = range.getBoundingClientRect()
      if (typeof range.getClientRects === 'function') {
        const rects = range.getClientRects()
        if (rects !== null && rects !== undefined && rects.length > 0) rect = rects[0]
      }
      if (rect === null || rect === undefined || typeof rect.top !== 'number') return
      const rootRect = root.getBoundingClientRect()
      const containerRect = container.getBoundingClientRect()
      let visibleTop = containerRect.top
      if (container === root) {
        const header = root.querySelector('.dsh-wft-head-wrap')
        if (header !== null && typeof header.getBoundingClientRect === 'function') {
          visibleTop = header.getBoundingClientRect().bottom
        }
      }
      const visibleHeight = Math.max(1, container.clientHeight - (visibleTop - containerRect.top))
      const targetTop = visibleTop + visibleHeight / 2
      const delta = rect.top + rect.height / 2 - targetTop
      if (typeof container.scrollTop === 'number') container.scrollTop += delta
    }

    function scrollSourceMatchIntoView(textarea, text, start) {
      if (textarea === null || textarea === undefined || typeof textarea.getBoundingClientRect !== 'function') return
      if (typeof text !== 'string') return
      const doc = textarea.ownerDocument
      if (doc === null || doc === undefined || doc.body === null || doc.body === undefined) return
      const offset = Math.max(0, Math.min(start, text.length))
      const view = doc.defaultView
      const computed = view !== null && view !== undefined && typeof view.getComputedStyle === 'function'
        ? view.getComputedStyle(textarea)
        : null
      const mirror = doc.createElement('div')
      mirror.setAttribute('aria-hidden', 'true')
      mirror.setAttribute('data-wf-search-mirror', '')
      mirror.style.position = 'fixed'
      mirror.style.left = '-10000px'
      mirror.style.top = '0'
      mirror.style.visibility = 'hidden'
      mirror.style.pointerEvents = 'none'
      mirror.style.boxSizing = 'border-box'
      mirror.style.display = 'block'
      mirror.style.whiteSpace = 'pre'
      mirror.style.overflow = 'hidden'
      mirror.style.width = `${textarea.clientWidth}px`
      const copied = [
        'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'lineHeight',
        'letterSpacing', 'wordSpacing', 'textTransform', 'textIndent', 'tabSize',
        'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      ]
      if (computed !== null && computed !== undefined) {
        for (let index = 0; index < copied.length; index += 1) {
          const property = copied[index]
          if (computed[property] !== undefined) mirror.style[property] = computed[property]
        }
      }
      mirror.textContent = text.slice(0, offset)
      const marker = doc.createElement('span')
      marker.textContent = '\u200b'
      mirror.appendChild(marker)
      doc.body.appendChild(mirror)
      try {
        const lineHalf = typeof marker.offsetHeight === 'number' ? marker.offsetHeight / 2 : 0
        const nextTop = marker.offsetTop + lineHalf - textarea.clientHeight / 2
        const nextLeft = marker.offsetLeft - textarea.clientWidth / 2
        if (typeof textarea.scrollTop === 'number') textarea.scrollTop = Math.max(0, nextTop)
        if (typeof textarea.scrollLeft === 'number') textarea.scrollLeft = Math.max(0, nextLeft)
      } finally {
        if (typeof mirror.remove === 'function') mirror.remove()
        else if (mirror.parentNode !== null && mirror.parentNode !== undefined) mirror.parentNode.removeChild(mirror)
      }
    }

    function scrollSearchMatchIntoView(root, view, match, sourceText) {
      if (root === null || root === undefined || match === null || match === undefined) return
      if (view === 'source') {
        const textarea = root.querySelector('[data-wf-source-editor]')
        scrollSourceMatchIntoView(textarea, sourceText, match.start)
        return
      }
      const selector = view === 'prompt' ? '.dsh-wft-prompt' : null
      const container = selector === null ? root : root.querySelector(selector)
      if (container !== null && container !== undefined) scrollSearchRangeIntoContainer(root, container, match)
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
          h('span', {
            className: `dsh-wft-checklist-text${item.checked === true ? ' is-done' : ''}`,
            'data-wf-search-text': '',
          }, item.text)))))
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
          h('span', { className: 'dsh-wft-step-title', 'data-wf-search-text': '' }, stage.title),
          h(Badge, { t, status: stage.status })),
        h('div', { className: 'dsh-wft-step-meta' },
          h('span', { className: 'dsh-wft-step-id', 'data-wf-search-text': '' }, stage.id),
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

    function SearchBar({
      t, view = 'flow', query = '', activeIndex = -1, count = 0, busy = false,
      preview = null, showPreview = false, note = '', inputRef,
      onChange, onCompositionStart, onCompositionEnd, onNavigate, onClear, onClose,
    }) {
      const activeQuery = hasActiveSearchQuery(query)
      const navigationDisabled = busy || activeQuery !== true || count <= 0 || activeIndex < 0
      let statusText = ''
      if (activeQuery) {
        if (busy) statusText = t('search.searching')
        else if (count <= 0) statusText = t('search.noResults')
        else statusText = `${Math.max(activeIndex, 0) + 1} / ${count}`
      }
      const placeholderKey = `search.placeholder.${view}`
      const placeholder = t(placeholderKey)
      const composing = event => event?.nativeEvent?.isComposing === true
        || event?.isComposing === true || event?.keyCode === 229
      const readValue = event => {
        if (typeof event?.currentTarget?.value === 'string') return event.currentTarget.value
        if (typeof event?.target?.value === 'string') return event.target.value
        return ''
      }
      const onPanelKeyDown = event => {
        if (composing(event) || event?.key !== 'Escape') return
        event.preventDefault?.()
        event.stopPropagation?.()
        onClose?.()
      }
      const onInputKeyDown = event => {
        if (composing(event) || event?.key !== 'Enter') return
        event.preventDefault?.()
        event.stopPropagation?.()
        onNavigate?.(event.shiftKey === true ? -1 : 1)
      }
      const previewVisible = showPreview === true && busy !== true && activeIndex >= 0
        && preview !== null && preview !== undefined
      return h('section', {
        id: 'dsh-wft-search-panel', className: 'dsh-wft-search-bar', role: 'search',
        'aria-label': `${t('search.landmark')} · ${t(`view.${view}`)}`,
        'data-wf-search-panel': '', 'data-wf-search-view': view, onKeyDown: onPanelKeyDown,
      },
      h('div', { className: 'dsh-wft-search-input-row' },
        h('input', {
          ref: inputRef, type: 'text', className: 'dsh-wft-search-input', value: query,
          placeholder: placeholder === placeholderKey ? '' : placeholder,
          'aria-label': `${t('search.inputLabel')} · ${t(`view.${view}`)}`,
          'aria-describedby': note === '' ? undefined : 'dsh-wft-search-note',
          onChange: event => onChange?.(event.target.value),
          onCompositionStart: () => onCompositionStart?.(),
          onCompositionEnd: event => onCompositionEnd?.(readValue(event)),
          onKeyDown: onInputKeyDown, autoFocus: true, autoComplete: 'off', spellCheck: false,
          'data-wf-search-input': '',
        })),
      h('div', { className: 'dsh-wft-search-meta' },
        h('span', {
          className: 'dsh-wft-search-count', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true',
          'data-wf-search-count': '', 'data-wf-search-state': !activeQuery ? 'inactive' : busy ? 'busy' : count <= 0 ? 'empty' : 'results',
        }, statusText),
        query !== ''
          ? h('button', {
            type: 'button', className: 'dsh-wft-search-text-btn', onClick: onClear,
            'aria-label': t('search.clear'), title: t('search.clear'), 'data-wf-search-clear': '',
          }, t('search.clear'))
          : null,
        h('button', {
          type: 'button', className: 'dsh-wft-search-nav', onClick: () => onNavigate?.(-1),
          disabled: navigationDisabled, 'aria-label': t('search.previous'), title: t('search.previous'),
          'data-wf-search-prev': '',
        }, h(ChevronIcon, { size: 11, className: 'dsh-wft-search-prev-icon' })),
        h('button', {
          type: 'button', className: 'dsh-wft-search-nav', onClick: () => onNavigate?.(1),
          disabled: navigationDisabled, 'aria-label': t('search.next'), title: t('search.next'),
          'data-wf-search-next': '',
        }, h(ChevronIcon, { size: 11 })),
        h('button', {
          type: 'button', className: 'dsh-wft-search-nav', onClick: onClose,
          'aria-label': t('search.close'), title: t('search.close'), 'data-wf-search-close': '',
        }, '×')),
      previewVisible
        ? h('div', {
          className: 'dsh-wft-search-preview', role: 'group',
          'aria-label': t('search.preview'), 'data-wf-search-preview': '',
        },
        preview.prefix === true ? '…' : '', preview.before,
        h('mark', { className: 'dsh-wft-search-mark' }, preview.match),
        preview.after, preview.suffix === true ? '…' : '')
        : null,
      note !== ''
        ? h('p', { id: 'dsh-wft-search-note', className: 'dsh-wft-search-note' }, note)
        : null)
    }

    function Header({
      t, snapshot, refreshing, onRefresh, updateAvailable = false,
      view = 'flow', onSelectView, overviewPreviewOpen = false, onToggleOverview,
      onExpandOverview, overviewContent = null, overviewButtonRef = null,
      searchOpen = false, onToggleSearch, searchBar = null, searchButtonRef,
    }) {
      const title = snapshot?.state?.project ?? snapshot?.projectDirectoryName ?? t('tab.title')
      const showViews = typeof onSelectView === 'function'
      const hasOverviewState = snapshot?.state !== null && snapshot?.state !== undefined
      const showOverview = view === 'flow' && hasOverviewState && typeof onToggleOverview === 'function'
      const refreshButton = h('button', {
        type: 'button', className: 'dsh-wft-icon-btn', onClick: onRefresh, disabled: refreshing,
        title: t('action.refresh'), 'aria-label': t('action.refresh'), 'data-wf-refresh': '',
      }, h(RefreshIcon, { className: refreshing ? 'dsh-wft-spin' : undefined }), h('span', null, t('action.refreshShort')))
      const overviewButton = showOverview
        ? h('button', {
          type: 'button', ref: overviewButtonRef,
          className: `dsh-wft-icon-btn${overviewPreviewOpen === true ? ' is-active' : ''}`,
          onClick: onToggleOverview, 'aria-expanded': overviewPreviewOpen === true ? 'true' : 'false',
          'aria-haspopup': 'dialog', 'aria-controls': 'dsh-wft-overview-popover',
          title: overviewPreviewOpen === true ? t('overview.close') : t('overview.button'),
          'data-wf-overview-toggle': '',
        }, h(WorkflowIcon, { size: 13 }), h('span', null, t('overview.button')))
        : null
      const showOverviewPopover = showOverview && overviewPreviewOpen === true
        && overviewContent !== null && overviewContent !== undefined
      return h('header', { className: 'dsh-wft-head-wrap' },
        h('div', { className: 'dsh-wft-head' },
          h('div', { className: 'dsh-wft-head-main' },
            h('div', { className: 'dsh-wft-eyebrow' }, h(WorkflowIcon, { size: 13 }), t('head.eyebrow')),
            h('h2', { className: 'dsh-wft-project' }, title)),
          view === 'source' ? null : h('div', { className: 'dsh-wft-head-actions' }, overviewButton, refreshButton)),
        showViews
          ? h('div', { className: 'dsh-wft-view-row' },
            h('div', {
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
            })),
            typeof onToggleSearch === 'function'
              ? h('button', {
                ref: searchButtonRef, type: 'button',
                className: `dsh-wft-icon-btn dsh-wft-search-toggle${searchOpen === true ? ' is-active' : ''}`,
                onClick: onToggleSearch, 'aria-expanded': searchOpen === true ? 'true' : 'false',
                'aria-controls': 'dsh-wft-search-panel', 'aria-label': t('search.open'), title: t('search.open'),
                'data-wf-search-toggle': '',
              }, h(SearchIcon, { size: 13 }), h('span', null, t('search.button')))
              : null)
          : null,
        searchOpen === true && searchBar !== null && searchBar !== undefined ? searchBar : null,
        view === 'source' || updateAvailable !== true
          ? null
          : h('button', {
            type: 'button', className: 'dsh-wft-update', onClick: onRefresh, disabled: refreshing,
            title: t('action.refresh'), 'aria-label': `${t('update.available')}，${t('update.action')}`,
            'data-wf-update': '',
          }, h(RefreshIcon, { size: 14 }), h('span', null, t('update.available')),
          h('span', { className: 'dsh-wft-update-action' }, t('update.action'))),
        showOverviewPopover
          ? h('div', {
            id: 'dsh-wft-overview-popover', className: 'dsh-wft-overview-popover',
            role: 'dialog', 'aria-label': t('overview.title'), 'data-wf-overview-popover': '',
          },
          h('div', { className: 'dsh-wft-overview-popover-head' },
            h('strong', null, t('overview.title')),
            h('div', { className: 'dsh-wft-overview-popover-actions' },
              h('button', {
                type: 'button', className: 'dsh-wft-overview-expand', onClick: onExpandOverview,
                title: t('overview.expandLabel'), 'aria-label': t('overview.expandLabel'),
                'data-wf-overview-expand': '',
              }, t('overview.expand')),
              h('button', {
                type: 'button', className: 'dsh-wft-overview-close', onClick: onToggleOverview,
                title: t('overview.close'), 'aria-label': t('overview.close'),
                'data-wf-overview-close': '',
              }, '×'))),
          h('div', {
            className: 'dsh-wft-overview-popover-scroll', 'data-wf-overview-popover-scroll': '',
          }, overviewContent))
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

    const OVERVIEW_FONT_FAMILY = '"Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
    const OVERVIEW_MIN_WIDTH = 720
    const OVERVIEW_SIDE_PADDING = 48
    const OVERVIEW_MAIN_WIDTH = 280
    const OVERVIEW_BRANCH_WIDTH = 208
    const OVERVIEW_COLUMN_GAP = 32
    const OVERVIEW_NODE_GAP = 28
    const OVERVIEW_BLOCK_GAP = 30
    const OVERVIEW_ZOOM_MIN = 0.5
    const OVERVIEW_ZOOM_MAX = 2
    const OVERVIEW_ZOOM_STEP = 0.25
    const OVERVIEW_READABLE_ZOOM = 0.75
    const OVERVIEW_EXPORT_FORMATS = ['svg', 'png']
    const OVERVIEW_DOWNLOAD_CLEANUP_MS = 60000
    const OVERVIEW_ACTIVE_BLUE = '#2d68ee'
    let overviewMeasureCanvas = null
    let overviewMeasureContext = null

    const OVERVIEW_THEME_TOKENS = [
      { key: 'background', property: 'backgroundColor', css: 'var(--dsw-alias-bg-base)', fallback: '#ffffff' },
      { key: 'text', property: 'color', css: 'var(--dsw-alias-label-primary)', fallback: '#1f2328' },
      { key: 'textSecondary', property: 'color', css: 'var(--dsw-alias-label-secondary)', fallback: '#6b7280' },
      { key: 'border', property: 'borderTopColor', css: 'var(--dsw-alias-border-l1)', fallback: '#d9dee7' },
      { key: 'edge', property: 'borderTopColor', css: 'var(--dsw-alias-border-l2)', fallback: '#b8c0ce' },
      { key: 'doneFill', property: 'backgroundColor', css: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, var(--dsw-alias-bg-base))', fallback: '#edf7f0' },
      { key: 'doneBorder', property: 'borderTopColor', css: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 42%, var(--dsw-alias-border-l1))', fallback: '#9ccfae' },
      { key: 'doneInk', property: 'color', css: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 42%, var(--dsw-alias-label-primary))', fallback: '#2f7a4c' },
      { key: 'activeFill', property: 'backgroundColor', css: `color-mix(in srgb, ${OVERVIEW_ACTIVE_BLUE} 12%, var(--dsw-alias-bg-base))`, fallback: '#edf3ff' },
      { key: 'activeBorder', property: 'borderTopColor', css: `color-mix(in srgb, ${OVERVIEW_ACTIVE_BLUE} 60%, var(--dsw-alias-border-l1))`, fallback: '#7aa7f5' },
      { key: 'activeInk', property: 'color', css: OVERVIEW_ACTIVE_BLUE, fallback: OVERVIEW_ACTIVE_BLUE },
      { key: 'activeBadgeFill', property: 'backgroundColor', css: OVERVIEW_ACTIVE_BLUE, fallback: OVERVIEW_ACTIVE_BLUE },
      { key: 'pendingFill', property: 'backgroundColor', css: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 4%, var(--dsw-alias-bg-base))', fallback: '#f7f8fa' },
      { key: 'pendingBorder', property: 'borderTopColor', css: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 38%, var(--dsw-alias-border-l1))', fallback: '#b8c0ce' },
      { key: 'pendingInk', property: 'color', css: 'var(--dsw-alias-label-secondary)', fallback: '#6b7280' },
    ]

    function parseOverviewColor(value) {
      if (typeof value !== 'string') return null
      const trimmed = value.trim().toLowerCase()
      const hex = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)
      if (hex !== null) {
        const raw = hex[1].length === 3
          ? hex[1].split('').map(char => char + char).join('')
          : hex[1]
        return {
          r: parseInt(raw.slice(0, 2), 16),
          g: parseInt(raw.slice(2, 4), 16),
          b: parseInt(raw.slice(4, 6), 16),
        }
      }
      const rgb = trimmed.match(/^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*[0-9.]+%?)?\s*\)$/)
      if (rgb === null) return null
      const channel = (part) => {
        const number = part.endsWith('%') ? parseFloat(part) * 2.55 : parseFloat(part)
        return Number.isFinite(number) ? Math.max(0, Math.min(255, number)) : null
      }
      const r = channel(rgb[1])
      const g = channel(rgb[2])
      const b = channel(rgb[3])
      if (r === null || g === null || b === null) return null
      return { r, g, b }
    }

    function overviewRelativeLuminance(color) {
      const rgb = parseOverviewColor(color)
      if (rgb === null) return null
      const linear = (channel) => {
        const value = channel / 255
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b)
    }

    function overviewContrastRatio(first, second) {
      const a = overviewRelativeLuminance(first)
      const b = overviewRelativeLuminance(second)
      if (a === null || b === null) return null
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    }

    function overviewReadableTextColor(background) {
      const light = '#ffffff'
      const dark = '#111827'
      const lightRatio = overviewContrastRatio(light, background)
      const darkRatio = overviewContrastRatio(dark, background)
      if (lightRatio === null || darkRatio === null) return light
      return lightRatio >= darkRatio ? light : dark
    }

    function overviewCssTheme() {
      const theme = Object.fromEntries(OVERVIEW_THEME_TOKENS.map(token => [token.key, token.css]))
      theme.activeBadgeText = overviewReadableTextColor(theme.activeBadgeFill)
      return theme
    }

    function resolveOverviewLanguage(t) {
      try {
        if (typeof t === 'function' && t('overview.title') === en['overview.title']) return 'en'
      } catch { /* fall back to Chinese */ }
      return 'zh'
    }

    function isConcreteOverviewColor(value) {
      if (typeof value !== 'string') return false
      const trimmed = value.trim()
      const lower = trimmed.toLowerCase()
      if (trimmed === '' || lower === 'currentcolor' || lower === 'transparent') return false
      const zeroAlpha = '(?:0(?:\\.0+)?|\\.0+)%?'
      if (new RegExp(`^(?:rgba|hsla)\\([^)]*[,/]\\s*${zeroAlpha}\\s*\\)$`).test(lower)) return false
      if (new RegExp(`^(?:rgb|hsl)a?\\([^)]*\\/\\s*${zeroAlpha}\\s*\\)$`).test(lower)) return false
      return !/(?:var|color-mix)\(/i.test(trimmed)
    }

    function resolveOverviewTheme(rootElement, options = {}) {
      const result = {}
      if (typeof options.readColor === 'function') {
        for (const token of OVERVIEW_THEME_TOKENS) {
          const value = options.readColor(token.css, token.key, token)
          result[token.key] = isConcreteOverviewColor(value) ? value.trim() : token.fallback
        }
        result.activeBadgeText = overviewReadableTextColor(result.activeBadgeFill)
        return result
      }
      const doc = options.document ?? (typeof document !== 'undefined' ? document : null)
      const win = options.window ?? (typeof window !== 'undefined' ? window : null)
      let probe = null
      let computed = null
      try {
        if (doc !== null && win !== null && typeof doc.createElement === 'function'
          && typeof win.getComputedStyle === 'function') {
          probe = doc.createElement('div')
          probe.setAttribute?.('aria-hidden', 'true')
          probe.style.position = 'fixed'
          probe.style.left = '-9999px'
          probe.style.top = '0'
          probe.style.visibility = 'hidden'
          probe.style.pointerEvents = 'none'
          const parent = rootElement !== null && rootElement !== undefined && typeof rootElement.appendChild === 'function'
            ? rootElement
            : doc.body
          parent?.appendChild?.(probe)
          computed = win.getComputedStyle(probe)
        }
      } catch { probe = null; computed = null }
      try {
        for (const token of OVERVIEW_THEME_TOKENS) {
          let value = ''
          if (probe !== null && computed !== null) {
            try {
              probe.style[token.property] = token.css
              value = computed[token.property] ?? ''
            } catch { value = '' }
          }
          result[token.key] = isConcreteOverviewColor(value) ? value.trim() : token.fallback
        }
      } finally {
        if (probe !== null && probe.parentNode !== null && probe.parentNode !== undefined) {
          try { probe.parentNode.removeChild(probe) } catch { /* best-effort cleanup */ }
        }
      }
      result.activeBadgeText = overviewReadableTextColor(result.activeBadgeFill)
      return result
    }

    function overviewFontString(fontSize, fontWeight = 400) {
      return `${fontWeight} ${fontSize}px ${OVERVIEW_FONT_FAMILY}`
    }

    function estimateOverviewTextWidth(text, fontSize) {
      let width = 0
      for (const char of Array.from(String(text ?? ''))) {
        const code = char.codePointAt(0) ?? 0
        if (char === ' ' || char === '\t') width += fontSize * 0.34
        else if (isCjkLikeChar(char, code) || isCjkClosing(char) || isCjkOpening(char)) width += fontSize
        else width += fontSize * 0.56
      }
      return width
    }

    function measureOverviewText(text, style = {}) {
      const value = String(text ?? '')
      const fontSize = style.fontSize ?? 13
      const fontWeight = style.fontWeight ?? 400
      const font = overviewFontString(fontSize, fontWeight)
      if (typeof style.measureText === 'function') {
        try {
          const measured = style.measureText(value, { fontSize, fontWeight, fontFamily: OVERVIEW_FONT_FAMILY, font })
          if (typeof measured === 'number' && Number.isFinite(measured)) return Math.max(0, measured)
        } catch { /* fall through to canvas / heuristic measurement */ }
      }
      try {
        if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
          if (overviewMeasureCanvas === null) overviewMeasureCanvas = document.createElement('canvas')
          if (overviewMeasureContext === null && typeof overviewMeasureCanvas.getContext === 'function') {
            overviewMeasureContext = overviewMeasureCanvas.getContext('2d')
          }
          if (overviewMeasureContext !== null && typeof overviewMeasureContext.measureText === 'function') {
            overviewMeasureContext.font = font
            const measured = overviewMeasureContext.measureText(value)
            if (typeof measured?.width === 'number' && Number.isFinite(measured.width)) {
              return Math.max(0, measured.width)
            }
          }
        }
      } catch { /* use deterministic heuristic below */ }
      return estimateOverviewTextWidth(value, fontSize)
    }

    function isCjkClosing(char) {
      return '，。、；：！？）》」』】〕〉”’…'.includes(char)
    }

    function isCjkOpening(char) {
      return '（《「『【〔〈“‘'.includes(char)
    }

    function isCjkLikeChar(char, code = char.codePointAt(0) ?? 0) {
      return (code >= 0x2e80 && code <= 0x9fff)
        || (code >= 0xf900 && code <= 0xfaff)
        || (code >= 0xff00 && code <= 0xffef)
        || (code >= 0x20000 && code <= 0x2ffff)
        || (code >= 0x3040 && code <= 0x30ff)
        || (code >= 0xac00 && code <= 0xd7af)
        || char === '\u00a0'
    }

    function wrapOverviewText(text, maxWidth, style = {}) {
      const limit = Math.max(1, Number.isFinite(Number(maxWidth)) ? Number(maxWidth) : 1)
      const cache = new Map()
      const measure = (value) => {
        if (cache.has(value)) return cache.get(value)
        const width = measureOverviewText(value, style)
        cache.set(value, width)
        return width
      }
      const tokens = []
      let buffer = ''
      const flush = () => {
        if (buffer !== '') {
          tokens.push({ type: 'word', text: buffer })
          buffer = ''
        }
      }
      for (const char of Array.from(String(text ?? ''))) {
        if (char === '\n' || char === '\r') {
          flush()
          tokens.push({ type: 'newline' })
        } else if (char === ' ' || char === '\t' || char === '\u3000') {
          flush()
          tokens.push({ type: 'space' })
        } else if (isCjkClosing(char)) {
          flush()
          tokens.push({ type: 'closing', text: char })
        } else if (isCjkOpening(char)) {
          flush()
          tokens.push({ type: 'opening', text: char })
        } else if (isCjkLikeChar(char)) {
          flush()
          tokens.push({ type: 'cjk', text: char })
        } else {
          buffer += char
        }
      }
      flush()

      const lines = []
      let line = ''
      let lineWidth = 0
      let pendingOpening = ''
      const pushLine = () => {
        lines.push(line.replace(/[ \t\u3000]+$/u, ''))
        line = ''
        lineWidth = 0
      }
      const appendLong = (value) => {
        for (const char of Array.from(value)) {
          const width = measure(char)
          if (line !== '' && lineWidth + width > limit) pushLine()
          line += char
          lineWidth += width
        }
      }
      const addToken = (token) => {
        if (token.type === 'newline') {
          if (pendingOpening !== '') {
            line += pendingOpening
            lineWidth += measure(pendingOpening)
            pendingOpening = ''
          }
          pushLine()
          return
        }
        if (token.type === 'space') {
          if (pendingOpening !== '') {
            line += pendingOpening
            lineWidth += measure(pendingOpening)
            pendingOpening = ''
          }
          if (line === '') return
          const width = measure(' ')
          if (lineWidth + width > limit) {
            pushLine()
            return
          }
          line += ' '
          lineWidth += width
          return
        }
        if (token.type === 'opening') {
          pendingOpening += token.text
          return
        }
        let content = token.text
        if (pendingOpening !== '') {
          content = pendingOpening + content
          pendingOpening = ''
        }
        const width = measure(content)
        if (token.type === 'closing') {
          if (line === '' && lines.length > 0) {
            lines[lines.length - 1] += content
            return
          }
          line += content
          lineWidth += width
          return
        }
        if (line !== '' && lineWidth + width > limit) {
          pushLine()
          if (token.type === 'closing' && lines.length > 0) {
            lines[lines.length - 1] += content
            return
          }
        }
        if (width > limit && (line === '' || token.type === 'word' || token.type === 'cjk')) {
          if (token.type === 'word') {
            appendLong(content)
            return
          }
          if (line !== '') pushLine()
          appendLong(content)
          return
        }
        line += content
        lineWidth += width
      }
      for (const token of tokens) addToken(token)
      if (pendingOpening !== '') line += pendingOpening
      if (line !== '' || lines.length === 0) pushLine()
      return lines.length > 0 ? lines : ['']
    }

    function roundOverviewNumber(value) {
      return Math.round(value * 100) / 100
    }

    function orthogonalOverviewPath(points, radius = 8) {
      const normalized = []
      for (const point of Array.isArray(points) ? points : []) {
        if (!point) continue
        const last = normalized[normalized.length - 1]
        if (last !== undefined && last.x === point.x && last.y === point.y) continue
        normalized.push({ x: roundOverviewNumber(point.x), y: roundOverviewNumber(point.y) })
      }
      if (normalized.length < 2) return ''
      let d = `M${normalized[0].x} ${normalized[0].y}`
      for (let index = 1; index < normalized.length - 1; index += 1) {
        const previous = normalized[index - 1]
        const current = normalized[index]
        const next = normalized[index + 1]
        const inLength = Math.hypot(current.x - previous.x, current.y - previous.y)
        const outLength = Math.hypot(next.x - current.x, next.y - current.y)
        const corner = Math.min(radius, inLength / 2, outLength / 2)
        if (!(corner > 0) || (inLength === 0) || (outLength === 0)) {
          d += ` L${current.x} ${current.y}`
          continue
        }
        const inX = current.x - previous.x
        const inY = current.y - previous.y
        const outX = next.x - current.x
        const outY = next.y - current.y
        const before = {
          x: roundOverviewNumber(current.x - (inX / inLength) * corner),
          y: roundOverviewNumber(current.y - (inY / inLength) * corner),
        }
        const after = {
          x: roundOverviewNumber(current.x + (outX / outLength) * corner),
          y: roundOverviewNumber(current.y + (outY / outLength) * corner),
        }
        d += ` L${before.x} ${before.y} Q${current.x} ${current.y} ${after.x} ${after.y}`
      }
      const last = normalized[normalized.length - 1]
      d += ` L${last.x} ${last.y}`
      return d
    }

    function formatOverviewReadDate(readAt, language = 'zh') {
      if (typeof readAt !== 'string' || readAt.trim() === '') return ''
      const text = readAt.trim()
      let date = null
      const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
      if (dateOnly !== null) {
        const year = Number(dateOnly[1])
        const month = Number(dateOnly[2])
        const day = Number(dateOnly[3])
        const localDate = new Date(year, month - 1, day)
        if (localDate.getFullYear() !== year || localDate.getMonth() !== month - 1 || localDate.getDate() !== day) return ''
        date = localDate
      } else {
        date = new Date(text)
        if (Number.isNaN(date.getTime())) return ''
      }
      const pad = value => String(value).padStart(2, '0')
      const year = date.getFullYear()
      const month = pad(date.getMonth() + 1)
      const day = pad(date.getDate())
      return language === 'en' ? `${month}/${day}/${year}` : `${year}-${month}-${day}`
    }

    function buildOverviewSummary({ state, t }) {
      const parts = []
      if (state?.version === 2 && Array.isArray(state.blocks)) {
        for (const block of state.blocks) {
          if (block?.type !== 'parallel') continue
          const branches = Array.isArray(block.branches) ? block.branches : []
          const doneBranches = branches.filter(branch => branch.status === 'done'
            || (branch.counts?.total > 0 && branch.counts.done === branch.counts.total)).length
          parts.push(`${t('overview.summary.groupPrefix')}${block.title ?? ''}${t('overview.summary.groupMiddle')}${doneBranches}/${branches.length}${t('overview.summary.groupSuffix')}`)
        }
      }
      const counts = state?.counts ?? { done: 0, total: 0 }
      parts.push(`${t('overview.summary.donePrefix')}${counts.done}/${counts.total}${t('overview.summary.doneSuffix')}`)
      const stages = Array.isArray(state?.stages) ? state.stages : []
      if (counts.done === counts.total && counts.total > 0) {
        parts.push(t('overview.summary.allDone'))
      } else {
        const active = stages.filter(stage => stage.status === 'active')
        if (active.length === 0) parts.push(t('overview.summary.noActive'))
        else {
          const labels = active.map(stage => (
            typeof stage.branchTitle === 'string' && stage.branchTitle !== ''
              ? `${stage.branchTitle} / ${stage.title}`
              : stage.title
          ))
          parts.push(`${t('overview.summary.current')}${labels.join(t('list.sep'))}`)
        }
      }
      return parts.join(t('overview.summary.separator'))
    }

    function layoutOverviewNode({ t, stage, x, y, width, metrics = {}, block = null, branch = null, branchIndex = null, measureText = null }) {
      const status = stage.status === 'done' || stage.status === 'active' ? stage.status : 'pending'
      const fontSize = 13
      const lineHeight = 20
      const topPad = status === 'active' ? 28 : 12
      const bottomPad = 12
      const padX = 12
      const iconWidth = 16
      const iconGap = 8
      const textMaxWidth = Math.max(24, width - padX * 2 - iconWidth - iconGap)
      const measurement = { fontSize, fontWeight: 600, measureText }
      const lines = wrapOverviewText(stage.title, textMaxWidth, measurement)
      const height = Math.max(46, topPad + lines.length * lineHeight + bottomPad)
      const statusLabel = t(`status.${status}`)
      const groupTitle = block?.type === 'parallel' && typeof block.title === 'string' && block.title !== ''
        ? block.title
        : null
      const groupPart = groupTitle !== null ? ` · ${t('steps.parallelGroup')} ${groupTitle}` : ''
      const branchTitle = branch?.title ?? null
      const branchPart = branchTitle !== null && branchTitle !== '' ? ` · ${branchTitle}` : ''
      const ariaLabel = `${t('overview.locate')} ${stage.title} · ${statusLabel}${groupPart}${branchPart}`
      const badgeText = status === 'active' ? statusLabel : ''
      const badgeWidth = status === 'active'
        ? Math.ceil(measureOverviewText(badgeText, { fontSize: 10.5, fontWeight: 600, measureText })) + 14
        : 0
      return {
        stageId: stage.id,
        title: stage.title,
        status,
        statusLabel,
        lines,
        x,
        y,
        width,
        height,
        fontSize,
        lineHeight,
        topPad,
        bottomPad,
        padX,
        iconWidth,
        iconGap,
        iconX: x + padX + iconWidth / 2,
        iconY: y + topPad + lineHeight / 2,
        textX: x + padX + iconWidth + iconGap,
        textY: y + topPad + 14,
        badge: badgeText === ''
          ? null
          : {
            x: x + width - 8 - badgeWidth,
            y: y + 7,
            width: badgeWidth,
            height: 16,
            text: badgeText,
            textX: x + width - 8 - badgeWidth / 2,
            textY: y + 18,
          },
        ariaLabel,
        branchId: branch?.id ?? null,
        branchTitle,
        branchIndex,
        groupId: block?.id ?? null,
        groupTitle: block?.title ?? null,
        blockType: block?.type ?? 'stage',
        metrics,
      }
    }

    function buildOverviewModel({ state, snapshot = null, t, language = 'zh', measureText = null } = {}) {
      const translate = typeof t === 'function' ? t : key => key
      const stages = Array.isArray(state?.stages) ? state.stages : []
      if (state === null || state === undefined || stages.length === 0) return null
      const stageById = new Map(stages.map(stage => [stage.id, stage]))
      const blockDefs = state.version === 2 && Array.isArray(state.blocks)
        ? state.blocks
        : stages.map((stage, index) => ({ type: 'stage', id: `stage-${index}`, stageId: stage.id, title: stage.title }))
      let maxBranches = 0
      for (const block of blockDefs) {
        if (block?.type !== 'parallel') continue
        maxBranches = Math.max(maxBranches, Array.isArray(block.branches) ? block.branches.length : 0)
      }
      const canvasWidth = Math.max(
        OVERVIEW_MIN_WIDTH,
        OVERVIEW_SIDE_PADDING * 2 + OVERVIEW_MAIN_WIDTH,
        maxBranches > 0
          ? OVERVIEW_SIDE_PADDING * 2 + maxBranches * OVERVIEW_BRANCH_WIDTH + (maxBranches - 1) * OVERVIEW_COLUMN_GAP
          : 0,
      )
      const centerX = canvasWidth / 2
      const side = OVERVIEW_SIDE_PADDING
      const titleText = translate('overview.title')
      const project = typeof state.project === 'string' ? state.project.trim() : ''
      const workflowFile = typeof snapshot?.workflowFile === 'string' ? snapshot.workflowFile.trim() : ''
      const readDate = formatOverviewReadDate(snapshot?.readAt, language)
      const contextParts = []
      if (project !== '') contextParts.push(project)
      if (workflowFile !== '') contextParts.push(workflowFile)
      if (readDate !== '') contextParts.push(`${translate('overview.readAt')} ${readDate}`)
      const contextText = contextParts.join(' · ')
      const contextMaxWidth = Math.max(220, Math.min(480, canvasWidth - side * 2 - 170))
      const contextLines = contextText === ''
        ? []
        : wrapOverviewText(contextText, contextMaxWidth, { fontSize: 12, fontWeight: 400, measureText })
      const contextStyle = { fontSize: 12, lineHeight: 17, fontWeight: 400 }
      const headerHeight = Math.max(88, contextLines.length === 0 ? 0 : 34 + (contextLines.length - 1) * contextStyle.lineHeight + 16)
      const legend = []
      let legendX = side
      for (const status of ['done', 'active', 'pending']) {
        const label = translate(`status.${status}`)
        const textWidth = measureOverviewText(label, { fontSize: 12, fontWeight: 500, measureText })
        legend.push({
          status, label, x: legendX, y: 72, iconX: legendX + 7, iconY: 68, textX: legendX + 18,
          width: textWidth + 18, textWidth,
        })
        legendX += textWidth + 18 + 20
      }

      const nodes = []
      const branchLabels = []
      const connections = []
      const groups = []
      let contentBottom = headerHeight
      let cursorY = headerHeight + 8
      let prev = null
      const addConnection = (points, type, extra = {}) => {
        const d = orthogonalOverviewPath(points)
        if (d === '') return
        connections.push({
          key: `conn-${connections.length}`,
          type,
          d,
          points: points.map(point => ({ x: roundOverviewNumber(point.x), y: roundOverviewNumber(point.y) })),
          ...extra,
        })
      }

      blockDefs.forEach((block, blockIndex) => {
        if (block?.type !== 'parallel') {
          const stage = stageById.get(block?.stageId ?? block?.id)
          if (stage === undefined) return
          const top = cursorY
          const node = layoutOverviewNode({
            t: translate, stage, x: centerX - OVERVIEW_MAIN_WIDTH / 2, y: top,
            width: OVERVIEW_MAIN_WIDTH, block, measureText,
          })
          if (prev !== null) addConnection([prev, { x: centerX, y: top }], 'stage-link')
          nodes.push(node)
          contentBottom = Math.max(contentBottom, node.y + node.height)
          prev = { x: centerX, y: node.y + node.height }
          cursorY = node.y + node.height + OVERVIEW_BLOCK_GAP
          return
        }
        const branches = Array.isArray(block.branches)
          ? block.branches.filter(branch => branch !== null && branch !== undefined)
          : []
        const branchCount = Math.max(branches.length, 1)
        const totalWidth = branchCount * OVERVIEW_BRANCH_WIDTH + (branchCount - 1) * OVERVIEW_COLUMN_GAP
        const startX = (canvasWidth - totalWidth) / 2
        const busY = cursorY
        const branchX = index => startX + index * (OVERVIEW_BRANCH_WIDTH + OVERVIEW_COLUMN_GAP)
        const branchCx = index => branchX(index) + OVERVIEW_BRANCH_WIDTH / 2
        const labelY = busY + 18
        const labelLineHeight = 17
        let maxLabelLines = 1
        const labelLinesByBranch = branches.map(branch => {
          const lines = wrapOverviewText(branch.title ?? branch.id ?? '', OVERVIEW_BRANCH_WIDTH - 12, {
            fontSize: 12, fontWeight: 500, measureText,
          })
          maxLabelLines = Math.max(maxLabelLines, lines.length)
          return lines
        })
        const labelBlockHeight = maxLabelLines * labelLineHeight
        const firstCardTop = labelY + labelBlockHeight + 12
        const groupBranches = []
        let maxLastBottom = firstCardTop
        branches.forEach((branch, index) => {
          const x = branchX(index)
          const cx = branchCx(index)
          const lines = labelLinesByBranch[index] ?? [branch.title ?? branch.id ?? '']
          branchLabels.push({
            branchId: branch.id,
            groupId: block.id,
            groupTitle: block.title,
            title: branch.title ?? branch.id ?? '',
            lines,
            x,
            y: labelY,
            width: OVERVIEW_BRANCH_WIDTH,
            height: labelBlockHeight,
            backgroundX: x,
            backgroundY: labelY - 4,
            backgroundWidth: OVERVIEW_BRANCH_WIDTH,
            backgroundHeight: labelBlockHeight + 8,
            textX: cx,
            textY: labelY + 12,
            lineHeight: labelLineHeight,
            fontSize: 12,
          })
          const forkPoints = []
          if (prev !== null) forkPoints.push(prev)
          forkPoints.push({ x: centerX, y: busY })
          if (cx !== centerX) forkPoints.push({ x: cx, y: busY })
          forkPoints.push({ x: cx, y: firstCardTop })
          addConnection(forkPoints, 'fork-route', {
            groupId: block.id, branchId: branch.id,
          })
          const stageIds = Array.isArray(branch.stageIds) ? branch.stageIds : []
          let branchCursor = firstCardTop
          let branchLastBottom = firstCardTop
          let previousBottom = null
          let branchStageCount = 0
          for (const stageId of stageIds) {
            const stage = stageById.get(stageId)
            if (stage === undefined) continue
            const node = layoutOverviewNode({
              t: translate, stage, x, y: branchCursor, width: OVERVIEW_BRANCH_WIDTH,
              metrics: { branchIndex: index },
              block, branch, branchIndex: index, measureText,
            })
            if (previousBottom !== null) {
              addConnection([{ x: cx, y: previousBottom }, { x: cx, y: branchCursor }], 'branch-link', {
                groupId: block.id, branchId: branch.id,
              })
            }
            nodes.push(node)
            branchLastBottom = node.y + node.height
            previousBottom = branchLastBottom
            branchCursor = branchLastBottom + OVERVIEW_NODE_GAP
            branchStageCount += 1
          }
          maxLastBottom = Math.max(maxLastBottom, branchLastBottom)
          groupBranches.push({
            id: branch.id,
            title: branch.title ?? branch.id ?? '',
            index,
            x,
            width: OVERVIEW_BRANCH_WIDTH,
            cx,
            firstCardTop,
            lastBottom: branchLastBottom,
            stageCount: branchStageCount,
            status: branch.status ?? 'pending',
          })
        })
        const joinY = maxLastBottom + OVERVIEW_NODE_GAP
        branches.forEach((branch, index) => {
          const groupBranch = groupBranches[index]
          const joinPoints = [{ x: groupBranch.cx, y: groupBranch.lastBottom }]
          if (groupBranch.cx !== centerX) joinPoints.push({ x: groupBranch.cx, y: joinY })
          joinPoints.push({ x: centerX, y: joinY })
          addConnection(joinPoints, 'join-route', {
            groupId: block.id, branchId: branch.id,
          })
        })
        groups.push({
          id: block.id,
          title: block.title ?? '',
          type: 'parallel',
          index: blockIndex,
          status: block.status ?? 'pending',
          branchCount: branches.length,
          doneBranchCount: branches.filter(branch => branch.status === 'done').length,
          branches: groupBranches,
          busY,
          labelY,
          firstCardTop,
          joinY,
        })
        contentBottom = Math.max(contentBottom, joinY)
        prev = { x: centerX, y: joinY }
        cursorY = joinY + OVERVIEW_BLOCK_GAP
      })

      const summaryText = buildOverviewSummary({ state, t: translate })
      const summaryMaxWidth = Math.max(120, canvasWidth - side * 2)
      const summaryLines = wrapOverviewText(summaryText, summaryMaxWidth, { fontSize: 12, fontWeight: 400, measureText })
      const summaryLineHeight = 18
      const summary = {
        x: side,
        y: contentBottom + 26,
        text: summaryText,
        lines: summaryLines,
        lineHeight: summaryLineHeight,
        fontSize: 12,
        textY: contentBottom + 26 + 12,
      }
      const canvasHeight = Math.max(220, summary.y + summaryLines.length * summaryLineHeight + 18)
      return {
        language,
        canvas: { width: canvasWidth, height: canvasHeight },
        constants: {
          fontFamily: OVERVIEW_FONT_FAMILY,
          sidePadding: side,
          mainWidth: OVERVIEW_MAIN_WIDTH,
          branchWidth: OVERVIEW_BRANCH_WIDTH,
          columnGap: OVERVIEW_COLUMN_GAP,
          nodeGap: OVERVIEW_NODE_GAP,
          blockGap: OVERVIEW_BLOCK_GAP,
        },
        header: {
          height: headerHeight,
          title: { text: titleText, x: side, y: 44, fontSize: 20, fontWeight: 700 },
          legend,
        },
        context: {
          text: contextText,
          lines: contextLines,
          x: canvasWidth - side,
          y: 34,
          lineHeight: contextStyle.lineHeight,
          fontSize: contextStyle.fontSize,
          anchor: 'end',
        },
        readDate,
        nodes,
        branchLabels,
        connections,
        groups,
        summary,
      }
    }

    function xmlEscapeOverview(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')
    }

    function overviewStatusPalette(theme, status) {
      if (status === 'done') {
        return { fill: theme.doneFill, stroke: theme.doneBorder, ink: theme.doneInk, dash: '' }
      }
      if (status === 'active') {
        return {
          fill: theme.activeFill, stroke: theme.activeBorder, ink: theme.activeInk, dash: '',
          badgeFill: theme.activeBadgeFill ?? theme.activeInk,
        }
      }
      return { fill: theme.pendingFill, stroke: theme.pendingBorder, ink: theme.pendingInk, dash: '5 4' }
    }

    function overviewBadgeColors(theme, palette) {
      const fill = palette?.badgeFill ?? theme?.activeBadgeFill ?? palette?.ink ?? theme?.activeInk ?? OVERVIEW_ACTIVE_BLUE
      return { fill, text: overviewReadableTextColor(fill) }
    }

    function renderOverviewSvg(model, theme, options = {}) {
      if (model === null || model === undefined) return ''
      const width = model.canvas.width
      const height = model.canvas.height
      const titleText = options.title ?? model.header.title.text
      const parts = []
      parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${xmlEscapeOverview(titleText)}" font-family="${xmlEscapeOverview(OVERVIEW_FONT_FAMILY)}">`)
      parts.push(`<title>${xmlEscapeOverview(titleText)}</title>`)
      parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${xmlEscapeOverview(theme.background)}"/>`)
      for (const connection of model.connections) {
        parts.push(`<path d="${xmlEscapeOverview(connection.d)}" fill="none" stroke="${xmlEscapeOverview(theme.edge)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`)
      }
      parts.push(`<text x="${model.header.title.x}" y="${model.header.title.y}" font-size="${model.header.title.fontSize}" font-weight="${model.header.title.fontWeight}" fill="${xmlEscapeOverview(theme.text)}">${xmlEscapeOverview(model.header.title.text)}</text>`)
      for (const item of model.header.legend) {
        const palette = overviewStatusPalette(theme, item.status)
        if (item.status === 'done') {
          parts.push(`<path d="M${item.iconX - 5} ${item.iconY} l3 3 l6 -7" fill="none" stroke="${xmlEscapeOverview(palette.ink)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)
        } else if (item.status === 'active') {
          parts.push(`<circle cx="${item.iconX}" cy="${item.iconY}" r="4" fill="${xmlEscapeOverview(palette.ink)}"/>`)
        } else {
          parts.push(`<circle cx="${item.iconX}" cy="${item.iconY}" r="4.5" fill="none" stroke="${xmlEscapeOverview(palette.ink)}" stroke-width="1.5"/>`)
        }
        parts.push(`<text x="${item.textX}" y="${item.y}" font-size="12" font-weight="500" fill="${xmlEscapeOverview(theme.textSecondary)}">${xmlEscapeOverview(item.label)}</text>`)
      }
      if (model.context.lines.length > 0) {
        const tspans = model.context.lines.map((line, index) => `<tspan x="${model.context.x}" dy="${index === 0 ? 0 : model.context.lineHeight}">${xmlEscapeOverview(line)}</tspan>`).join('')
        parts.push(`<text x="${model.context.x}" y="${model.context.y}" font-size="${model.context.fontSize}" fill="${xmlEscapeOverview(theme.textSecondary)}" text-anchor="end">${tspans}</text>`)
      }
      for (const label of model.branchLabels) {
        parts.push(`<rect x="${label.backgroundX}" y="${label.backgroundY}" width="${label.backgroundWidth}" height="${label.backgroundHeight}" rx="4" fill="${xmlEscapeOverview(theme.background)}"/>`)
        const tspans = label.lines.map((line, index) => `<tspan x="${label.textX}" dy="${index === 0 ? 0 : label.lineHeight}">${xmlEscapeOverview(line)}</tspan>`).join('')
        parts.push(`<text x="${label.textX}" y="${label.textY}" font-size="${label.fontSize}" font-weight="500" fill="${xmlEscapeOverview(theme.textSecondary)}" text-anchor="middle">${tspans}</text>`)
      }
      for (const node of model.nodes) {
        const palette = overviewStatusPalette(theme, node.status)
        const dash = palette.dash === '' ? '' : ` stroke-dasharray="${palette.dash}"`
        parts.push(`<g data-wf-map-stage="${xmlEscapeOverview(node.stageId)}" data-wf-node-status="${node.status}">`)
        parts.push(`<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="8" fill="${xmlEscapeOverview(palette.fill)}" stroke="${xmlEscapeOverview(palette.stroke)}" stroke-width="1.5"${dash}/>`)
        if (node.status === 'done') {
          parts.push(`<path d="M${node.iconX - 5} ${node.iconY} l3 3 l6 -7" fill="none" stroke="${xmlEscapeOverview(palette.ink)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)
        } else if (node.status === 'active') {
          parts.push(`<circle cx="${node.iconX}" cy="${node.iconY}" r="4" fill="${xmlEscapeOverview(palette.ink)}"/>`)
        } else {
          parts.push(`<circle cx="${node.iconX}" cy="${node.iconY}" r="4.5" fill="none" stroke="${xmlEscapeOverview(palette.ink)}" stroke-width="1.5"/>`)
        }
        if (node.badge !== null) {
          const badge = overviewBadgeColors(theme, palette)
          parts.push(`<rect x="${node.badge.x}" y="${node.badge.y}" width="${node.badge.width}" height="${node.badge.height}" rx="8" fill="${xmlEscapeOverview(badge.fill)}"/>`)
          parts.push(`<text x="${node.badge.textX}" y="${node.badge.textY}" font-size="10.5" font-weight="600" fill="${xmlEscapeOverview(badge.text)}" text-anchor="middle">${xmlEscapeOverview(node.badge.text)}</text>`)
        }
        const textFill = node.status === 'pending' ? theme.textSecondary : theme.text
        const tspans = node.lines.map((line, index) => `<tspan x="${node.textX}" dy="${index === 0 ? 0 : node.lineHeight}">${xmlEscapeOverview(line)}</tspan>`).join('')
        parts.push(`<text x="${node.textX}" y="${node.textY}" font-size="${node.fontSize}" font-weight="${node.status === 'pending' ? 500 : 600}" fill="${xmlEscapeOverview(textFill)}">${tspans}</text>`)
        parts.push('</g>')
      }
      const summaryTspans = model.summary.lines.map((line, index) => `<tspan x="${model.summary.x}" dy="${index === 0 ? 0 : model.summary.lineHeight}">${xmlEscapeOverview(line)}</tspan>`).join('')
      parts.push(`<text x="${model.summary.x}" y="${model.summary.textY}" font-size="${model.summary.fontSize}" fill="${xmlEscapeOverview(theme.textSecondary)}">${summaryTspans}</text>`)
      parts.push('</svg>')
      return parts.join('')
    }

    function sanitizeOverviewFilenamePart(value) {
      let text = String(value ?? '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .replace(/[<>:"/\\|?*]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[. ]+|[. ]+$/g, '')
      const chars = Array.from(text)
      if (chars.length > 60) {
        text = chars.slice(0, 60).join('').replace(/^[. ]+|[. ]+$/g, '')
      }
      return text === '' ? 'workflow' : text
    }

    function formatOverviewFilenameTime(date) {
      const value = date instanceof Date ? date : new Date(date)
      const valid = Number.isNaN(value.getTime()) ? new Date() : value
      const pad = number => String(number).padStart(2, '0')
      return `${valid.getFullYear()}${pad(valid.getMonth() + 1)}${pad(valid.getDate())}-${pad(valid.getHours())}${pad(valid.getMinutes())}`
    }

    function buildOverviewFilename(project, format, date = new Date()) {
      const extension = format === 'svg' ? 'svg' : 'png'
      return `workflow-overview-${sanitizeOverviewFilenamePart(project)}-${formatOverviewFilenameTime(date)}.${extension}`
    }

    function overviewZoomPercent(zoom) {
      return `${Math.round(zoom * 100)}%`
    }

    function adjustOverviewZoom(current, delta) {
      const base = Number.isFinite(current) ? current : 1
      const next = Math.round((base + delta) * 100) / 100
      return Math.min(OVERVIEW_ZOOM_MAX, Math.max(OVERVIEW_ZOOM_MIN, next))
    }

    function fitOverviewZoom(canvasWidth, availableWidth) {
      const width = Number(canvasWidth)
      const available = Number(availableWidth)
      if (!(width > 0) || !(available > 0)) return 1
      return Math.min(OVERVIEW_ZOOM_MAX, Math.max(OVERVIEW_ZOOM_MIN, Math.round((available / width) * 100) / 100))
    }

    function initialOverviewZoom(canvasWidth, availableWidth) {
      const width = Number(canvasWidth)
      const available = Number(availableWidth)
      if (!(width > 0) || !(available > 0)) return 1
      if (available >= width) return 1
      const fit = available / width
      if (fit >= OVERVIEW_READABLE_ZOOM) return Math.min(OVERVIEW_ZOOM_MAX, Math.max(OVERVIEW_ZOOM_MIN, Math.round(fit * 100) / 100))
      return 1
    }

    function isOverviewAbortError(error) {
      return error !== null && error !== undefined && error.name === 'AbortError'
    }

    function resolveOverviewSaveFilePicker(env = {}) {
      const win = env.window ?? (typeof window !== 'undefined' ? window : null)
      if (win !== null && win !== undefined && typeof win.showSaveFilePicker === 'function') {
        return options => win.showSaveFilePicker(options)
      }
      if (typeof env.showSaveFilePicker === 'function') return options => env.showSaveFilePicker(options)
      return null
    }

    function overviewSavePickerOptions(filename, format) {
      const svg = format === 'svg'
      return {
        suggestedName: filename,
        types: [{
          description: svg ? 'SVG image' : 'PNG image',
          accept: svg ? { 'image/svg+xml': ['.svg'] } : { 'image/png': ['.png'] },
        }],
      }
    }

    async function writeOverviewBlobToFile(handle, blob) {
      if (handle === null || handle === undefined || typeof handle.createWritable !== 'function') {
        throw new Error('Could not open the selected file for writing')
      }
      const writable = await handle.createWritable()
      if (writable === null || writable === undefined || typeof writable.write !== 'function') {
        throw new Error('Could not write the selected file')
      }
      try {
        await writable.write(blob)
        if (typeof writable.close !== 'function') throw new Error('Could not finish writing the selected file')
        await writable.close()
      } catch (error) {
        if (typeof writable.abort === 'function') {
          try { await writable.abort() } catch { /* best-effort cleanup */ }
        }
        throw error
      }
    }

    function triggerOverviewDownload(blob, filename, env = {}) {
      const doc = env.document ?? (typeof document !== 'undefined' ? document : null)
      if (doc === null || typeof doc.createElement !== 'function') {
        throw new Error('Download is unavailable in this environment')
      }
      const link = doc.createElement('a')
      const urlApi = env.URL ?? (typeof URL !== 'undefined' ? URL : null)
      if (urlApi === null || typeof urlApi.createObjectURL !== 'function') {
        throw new Error('Object URLs are unavailable in this environment')
      }
      const objectUrl = urlApi.createObjectURL(blob)
      const removeLink = () => {
        if (link.parentNode !== null && link.parentNode !== undefined) {
          try { link.parentNode.removeChild(link) } catch { /* best-effort cleanup */ }
        }
      }
      const revokeObjectUrl = () => {
        if (typeof urlApi.revokeObjectURL === 'function') {
          try { urlApi.revokeObjectURL(objectUrl) } catch { /* best-effort cleanup */ }
        }
      }
      let clicked = false
      try {
        link.href = objectUrl
        link.download = filename
        link.rel = 'noopener'
        link.style.display = 'none'
        doc.body?.appendChild?.(link)
        if (typeof link.click !== 'function') throw new Error('Download is unavailable in this environment')
        link.click()
        clicked = true
      } finally {
        removeLink()
        if (!clicked) {
          revokeObjectUrl()
        } else {
          const schedule = typeof env.setTimeout === 'function'
            ? env.setTimeout
            : (typeof setTimeout === 'function' ? setTimeout : null)
          if (schedule !== null) {
            try {
              const timer = schedule(revokeObjectUrl, OVERVIEW_DOWNLOAD_CLEANUP_MS)
              if (timer !== null && timer !== undefined && typeof timer.unref === 'function') timer.unref()
            } catch { /* keep the object URL alive rather than interrupting the download */ }
          }
        }
      }
    }

    async function rasterizeOverviewSvgToPng(svg, width, height, env = {}) {
      const doc = env.document ?? (typeof document !== 'undefined' ? document : null)
      const BlobCtor = env.Blob ?? (typeof Blob !== 'undefined' ? Blob : null)
      const ImageCtor = env.Image ?? (typeof Image !== 'undefined' ? Image : null)
      const urlApi = env.URL ?? (typeof URL !== 'undefined' ? URL : null)
      if (doc === null || typeof doc.createElement !== 'function') throw new Error('Canvas is unavailable in this environment')
      if (typeof BlobCtor !== 'function') throw new Error('Blob is unavailable in this environment')
      if (typeof ImageCtor !== 'function') throw new Error('Image decoding is unavailable in this environment')
      if (urlApi === null || typeof urlApi.createObjectURL !== 'function') throw new Error('Object URLs are unavailable in this environment')
      const svgBlob = new BlobCtor([svg], { type: 'image/svg+xml;charset=utf-8' })
      const objectUrl = urlApi.createObjectURL(svgBlob)
      try {
        const image = new ImageCtor()
        await new Promise((resolve, reject) => {
          image.onload = () => resolve()
          image.onerror = () => reject(new Error('Could not decode the overview SVG'))
          image.src = objectUrl
        })
        const canvas = doc.createElement('canvas')
        canvas.width = width
        canvas.height = height
        if (canvas.width !== width || canvas.height !== height) {
          throw new Error('Canvas dimensions are unsupported in this environment')
        }
        const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null
        if (context === null || context === undefined) throw new Error('2D canvas is unavailable')
        context.drawImage(image, 0, 0, width, height)
        if (typeof canvas.toBlob !== 'function') throw new Error('PNG encoding is unavailable')
        return await new Promise((resolve, reject) => {
          canvas.toBlob(blob => {
            if (blob === null || blob === undefined) reject(new Error('Could not encode the PNG'))
            else resolve(blob)
          }, 'image/png')
        })
      } finally {
        if (typeof urlApi.revokeObjectURL === 'function') {
          try { urlApi.revokeObjectURL(objectUrl) } catch { /* best-effort cleanup */ }
        }
      }
    }

    async function exportOverviewFile(options = {}) {
      const format = options.format === 'svg' ? 'svg' : options.format === 'png' ? 'png' : null
      if (format === null) throw new Error('Unsupported export format')
      const filename = buildOverviewFilename(
        options.project ?? options.state?.project ?? 'workflow', format, options.date ?? new Date(),
      )
      const env = options.env ?? {}
      const BlobCtor = env.Blob ?? (typeof Blob !== 'undefined' ? Blob : null)
      if (typeof BlobCtor !== 'function') throw new Error('Blob is unavailable in this environment')
      const customDownload = typeof options.download === 'function'
      const picker = customDownload ? null : resolveOverviewSaveFilePicker(env)
      let fileHandle = null
      if (picker !== null) {
        let pickerPromise
        try {
          // Invoke synchronously while the click activation is still valid, before any async PNG work.
          pickerPromise = picker(overviewSavePickerOptions(filename, format))
        } catch (error) {
          if (isOverviewAbortError(error)) return { format, filename, canceled: true }
          throw error
        }
        try {
          fileHandle = await pickerPromise
        } catch (error) {
          if (isOverviewAbortError(error)) return { format, filename, canceled: true }
          throw error
        }
        if (fileHandle === null || fileHandle === undefined) return { format, filename, canceled: true }
      }
      const model = options.model ?? buildOverviewModel({
        state: options.state, snapshot: options.snapshot, t: options.t,
        language: options.language, measureText: options.measureText,
      })
      if (model === null) throw new Error('No workflow data to export')
      const theme = options.theme ?? resolveOverviewTheme(options.rootElement, options.themeOptions)
      if (theme === null || typeof theme !== 'object') throw new Error('Could not resolve export colors')
      const svg = renderOverviewSvg(model, theme, { title: options.title ?? model.header.title.text })
      let blob
      if (format === 'svg') {
        blob = new BlobCtor([svg], { type: 'image/svg+xml;charset=utf-8' })
      } else {
        blob = await rasterizeOverviewSvgToPng(svg, model.canvas.width, model.canvas.height, env)
      }
      if (fileHandle !== null) {
        await writeOverviewBlobToFile(fileHandle, blob)
      } else if (customDownload) {
        options.download(blob, filename, format)
      } else {
        triggerOverviewDownload(blob, filename, env)
      }
      return { format, filename, width: model.canvas.width, height: model.canvas.height, svg }
    }

    function OverviewStatusIcon({ status, x, y, theme }) {
      const palette = overviewStatusPalette(theme, status)
      if (status === 'done') {
        return h('path', {
          d: `M${x - 5} ${y} l3 3 l6 -7`, fill: 'none', stroke: palette.ink,
          strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
        })
      }
      if (status === 'active') {
        return h('circle', { cx: x, cy: y, r: 4, fill: palette.ink, 'aria-hidden': true })
      }
      return h('circle', { cx: x, cy: y, r: 4.5, fill: 'none', stroke: palette.ink, strokeWidth: 1.5, 'aria-hidden': true })
    }

    function OverviewDiagram({ t, model, theme, selectedId = null, onSelectStage, width, height }) {
      if (model === null || model === undefined) return null
      const nodesByGroup = new Map()
      for (const label of model.branchLabels) {
        if (!nodesByGroup.has(label.groupId)) nodesByGroup.set(label.groupId, [])
        nodesByGroup.get(label.groupId).push(label)
      }
      const activate = (stageId, event) => {
        event?.preventDefault?.()
        event?.stopPropagation?.()
        onSelectStage?.(stageId)
      }
      return h('svg', {
        className: 'dsh-wft-overview-svg', viewBox: `0 0 ${model.canvas.width} ${model.canvas.height}`,
        width: width ?? model.canvas.width, height: height ?? model.canvas.height,
        role: 'group', 'aria-label': t('overview.title'), 'data-wf-map': '',
        style: { fontFamily: OVERVIEW_FONT_FAMILY },
      },
      h('rect', {
        x: 0, y: 0, width: model.canvas.width, height: model.canvas.height,
        fill: theme.background, 'data-wf-overview-background': '',
      }),
      h('g', { 'aria-hidden': true, 'data-wf-overview-connections': '' },
        ...model.connections.map(connection => h('path', {
          key: connection.key, d: connection.d, fill: 'none', stroke: theme.edge,
          strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
          'data-wf-connection': connection.type,
        }))),
      h('text', {
        x: model.header.title.x, y: model.header.title.y, fontSize: model.header.title.fontSize,
        fontWeight: model.header.title.fontWeight, fill: theme.text, 'data-wf-overview-title': '',
      }, model.header.title.text),
      h('g', { 'data-wf-overview-legend': '' },
        ...model.header.legend.map(item => h('g', { key: item.status, 'data-wf-legend': item.status },
          h(OverviewStatusIcon, { status: item.status, x: item.iconX, y: item.iconY, theme }),
          h('text', {
            x: item.textX, y: item.y, fontSize: 12, fontWeight: 500,
            fill: theme.textSecondary, 'data-wf-legend-label': item.status,
          }, item.label)))),
      model.context.lines.length > 0
        ? h('text', {
          x: model.context.x, y: model.context.y, fontSize: model.context.fontSize,
          fill: theme.textSecondary, textAnchor: 'end', 'data-wf-overview-context': '',
        }, ...model.context.lines.map((line, index) => h('tspan', {
          key: index, x: model.context.x, dy: index === 0 ? 0 : model.context.lineHeight,
        }, line)))
        : null,
      h('g', { 'data-wf-overview-branch-labels': '' },
        ...model.groups.filter(group => group.type === 'parallel').map(group => h('g', {
          key: group.id, 'data-wf-map-parallel': group.id,
        }, ...(nodesByGroup.get(group.id) ?? []).map(label => h('g', {
          key: label.branchId, 'data-wf-map-branch': label.branchId,
        },
        h('rect', {
          x: label.backgroundX, y: label.backgroundY, width: label.backgroundWidth,
          height: label.backgroundHeight, rx: 4, fill: theme.background,
        }),
        h('text', {
          x: label.textX, y: label.textY, fontSize: label.fontSize, fontWeight: 500,
          fill: theme.textSecondary, textAnchor: 'middle',
        }, ...label.lines.map((line, index) => h('tspan', {
          key: index, x: label.textX, dy: index === 0 ? 0 : label.lineHeight,
        }, line)))))))),
      h('g', { 'data-wf-overview-nodes': '' },
        ...model.nodes.map(node => {
          const palette = overviewStatusPalette(theme, node.status)
          const selected = node.stageId === selectedId
          return h('g', {
            key: node.stageId, className: 'dsh-wft-ov-node', role: 'button', tabIndex: 0,
            'aria-label': node.ariaLabel, 'aria-pressed': selected ? 'true' : 'false',
            onClick: event => activate(node.stageId, event),
            onKeyDown: event => {
              if (event?.key === 'Enter' || event?.key === ' ' || event?.key === 'Space' || event?.key === 'Spacebar') {
                activate(node.stageId, event)
              }
            },
            'data-wf-map-stage': node.stageId, 'data-wf-node-status': node.status,
            'data-wf-overview-node': node.stageId,
          },
          selected
            ? h('rect', {
              className: 'dsh-wft-ov-focus', x: node.x - 3, y: node.y - 3,
              width: node.width + 6, height: node.height + 6, rx: 11, fill: 'none',
              stroke: theme.activeInk, strokeWidth: 2, 'data-wf-overview-selected': 'true',
            })
            : null,
          h('rect', {
            className: 'dsh-wft-ov-card', x: node.x, y: node.y, width: node.width, height: node.height,
            rx: 8, fill: palette.fill, stroke: palette.stroke, strokeWidth: 1.5,
            strokeDasharray: palette.dash === '' ? undefined : palette.dash,
          }),
          h(OverviewStatusIcon, { status: node.status, x: node.iconX, y: node.iconY, theme }),
          node.badge !== null
            ? (() => {
              const badge = overviewBadgeColors(theme, palette)
              return h('g', { 'aria-hidden': true },
                h('rect', {
                  x: node.badge.x, y: node.badge.y, width: node.badge.width, height: node.badge.height,
                  rx: 8, fill: badge.fill,
                }),
                h('text', {
                  x: node.badge.textX, y: node.badge.textY, fontSize: 10.5, fontWeight: 600,
                  fill: badge.text, textAnchor: 'middle',
                }, node.badge.text))
            })()
            : null,
          h('text', {
            x: node.textX, y: node.textY, fontSize: node.fontSize,
            fontWeight: node.status === 'pending' ? 500 : 600,
            fill: node.status === 'pending' ? theme.textSecondary : theme.text,
          }, ...node.lines.map((line, index) => h('tspan', {
            key: index, x: node.textX, dy: index === 0 ? 0 : node.lineHeight,
          }, line))))
        })),
      h('text', {
        x: model.summary.x, y: model.summary.textY, fontSize: model.summary.fontSize,
        fill: theme.textSecondary, 'data-wf-overview-summary': '',
      }, ...model.summary.lines.map((line, index) => h('tspan', {
        key: index, x: model.summary.x, dy: index === 0 ? 0 : model.summary.lineHeight,
      }, line))))
    }

    function OverviewMap({ t, state, snapshot = null, language = 'zh', selectedId = null, onSelectStage, measureText = null }) {
      const model = buildOverviewModel({ state, snapshot, t, language, measureText })
      if (model === null) return null
      return h(OverviewDiagram, {
        t, model, theme: overviewCssTheme(), selectedId, onSelectStage,
      })
    }

    function OverviewPreviewMap({ t, state, selectedId = null, onSelectStage }) {
      if (state === null || state === undefined || !Array.isArray(state.stages)) return null
      const stageById = new Map(state.stages.map(stage => [stage.id, stage]))
      const blocks = state.version === 2 && Array.isArray(state.blocks)
        ? state.blocks
        : state.stages.map(stage => ({ type: 'stage', stageId: stage.id }))
      const node = (stage, key = stage.id) => h('button', {
        key, type: 'button',
        className: `dsh-wft-map-node is-${stage.status}${stage.id === selectedId ? ' is-selected' : ''}`,
        onClick: () => onSelectStage?.(stage.id),
        title: t('overview.locate'), 'aria-label': `${t('overview.locate')} ${stage.title}`,
        'aria-pressed': stage.id === selectedId ? 'true' : 'false',
        'data-wf-map-stage': stage.id, 'data-wf-node-status': stage.status,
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
        className: 'dsh-wft-map', 'data-wf-map': '', 'data-wf-overview-preview': '',
        role: 'group', 'aria-label': t('overview.title'),
      }, elements)
    }

    function OverviewOverlay({
      t, state, snapshot = null, language = 'zh', selectedId = null,
      onSelectStage, onClose, closeButtonRef, panelRef, exportDate = null,
    }) {
      const [zoom, setZoom] = useState(1)
      const [exportFormat, setExportFormat] = useState('png')
      const [exporting, setExporting] = useState(false)
      const [exportError, setExportError] = useState('')
      const [fontEpoch, setFontEpoch] = useState(0)
      const dialogRef = useRef(null)
      const scrollRef = useRef(null)
      const localCloseRef = useRef(null)
      const localPanelRef = useRef(null)
      const model = buildOverviewModel({ state, snapshot, t, language })
      const resolvedCloseRef = closeButtonRef ?? localCloseRef
      const resolvedPanelRef = panelRef ?? localPanelRef

      useEffect(() => {
        const dialog = dialogRef.current
        let openedModal = false
        if (dialog !== null && dialog !== undefined) {
          if (typeof dialog.showModal === 'function') {
            try {
              if (dialog.open !== true) dialog.showModal()
              openedModal = true
            } catch {
              dialog.setAttribute?.('open', '')
              dialog.setAttribute?.('data-wf-overview-fallback', 'true')
            }
          } else {
            dialog.setAttribute?.('open', '')
            dialog.setAttribute?.('data-wf-overview-fallback', 'true')
          }
        }
        const target = resolvedCloseRef.current
        if (target !== null && target !== undefined && typeof target.focus === 'function') target.focus()
        return () => {
          if (openedModal && dialog !== null && dialog !== undefined
            && dialog.open === true && typeof dialog.close === 'function') {
            try { dialog.close() } catch { /* best-effort cleanup */ }
          }
        }
      }, [])

      useEffect(() => {
        const container = scrollRef.current
        if (container === null || container === undefined || model === null) return
        const available = typeof container.clientWidth === 'number' ? container.clientWidth : 0
        if (available > 0) setZoom(initialOverviewZoom(model.canvas.width, Math.max(0, available - 20)))
      }, [model === null ? 0 : model.canvas.width])

      useEffect(() => {
        if (typeof document === 'undefined' || document.fonts === undefined) return undefined
        let cancelled = false
        const ready = document.fonts.ready
        if (ready !== null && ready !== undefined && typeof ready.then === 'function') {
          ready.then(() => { if (!cancelled) setFontEpoch(value => value + 1) }).catch(() => {})
        }
        return () => { cancelled = true }
      }, [])

      if (model === null) return null

      const focusableSelector = 'button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex="0"]'
      const onPanelKeyDown = (event) => {
        if (event?.key === 'Escape') {
          event.preventDefault?.()
          event.stopPropagation?.()
          onClose?.()
          return
        }
        if (event?.key !== 'Tab') return
        const panel = resolvedPanelRef.current
        if (panel === null || panel === undefined || typeof panel.querySelectorAll !== 'function') return
        const focusables = Array.from(panel.querySelectorAll(focusableSelector))
        if (focusables.length === 0) {
          event.preventDefault?.()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = typeof document !== 'undefined' ? document.activeElement : null
        if (event.shiftKey === true) {
          if (active === first || active === panel || !focusables.includes(active)) {
            event.preventDefault?.()
            last.focus?.()
          }
        } else if (active === last || !focusables.includes(active)) {
          event.preventDefault?.()
          first.focus?.()
        }
      }

      const onExport = async () => {
        if (exporting) return
        setExporting(true)
        setExportError('')
        try {
          await exportOverviewFile({
            format: exportFormat, state, snapshot, t, language,
            rootElement: resolvedPanelRef.current,
            project: state?.project, date: exportDate ?? new Date(),
          })
        } catch (error) {
          if (!isOverviewAbortError(error)) {
            setExportError(`${t('overview.exportFailed')}${error instanceof Error ? error.message : String(error)}`)
          }
        } finally {
          setExporting(false)
        }
      }

      const zoomValue = adjustOverviewZoom(zoom, 0)
      const fitZoom = () => {
        const container = scrollRef.current
        const available = container !== null && container !== undefined && typeof container.clientWidth === 'number'
          ? Math.max(0, container.clientWidth - 20)
          : 0
        setZoom(fitOverviewZoom(model.canvas.width, available))
      }
      return h('dialog', {
        ref: dialogRef, id: 'dsh-wft-overview-dialog', className: 'dsh-wft-overview-dialog',
        role: 'dialog', 'aria-modal': 'true', 'aria-label': t('overview.title'),
        'data-wf-overview-dialog': '', 'data-font-epoch': String(fontEpoch),
        onCancel: event => { event.preventDefault?.(); onClose?.() },
      },
      h('div', {
        className: 'dsh-wft-overview-mask', 'data-wf-overview-mask': '',
        onClick: event => { if (event?.target === event?.currentTarget) onClose?.() },
      }),
      h('div', {
        ref: resolvedPanelRef, className: 'dsh-wft-overview-panel', tabIndex: -1,
        onKeyDown: onPanelKeyDown, 'data-wf-overview-panel': '',
      },
      h('div', { className: 'dsh-wft-overview-toolbar', 'data-wf-overview-toolbar': '' },
        exportError !== '' ? h('span', { className: 'dsh-wft-overview-export-error', role: 'alert', 'data-wf-overview-export-error': '' }, exportError) : null,
        h('div', { className: 'dsh-wft-overview-toolbar-group', 'data-wf-overview-zoom-controls': '' },
          h('button', {
            type: 'button', className: 'dsh-wft-overview-toolbar-btn', onClick: () => setZoom(previous => adjustOverviewZoom(previous, -OVERVIEW_ZOOM_STEP)),
            disabled: zoomValue <= OVERVIEW_ZOOM_MIN, 'aria-label': t('overview.zoomOut'), title: t('overview.zoomOut'),
            'data-wf-overview-zoom-out': '',
          }, '−'),
          h('span', { className: 'dsh-wft-overview-zoom-value', 'data-wf-overview-zoom-value': '' }, overviewZoomPercent(zoomValue)),
          h('button', {
            type: 'button', className: 'dsh-wft-overview-toolbar-btn', onClick: () => setZoom(previous => adjustOverviewZoom(previous, OVERVIEW_ZOOM_STEP)),
            disabled: zoomValue >= OVERVIEW_ZOOM_MAX, 'aria-label': t('overview.zoomIn'), title: t('overview.zoomIn'),
            'data-wf-overview-zoom-in': '',
          }, '+'),
          h('button', {
            type: 'button', className: 'dsh-wft-overview-toolbar-btn', onClick: fitZoom,
            'data-wf-overview-zoom-fit': '',
          }, t('overview.zoomFit')),
          h('button', {
            type: 'button', className: 'dsh-wft-overview-toolbar-btn', onClick: () => setZoom(1),
            'data-wf-overview-zoom-reset': '',
          }, t('overview.zoomReset'))),
        h('div', { className: 'dsh-wft-overview-toolbar-group', 'data-wf-overview-export-controls': '' },
          h('select', {
            className: 'dsh-wft-overview-export-select', value: exportFormat,
            'aria-label': t('overview.exportFormat'), title: t('overview.exportFormat'),
            disabled: exporting, onChange: event => setExportFormat(event.target.value === 'svg' ? 'svg' : 'png'),
            'data-wf-overview-export-format': '',
          },
          h('option', { value: 'png' }, t('overview.exportPng')),
          h('option', { value: 'svg' }, t('overview.exportSvg'))),
          h('button', {
            type: 'button', className: 'dsh-wft-overview-toolbar-btn dsh-wft-overview-toolbar-btn-primary',
            onClick: () => { void onExport() }, disabled: exporting,
            'data-wf-overview-export': '', 'data-wf-overview-export-state': exporting ? 'busy' : 'idle',
          }, t(exporting ? 'overview.exporting' : 'overview.export'))),
        h('button', {
          type: 'button', ref: resolvedCloseRef, className: 'dsh-wft-overview-toolbar-btn',
          onClick: onClose, 'aria-label': t('overview.close'), title: t('overview.close'),
          'data-wf-overview-close': '',
        }, '×')),
      h('div', {
        ref: scrollRef, className: 'dsh-wft-overview-scroll', 'data-wf-overview-scroll': '',
      },
      h(OverviewDiagram, {
        t, model, theme: overviewCssTheme(), selectedId, onSelectStage,
        width: Math.round(model.canvas.width * zoomValue),
        height: Math.round(model.canvas.height * zoomValue),
      }))))
    }

    function promptTemplateSourceText(t, meta) {
      const rawKind = meta && typeof meta === 'object' ? meta.kind : undefined
      const kind = rawKind === 'workflow' || rawKind === 'project' || rawKind === 'config' || rawKind === 'builtin'
        ? rawKind
        : 'unknown'
      if (kind === 'unknown') return `${t('promptTemplate.source')}${t('promptTemplate.kind.unknown')}`
      let text = `${t('promptTemplate.source')}${t(`promptTemplate.kind.${kind}`)}`
      if (kind !== 'builtin' && typeof meta?.path === 'string' && meta.path !== '') {
        text += ` ${meta.path}`
      }
      const reason = typeof meta?.fallbackReason === 'string' ? meta.fallbackReason : ''
      if (kind === 'builtin' && reason !== '') {
        const reasonKey = `promptTemplate.reason.${reason}`
        const translated = t(reasonKey)
        const reasonText = translated === reasonKey ? reason : translated
        text += `${t('promptTemplate.fallback')}${reasonText}`
        if (typeof meta?.attemptedPath === 'string' && meta.attemptedPath !== '') {
          text += `${t('promptTemplate.fallbackUnused')}${meta.attemptedPath}`
        }
        text += t('promptTemplate.fallbackEnd')
      }
      return text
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
      const templateMeta = snapshot?.promptTemplates?.[mode]
      const templateKind = templateMeta?.kind === 'workflow' || templateMeta?.kind === 'project' || templateMeta?.kind === 'config'
        ? templateMeta.kind
        : templateMeta?.kind === 'builtin'
          ? 'builtin'
          : 'unknown'
      const templatePath = templateKind !== 'unknown' && typeof templateMeta?.path === 'string'
        ? templateMeta.path
        : ''
      const templateFallback = templateKind === 'builtin' && typeof templateMeta?.fallbackReason === 'string'
        ? templateMeta.fallbackReason
        : ''
      const templateSource = promptTemplateSourceText(t, templateMeta)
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
      h('div', {
        className: 'dsh-wft-prompt-template',
        'data-wf-prompt-template-source': '',
        'data-wf-prompt-template-kind': templateKind,
        'data-wf-prompt-template-path': templatePath,
        'data-wf-prompt-template-fallback': templateFallback,
      }, templateSource),
      h('pre', {
        className: 'dsh-wft-prompt dsh-wft-prompt-fill', tabIndex: 0, 'data-wf-prompt': '',
        'data-wf-search-text': '',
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
              h('span', { className: 'dsh-wft-parallel-title', 'data-wf-search-text': '' }, block.title),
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
              h('span', { className: 'dsh-wft-branch-title', 'data-wf-search-text': '' }, branch.title),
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
          ? h('ul', null, notes.map((note, index) => h('li', {
            key: `${index}:${note}`, 'data-wf-search-text': '',
          }, note)))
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
      const [overviewMode, setOverviewMode] = useState('closed')
      const [searchOpen, setSearchOpen] = useState(false)
      const [searchComposing, setSearchComposing] = useState(false)
      const [searchState, setSearchState] = useState(() => createSearchState())
      const [searchHighlightSet] = useState(() => createSearchHighlightSet())
      const searchButtonRef = useRef(null)
      const searchInputRef = useRef(null)
      const searchMatchesRef = useRef({ view: null, query: '', kind: null, items: [], text: null })
      const searchComposingRef = useRef(false)
      const focusSearchOnOpenRef = useRef(false)
      const requestId = useRef(0)
      const rootRef = useRef(null)
      const overviewButtonRef = useRef(null)
      const overviewSkipFocusRestoreRef = useRef(false)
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
      const overviewPreviewOpen = overviewMode === 'preview'
      const overviewExpandedOpen = overviewMode === 'expanded'
      const focusOverviewButton = useCallback(() => {
        const button = overviewButtonRef.current
        if (button !== null && button !== undefined && typeof button.focus === 'function') {
          button.focus()
        }
      }, [])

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
        setOverviewMode('closed')
        overviewSkipFocusRestoreRef.current = false
        setSearchOpen(false)
        setSearchComposing(false)
        setSearchState(createSearchState())
        searchComposingRef.current = false
        focusSearchOnOpenRef.current = false
        clearSearchHighlights(searchHighlightSet)
        searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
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

      // Lock the underlying workflow scroll while the expanded overview overlay
      // is open and restore both the scroll offset and focus when it closes.
      useEffect(() => {
        if (!overviewExpandedOpen) return undefined
        const root = rootRef.current
        const doc = typeof document !== 'undefined' ? document : null
        const scrollTop = root !== null && root !== undefined && typeof root.scrollTop === 'number'
          ? root.scrollTop
          : 0
        const previousRootOverflow = root?.style?.overflow ?? ''
        const previousBodyOverflow = doc?.body?.style?.overflow ?? ''
        if (root?.style !== undefined) root.style.overflow = 'hidden'
        if (doc?.body?.style !== undefined) doc.body.style.overflow = 'hidden'
        return () => {
          if (root?.style !== undefined) root.style.overflow = previousRootOverflow
          if (doc?.body?.style !== undefined) doc.body.style.overflow = previousBodyOverflow
          if (root !== null && root !== undefined && typeof root.scrollTop === 'number') {
            root.scrollTop = scrollTop
          }
          const shouldRestoreFocus = overviewSkipFocusRestoreRef.current !== true
          overviewSkipFocusRestoreRef.current = false
          if (!shouldRestoreFocus) return
          const button = overviewButtonRef.current
          if (button !== null && button !== undefined && typeof button.focus === 'function') {
            button.focus()
          }
        }
      }, [overviewExpandedOpen])

      useEffect(() => {
        if (!overviewPreviewOpen || typeof document === 'undefined') return undefined
        const onPointerDown = (event) => {
          const target = event?.target
          if (target !== null && target !== undefined && typeof target.closest === 'function'
            && (target.closest('[data-wf-overview-toggle]') !== null
              || target.closest('[data-wf-overview-popover]') !== null)) return
          setOverviewMode(previous => previous === 'preview' ? 'closed' : previous)
        }
        const onKeyDown = (event) => {
          if (event?.key !== 'Escape' || event?.defaultPrevented === true) return
          const target = event?.target
          if (target !== null && target !== undefined && typeof target.closest === 'function'
            && target.closest('[data-wf-search-input]') !== null) return
          setOverviewMode(previous => previous === 'preview' ? 'closed' : previous)
          focusOverviewButton()
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [focusOverviewButton, overviewPreviewOpen])

      useEffect(() => {
        if (overviewMode !== 'closed' && (snapshot?.state === null || snapshot?.state === undefined)) {
          setOverviewMode('closed')
        }
      }, [overviewMode, snapshot?.state])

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
        setSearchState(previous => updateSearchViewState(previous, view, { alignOnSearch: false }))
        searchComposingRef.current = false
        setSearchComposing(false)
        clearSearchHighlights(searchHighlightSet)
        searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
        setOverviewMode('closed')
        setView(nextView)
        setMessage(null)
      }, [searchHighlightSet, view])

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
      const searchViewState = searchState[view]
      const searchQuery = searchViewState.query
      const searchHighlightsAvailable = searchHighlightsSupported()
      const shouldShowSearchPreview = searchPreviewRequired(view, searchHighlightsAvailable)
      const searchNote = view === 'source'
        ? t('search.sourceNote')
        : (searchHighlightsAvailable ? '' : t('search.fallbackNote'))

      const focusSearchInput = useCallback(() => {
        const input = searchInputRef.current
        if (input !== null && input !== undefined && typeof input.focus === 'function') input.focus()
      }, [])

      const onSearchQueryChange = useCallback((rawValue) => {
        const query = sanitizeSearchQuery(rawValue)
        setSearchState(previous => {
          const current = previous[view]
          if (current.query === query) return previous
          if (!hasActiveSearchQuery(query)) {
            return updateSearchViewState(previous, view, {
              query, resolvedQuery: '', active: -1, count: 0, pending: false,
              preview: null, alignOnSearch: false,
            })
          }
          return updateSearchViewState(previous, view, {
            query, resolvedQuery: '', pending: true, preview: null, alignOnSearch: true,
          })
        })
      }, [view])

      const onSearchInputChange = useCallback((value) => {
        onSearchQueryChange(value)
      }, [onSearchQueryChange])

      const onSearchCompositionStart = useCallback(() => {
        searchComposingRef.current = true
        setSearchComposing(true)
      }, [])

      const onSearchCompositionEnd = useCallback((value) => {
        searchComposingRef.current = false
        setSearchComposing(false)
        onSearchQueryChange(value)
      }, [onSearchQueryChange])

      const onSearchClear = useCallback(() => {
        setSearchState(previous => updateSearchViewState(previous, view, {
          query: '', resolvedQuery: '', active: -1, count: 0, pending: false,
          preview: null, alignOnSearch: false,
        }))
        searchComposingRef.current = false
        setSearchComposing(false)
        clearSearchHighlights(searchHighlightSet)
        searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
        focusSearchInput()
      }, [focusSearchInput, searchHighlightSet, view])

      const onSearchClose = useCallback(() => {
        setSearchOpen(false)
        setSearchState(previous => updateSearchViewState(previous, view, createSearchViewState()))
        searchComposingRef.current = false
        setSearchComposing(false)
        clearSearchHighlights(searchHighlightSet)
        searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
        const button = searchButtonRef.current
        if (button !== null && button !== undefined && typeof button.focus === 'function') button.focus()
      }, [searchHighlightSet, view])

      const onToggleSearch = useCallback(() => {
        if (searchOpen) {
          onSearchClose()
          return
        }
        focusSearchOnOpenRef.current = true
        setSearchOpen(true)
      }, [onSearchClose, searchOpen])

      const onSearchNavigate = useCallback((delta) => {
        if (!searchOpen || searchComposingRef.current) return
        const current = searchState[view]
        const matches = searchMatchesRef.current
        if (matches.view !== view || matches.query !== current.query) return
        if (current.pending === true || current.count <= 0 || matches.items.length === 0) return
        if (view === 'source' && matches.text !== sourceDraft) return
        const next = stepSearchIndex(current.active, matches.items.length, delta)
        if (next < 0) return
        const item = matches.items[next]
        const preview = searchPreviewForMatch(view, item, matches.text)
        setSearchState(previous => updateSearchViewState(previous, view, {
          active: next, preview, alignOnSearch: false,
        }))
        applySearchHighlights(searchHighlightSet, view, matches.items, next)
        scrollSearchMatchIntoView(rootRef.current, view, item, matches.text)
      }, [searchHighlightSet, searchOpen, searchState, sourceDraft, view])

      useEffect(() => {
        if (!searchOpen || focusSearchOnOpenRef.current !== true) return
        focusSearchOnOpenRef.current = false
        focusSearchInput()
      }, [focusSearchInput, searchOpen])

      useEffect(() => {
        if (typeof document === 'undefined') return undefined
        const onKeyDown = event => {
          if (event.defaultPrevented || event.altKey || event.shiftKey || event.isComposing || event.keyCode === 229) return
          if (event.ctrlKey !== true && event.metaKey !== true) return
          if (typeof event.key !== 'string' || event.key.toLowerCase() !== 'f') return
          if (searchComposingRef.current) return
          if (overviewExpandedOpen) return
          const root = rootRef.current
          const active = document.activeElement
          if (root === null || root === undefined || typeof root.contains !== 'function'
            || active === null || active === undefined || root.contains(active) !== true) return
          event.preventDefault()
          if (searchOpen) {
            focusSearchInput()
          } else {
            focusSearchOnOpenRef.current = true
            setSearchOpen(true)
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [focusSearchInput, overviewExpandedOpen, searchOpen])

      useEffect(() => {
        const current = searchState[view]
        const query = current.query
        if (!searchOpen) {
          clearSearchHighlights(searchHighlightSet)
          searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
          return undefined
        }
        if (searchComposing || searchComposingRef.current) {
          clearSearchHighlights(searchHighlightSet)
          searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
          return undefined
        }
        if (!hasActiveSearchQuery(query)) {
          clearSearchHighlights(searchHighlightSet)
          searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
          if (current.pending || current.count !== 0 || current.active !== -1
            || current.preview !== null || current.resolvedQuery !== '') {
            setSearchState(previous => updateSearchViewState(previous, view, {
              resolvedQuery: '', active: -1, count: 0, pending: false, preview: null, alignOnSearch: false,
            }))
          }
          return undefined
        }
        clearSearchHighlights(searchHighlightSet)
        if (current.pending !== true) {
          setSearchState(previous => updateSearchViewState(previous, view, { pending: true }))
        }
        let cancelled = false
        const timer = setTimeout(() => {
          if (cancelled) return
          const items = view === 'source'
            ? findSearchMatches(sourceDraft, query)
            : scanSearchDom(rootRef.current, query)
          if (cancelled) return
          const result = reconcileSearchResult(current, query, items.length)
          const item = result.active >= 0 ? items[result.active] : null
          const preview = item === null ? null : searchPreviewForMatch(view, item, sourceDraft)
          searchMatchesRef.current = {
            view, query, kind: view, items, text: view === 'source' ? sourceDraft : null,
          }
          applySearchHighlights(searchHighlightSet, view, items, result.active)
          setSearchState(previous => updateSearchViewState(previous, view, {
            resolvedQuery: query, count: items.length, active: result.active,
            pending: false, preview, alignOnSearch: false,
          }))
          if (result.align && item !== null) {
            scrollSearchMatchIntoView(rootRef.current, view, item, sourceDraft)
          }
        }, SEARCH_DEBOUNCE_MS)
        return () => {
          cancelled = true
          clearTimeout(timer)
          clearSearchHighlights(searchHighlightSet)
          searchMatchesRef.current = { view: null, query: '', kind: null, items: [], text: null }
        }
      }, [
        searchOpen, searchComposing, view, searchQuery, snapshot, sourceDraft, expandedStages,
        editingChecklists, promptMode, selectedActiveId, selectedPrompt, searchHighlightSet,
      ])

      const onSelectBranch = useCallback((stageId) => {
        setSelectedStageId(stageId)
        setCopied(false)
        setMessage(null)
      }, [])

      const onLocateStage = useCallback((stageId) => {
        if (overviewExpandedOpen) overviewSkipFocusRestoreRef.current = true
        setSelectedStageId(stageId)
        setCopied(false)
        setMessage(null)
        setOverviewMode('closed')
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
      }, [overviewExpandedOpen])

      const onToggleOverview = useCallback(() => {
        if (snapshot?.state === null || snapshot?.state === undefined) return
        if (overviewPreviewOpen) {
          setOverviewMode('closed')
          focusOverviewButton()
          return
        }
        if (overviewExpandedOpen) return
        setOverviewMode('preview')
      }, [focusOverviewButton, overviewExpandedOpen, overviewPreviewOpen, snapshot?.state])

      const onExpandOverview = useCallback(() => {
        if (snapshot?.state === null || snapshot?.state === undefined) return
        setOverviewMode(previous => previous === 'preview' ? 'expanded' : previous)
      }, [snapshot?.state])

      const onCloseOverview = useCallback(() => {
        setOverviewMode('closed')
      }, [])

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

      const onCopyGenerationPrompt = useCallback(async () => {
        const ok = await copyText(buildWorkflowGenerationPrompt(snapshot?.workflowFile ?? 'WORKFLOW.md'))
        setCopied(false)
        setMessage(ok
          ? { kind: 'success', text: t('state.generationPromptCopied') }
          : { kind: 'error', text: t('state.generationPromptCopyFailed') })
      }, [snapshot?.workflowFile, t])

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
            h('div', { className: 'dsh-wft-actions', style: { maxWidth: '260px', marginLeft: 'auto', marginRight: 'auto', marginTop: '14px' } },
              h('button', {
                type: 'button', className: 'dsh-wft-btn dsh-wft-btn-primary',
                onClick: onCopyGenerationPrompt, 'data-wf-copy-generation-prompt': '',
              }, h(CopyIcon), t('state.copyGenerationPrompt')),
              h('button', {
                type: 'button', className: 'dsh-wft-btn',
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

      const overviewPreviewContent = snapshot?.state !== null && snapshot?.state !== undefined
        ? h(OverviewPreviewMap, {
          t, state: snapshot.state, selectedId: selectedActiveId, onSelectStage: onLocateStage,
        })
        : null
      const overview = view === 'flow' && overviewExpandedOpen
        && snapshot?.state !== null && snapshot?.state !== undefined && snapshot !== null
        ? h(OverviewOverlay, {
          key: 'overview', t, state: snapshot.state, snapshot,
          language: resolveOverviewLanguage(t), selectedId: selectedActiveId,
          onSelectStage: onLocateStage, onClose: onCloseOverview,
        })
        : null
      const searchBar = h(SearchBar, {
        t, view, query: searchQuery, activeIndex: searchViewState.active, count: searchViewState.count,
        busy: searchViewState.pending === true, preview: searchViewState.preview,
        showPreview: shouldShowSearchPreview, note: searchNote, inputRef: searchInputRef,
        onChange: onSearchInputChange, onCompositionStart: onSearchCompositionStart,
        onCompositionEnd: onSearchCompositionEnd, onNavigate: onSearchNavigate,
        onClear: onSearchClear, onClose: onSearchClose,
      })

      return h('div', {
        ref: rootRef, className: 'dsh-wft-root', 'data-wf-root': '', 'data-wf-status': status,
        'data-wf-view': view,
        'aria-busy': loading || refreshing || busy ? 'true' : undefined,
        onPointerDown: onPanelPointerDown,
      },
      h('style', null, styles, searchHighlightSet.css),
      h(Header, {
        t, snapshot, refreshing: refreshing || loading || busy, onRefresh, updateAvailable,
        view, onSelectView, overviewPreviewOpen, onToggleOverview, onExpandOverview,
        overviewContent: overviewPreviewContent, overviewButtonRef,
        searchOpen, onToggleSearch, searchBar, searchButtonRef,
      }),
      h(PathRow, { t, snapshot }),
      ...content,
      overview)
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'connection'],
      _internals: {
        advanceActionKey, transitionNotice, rollbackNotice, isCompleteState, resolveActiveStages,
        promptForStage, shortPromptForStage, checklistOf, checklistCounts, toggleChecklistItem,
        moveChecklistItem, normalizeChecklistDraft, toChecklistDraft, checklistSignature, pruneEditingChecklists,
        sourceTextStyle, applySourceTextStyle, formatHistoryTime, historyStatusLabel, historyOptionLabel,
        workflowSnapshotChanged, isInteractiveEventTarget,
        sanitizeSearchQuery, hasActiveSearchQuery, findSearchMatches, clampSearchIndex, stepSearchIndex,
        createSearchPreview, createSearchViewState, createSearchState, updateSearchViewState,
        reconcileSearchResult, searchHighlightsSupported, searchPreviewRequired,
        createSearchHighlightSet, clearSearchHighlights, applySearchHighlights, scanSearchDom,
        scrollSearchMatchIntoView, scrollSourceMatchIntoView, searchPreviewForMatch,
        SEARCH_DEBOUNCE_MS, SEARCH_HIGHLIGHT_LIMIT,
        OVERVIEW_FONT_FAMILY, OVERVIEW_THEME_TOKENS, OVERVIEW_EXPORT_FORMATS,
        OVERVIEW_ZOOM_MIN, OVERVIEW_ZOOM_MAX, OVERVIEW_ACTIVE_BLUE,
        parseOverviewColor, overviewRelativeLuminance, overviewContrastRatio,
        overviewReadableTextColor, overviewBadgeColors,
        overviewCssTheme, resolveOverviewTheme, resolveOverviewLanguage, overviewFontString,
        estimateOverviewTextWidth, measureOverviewText, wrapOverviewText, orthogonalOverviewPath,
        formatOverviewReadDate, buildOverviewSummary, buildOverviewModel, xmlEscapeOverview,
        overviewStatusPalette, renderOverviewSvg, sanitizeOverviewFilenamePart,
        formatOverviewFilenameTime, buildOverviewFilename, overviewZoomPercent,
        adjustOverviewZoom, fitOverviewZoom, initialOverviewZoom, triggerOverviewDownload,
        rasterizeOverviewSvgToPng, exportOverviewFile,
        components: {
          Header, SourcePanel, HistoryControl, OverviewMap, OverviewPreviewMap, OverviewOverlay, OverviewDiagram,
          PromptPanel, Stepper, BlockStepper,
          BranchSwitcher, SearchBar,
          ChecklistRows, ChecklistEditor, StageRow,
        },
        STARTER_TEMPLATE, PARALLEL_TEMPLATE, buildWorkflowGenerationPrompt, messages: { zh, en },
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
