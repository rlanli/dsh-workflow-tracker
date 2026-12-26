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

    const zh = {
      'tab.title': 'Workflow',
      'guide.title': 'Workflow',
      'guide.description': '跟踪 WORKFLOW.md 阶段，并复制给其它 AI 的独立任务提示词',
      'head.eyebrow': '工作流进度',
      'action.refresh': '重新读取 WORKFLOW.md',
      'action.refreshShort': '重新读取',
      'action.retry': '重试',
      'state.loading': '正在读取 WORKFLOW.md…',
      'state.missingTitle': '尚未找到工作流文件',
      'state.missingBodyPrefix': '请在项目根目录创建 ',
      'state.missingBodySuffix': '。插件会读取 YAML frontmatter 中的阶段，并在正文中查找对应说明。',
      'state.missingHint': '当前项目目录来自本会话的工作目录；不会读取其它项目的文件。',
      'state.copyTemplate': '复制三阶段模板',
      'state.templateCopied': '模板已复制。请粘贴到项目根目录的 WORKFLOW.md，保存后重新读取。',
      'state.templateCopyFailed': '复制模板失败，请重试；也可以检查浏览器剪贴板权限。',
      'state.errorTitle': 'WORKFLOW.md 暂时无法解析',
      'state.errorHint': '请按下面的诊断修复文件，然后重新读取。',
      'state.readOnlyTitle': '只读降级模式',
      'state.readOnlyBody': 'YAML frontmatter 无法使用，已从正文的 workflow-stage 标记恢复阶段。修复 frontmatter 后才能推进。',
      'state.readOnlyBadge': '只读',
      'state.transportTitle': '无法连接工作流服务',
      'state.transportHint': '请确认插件已启用且 DSH 会话仍然有效，然后重试。',
      'summary.currentStage': '当前阶段',
      'summary.doneLabel': '已完成',
      'summary.allDoneTitle': '所有阶段已完成',
      'summary.allDoneBody': '流程已走到终点。可以回顾交付物，或为下一轮开发更新 WORKFLOW.md。',
      'summary.noActiveTitle': '当前没有进行中的阶段',
      'summary.noActiveBody': '请把下一个待开始阶段在 WORKFLOW.md 中的 status 改为 active，然后重新读取。',
      'summary.preview': '提示词预览',
      'summary.previewMeta': '自包含 Markdown',
      'summary.incomplete': '当前阶段说明不完整，提示词已使用通用兜底：',
      'status.done': '已完成',
      'status.active': '进行中',
      'status.pending': '未开始',
      'action.copy': '复制当前阶段提示词',
      'action.copied': '已复制到剪贴板',
      'action.copyFailed': '复制失败，请选中上面的提示词后手动复制。',
      'action.advance': '标记完成并进入下一阶段',
      'action.advanceLast': '标记完成并结束流程',
      'action.advanceNoNext': '标记本阶段完成',
      'action.advancing': '正在写入 WORKFLOW.md…',
      'action.hint': '外部 AI 完成后，回到这里手动推进；插件不会调用外部 AI。外部工具改过 WORKFLOW.md 后，请先重新读取。',
      'notice.completed': '已完成：',
      'notice.next': ' → 当前阶段：',
      'notice.allDone': ' · 全部阶段已完成',
      'notice.noNext': ' · 没有后续待开始阶段；仍有未开始阶段，请手动设置下一个 active 阶段',
      'notice.refreshFailed': '重新读取失败：',
      'notice.advanceFailed': '推进失败：',
      'steps.title': '流程步骤',
      'notes.title': '项目注意事项',
      'notes.empty': '项目未声明额外注意事项。',
      'footer': '状态以 WORKFLOW.md 的 frontmatter 为准 · 仅手动推进',
      'field.goal': '目标',
      'field.boundary': '边界',
      'field.outputs': '产出',
      'field.acceptance': '验收标准',
      'list.sep': '、',
    }

    const en = {
      'tab.title': 'Workflow',
      'guide.title': 'Workflow',
      'guide.description': 'Track WORKFLOW.md stages and copy self-contained prompts for other AI assistants',
      'head.eyebrow': 'Workflow progress',
      'action.refresh': 'Reload WORKFLOW.md',
      'action.refreshShort': 'Reload',
      'action.retry': 'Try again',
      'state.loading': 'Reading WORKFLOW.md…',
      'state.missingTitle': 'No workflow file yet',
      'state.missingBodyPrefix': 'Create ',
      'state.missingBodySuffix': ' at the project root. The plugin reads stages from YAML frontmatter and their descriptions from the Markdown body.',
      'state.missingHint': 'The project directory comes from this session and never points at another project.',
      'state.copyTemplate': 'Copy three-stage template',
      'state.templateCopied': 'Template copied. Paste it into WORKFLOW.md at the project root, save it, then reload.',
      'state.templateCopyFailed': 'Could not copy the template. Try again, or check the browser clipboard permission.',
      'state.errorTitle': 'WORKFLOW.md could not be parsed',
      'state.errorHint': 'Fix the file using the diagnostic below, then reload.',
      'state.readOnlyTitle': 'Read-only recovery mode',
      'state.readOnlyBody': 'The YAML frontmatter is unusable; stages were recovered from workflow-stage markers in the body. Repair the frontmatter before advancing.',
      'state.readOnlyBadge': 'Read-only',
      'state.transportTitle': 'Cannot reach the workflow service',
      'state.transportHint': 'Check that the plugin is enabled and the DSH session is still live, then try again.',
      'summary.currentStage': 'Current stage',
      'summary.doneLabel': 'Done',
      'summary.allDoneTitle': 'Every stage is complete',
      'summary.allDoneBody': 'The workflow reached its end. Review the deliverables, or update WORKFLOW.md for the next round of work.',
      'summary.noActiveTitle': 'No active stage',
      'summary.noActiveBody': 'Set the next pending stage to active in WORKFLOW.md, then reload.',
      'summary.preview': 'Prompt preview',
      'summary.previewMeta': 'Self-contained Markdown',
      'summary.incomplete': 'This stage description is incomplete; generic fallbacks are used for:',
      'status.done': 'Done',
      'status.active': 'In progress',
      'status.pending': 'Pending',
      'action.copy': 'Copy current-stage prompt',
      'action.copied': 'Copied to clipboard',
      'action.copyFailed': 'Copy failed. Select the prompt above and copy it manually.',
      'action.advance': 'Mark done and continue',
      'action.advanceLast': 'Mark done and finish',
      'action.advanceNoNext': 'Mark this stage done',
      'action.advancing': 'Writing WORKFLOW.md…',
      'action.hint': 'After an external AI finishes, return here to advance manually. This plugin never calls an external AI. If an external tool edits WORKFLOW.md, reload it first.',
      'notice.completed': 'Completed: ',
      'notice.next': ' → Current stage: ',
      'notice.allDone': ' · Every stage is complete',
      'notice.noNext': ' · No later pending stage exists. Pending stages remain, so set the next active stage manually.',
      'notice.refreshFailed': 'Reload failed: ',
      'notice.advanceFailed': 'Could not advance: ',
      'steps.title': 'Workflow steps',
      'notes.title': 'Project notes',
      'notes.empty': 'The project declared no extra notes.',
      'footer': 'Status comes from WORKFLOW.md frontmatter · Manual advancement only',
      'field.goal': 'goal',
      'field.boundary': 'boundary',
      'field.outputs': 'outputs',
      'field.acceptance': 'acceptance criteria',
      'list.sep': ', ',
    }

    const STARTER_TEMPLATE = [
      '---',
      'workflow: software-dev',
      'version: 1',
      'project: 新项目',
      'notes:',
      '  - "所有设计文档放在 docs/ 下"',
      '  - "实测通过前不登记版本"',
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
      '## plan — 整体方案',
      '',
      '### 目标',
      '明确整体架构、模块边界、依赖方向和实施顺序。',
      '',
      '### 边界',
      '只定架构与路线图，不提前展开实现细节，不写业务代码。',
      '',
      '### 必须产出',
      '- docs/architecture.md：总体架构图、模块职责和实施顺序',
      '- 对外接口或能力清单',
      '',
      '### 验收标准',
      '- 边界与依赖方向清晰，没有未决的高风险阻塞',
      '- 用户评审通过并确认进入下一阶段',
      '',
      '## build — 实现与示例',
      '',
      '### 目标',
      '按已审核的方案完成实现、必要的单元测试和可运行示例。',
      '',
      '### 边界',
      '只实现已确认范围；不擅自扩展接口，不跳过自测。',
      '',
      '### 必须产出',
      '- 可编译、可导入的实现代码与自测',
      '- example/ 下可运行的最小调用示例',
      '- 本阶段说明文档',
      '',
      '### 验收标准',
      '- 自动化测试与示例运行通过',
      '- 文档写明作用、调用关系、接口与注意事项',
      '',
      '## verify — 实测验收',
      '',
      '### 目标',
      '由用户在真实环境或完整场景下确认示例和交付物满足需求。',
      '',
      '### 边界',
      '不代替用户伪造实测结论；发现方案问题先回到设计阶段，不直接堆补丁。',
      '',
      '### 必须产出',
      '- 实测记录：步骤、结果、问题与修复验证',
      '- 已确认可以交付的文件清单',
      '',
      '### 验收标准',
      '- 用户明确确认通过，或问题已修复并复测通过',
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
      .dsh-wft-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
      .dsh-wft-head-main { min-width: 0; }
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

    function advanceActionKey(state, active) {
      const pendingAfter = state.stages.slice(active.index + 1).some(stage => stage.status === 'pending')
      if (pendingAfter) return 'action.advance'
      const pendingBefore = state.stages.slice(0, active.index).some(stage => stage.status === 'pending')
      return pendingBefore ? 'action.advanceNoNext' : 'action.advanceLast'
    }

    function transitionNotice(snapshot, transition, t) {
      let text = `${t('notice.completed')}${transition.completed.title}`
      const state = snapshot?.state
      if (isCompleteState(state)) return text + t('notice.allDone')
      if (state !== undefined && state !== null && state.activeIndex >= 0) {
        return text + `${t('notice.next')}${state.stages[state.activeIndex].title}`
      }
      if (transition.current !== null && transition.current !== undefined) return text + `${t('notice.next')}${transition.current.title}`
      return text + t('notice.noNext')
    }

    function Header({ t, snapshot, refreshing, onRefresh }) {
      const title = snapshot?.state?.project ?? snapshot?.projectDirectoryName ?? t('tab.title')
      return h('header', { className: 'dsh-wft-head' },
        h('div', { className: 'dsh-wft-head-main' },
          h('div', { className: 'dsh-wft-eyebrow' }, h(WorkflowIcon, { size: 13 }), t('head.eyebrow')),
          h('h2', { className: 'dsh-wft-project' }, title)),
        h('button', {
          type: 'button', className: 'dsh-wft-icon-btn', onClick: onRefresh, disabled: refreshing,
          title: t('action.refresh'), 'aria-label': t('action.refresh'), 'data-wf-refresh': '',
        }, h(RefreshIcon, { className: refreshing ? 'dsh-wft-spin' : undefined }), h('span', null, t('action.refreshShort'))))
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

    function CurrentStage({ t, snapshot, copied, advancing, refreshing, onCopy, onAdvance }) {
      const { state } = snapshot
      const active = state.activeIndex >= 0 ? state.stages[state.activeIndex] : undefined
      if (active === undefined) {
        const allDone = state.counts.done === state.stages.length
        return h('section', { className: 'dsh-wft-current', 'data-wf-current-stage': '' },
          h('div', { className: 'dsh-wft-complete' },
            h('span', { className: 'dsh-wft-complete-icon', 'aria-hidden': true }, h(CheckIcon, { size: 17 })),
            h('div', null,
              h('h3', null, t(allDone ? 'summary.allDoneTitle' : 'summary.noActiveTitle')),
              h('p', null, t(allDone ? 'summary.allDoneBody' : 'summary.noActiveBody')))))
      }
      const readOnly = snapshot.status !== 'ready'
      const missing = Array.isArray(active.missingFields) ? active.missingFields : []
      return h('section', { className: 'dsh-wft-current', 'data-wf-current-stage': active.id },
        h('div', { className: 'dsh-wft-current-top' },
          h('span', { className: 'dsh-wft-kicker' }, `${t('summary.currentStage')} · ${active.index + 1} / ${state.stages.length}`),
          h(Badge, { t, status: active.status })),
        h('h3', { className: 'dsh-wft-current-title' }, active.title),
        active.goal ? h('p', { className: 'dsh-wft-goal' }, active.goal) : null,
        missing.length > 0
          ? h('div', { className: 'dsh-wft-incomplete', role: 'status' },
            `${t('summary.incomplete')} ${missing.map(field => t(`field.${field}`)).join(t('list.sep'))}`)
          : null,
        h('div', { className: 'dsh-wft-preview-head' },
          h('span', { className: 'dsh-wft-preview-title' }, t('summary.preview')),
          h('span', { className: 'dsh-wft-preview-meta' }, t('summary.previewMeta'))),
        h('pre', {
          className: 'dsh-wft-prompt', tabIndex: 0, 'data-wf-prompt': '',
          'aria-label': t('summary.preview'), 'aria-readonly': true,
        }, snapshot.prompt ?? ''),
        h('div', { className: 'dsh-wft-actions' },
          h('button', {
            type: 'button', onClick: onCopy, disabled: typeof snapshot.prompt !== 'string' || snapshot.prompt.length === 0,
            className: `dsh-wft-btn dsh-wft-btn-primary${copied ? ' dsh-wft-is-copied' : ''}`,
            'data-wf-copy': '', 'data-copied': copied ? 'true' : 'false',
          }, h(copied ? CheckIcon : CopyIcon), t(copied ? 'action.copied' : 'action.copy')),
          h('button', {
            type: 'button', onClick: onAdvance, disabled: readOnly || advancing || refreshing,
            title: readOnly ? t('state.readOnlyTitle') : undefined,
            className: 'dsh-wft-btn', 'data-wf-advance': '', 'aria-busy': advancing ? 'true' : undefined,
          }, advancing ? h('span', { className: 'dsh-wft-spinner dsh-wft-inline-spinner', 'aria-hidden': true }) : h(CheckIcon, { size: 14 }),
          advancing ? t('action.advancing') : t(advanceActionKey(state, active))),
          h('span', { className: 'dsh-wft-sr-only', role: 'status', 'aria-live': 'polite' }, copied ? t('action.copied') : '')),
        h('p', { className: 'dsh-wft-hint' }, t('action.hint')))
    }

    function Stepper({ t, state }) {
      return h('section', { className: 'dsh-wft-section', 'aria-label': t('steps.title') },
        h('h3', { className: 'dsh-wft-section-title' }, t('steps.title')),
        h('ol', { className: 'dsh-wft-steps' }, state.stages.map(stage => h('li', {
          key: stage.id, className: `dsh-wft-step is-${stage.status}`,
          'data-wf-stage': stage.id, 'data-wf-stage-status': stage.status,
          'aria-current': stage.status === 'active' ? 'step' : undefined,
        },
        h('span', { className: `dsh-wft-marker is-${stage.status}`, 'aria-hidden': true },
          stage.status === 'done' ? h(CheckIcon, { size: 14 }) : String(stage.index + 1)),
        h('div', { className: 'dsh-wft-step-body' },
          h('div', { className: 'dsh-wft-step-head' },
            h('span', { className: 'dsh-wft-step-title' }, stage.title),
            h(Badge, { t, status: stage.status })),
          h('span', { className: 'dsh-wft-step-id' }, stage.id))))))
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
      const requestId = useRef(0)

      const callRpc = useCallback(async (method, args, signal) => {
        const result = await connection.rpc.call('/api', `${RPC_PREFIX}${method}`, { args }, signal)
        if (result !== undefined && result !== null && result.ok === true) return result.value
        const error = new Error(result?.error?.message ?? 'Workflow RPC failed')
        error.code = result?.error?.code
        throw error
      }, [connection])

      const load = useCallback(async ({ quiet = false, signal } = {}) => {
        const id = ++requestId.current
        setMessage(null)
        setCopied(false)
        if (quiet) setRefreshing(true)
        else setLoading(true)
        try {
          const next = await callRpc('getState', { sessionId }, signal)
          if (id !== requestId.current) return
          setSnapshot(next)
          setFatalError(null)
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

      useEffect(() => {
        setSnapshot(null)
        setFatalError(null)
        setMessage(null)
        setCopied(false)
        setAdvancing(false)
        const controller = new AbortController()
        void load({ signal: controller.signal })
        return () => controller.abort()
      }, [load])

      useEffect(() => {
        if (!copied) return undefined
        const timer = setTimeout(() => setCopied(false), 2400)
        return () => clearTimeout(timer)
      }, [copied])

      const onRefresh = useCallback(() => {
        if (refreshing || advancing) return
        void load({ quiet: snapshot !== null })
      }, [advancing, load, refreshing, snapshot])

      const onCopy = useCallback(async () => {
        if (typeof snapshot?.prompt !== 'string' || snapshot.prompt === '') return
        const ok = await copyText(snapshot.prompt)
        if (ok) {
          setCopied(true)
          setMessage(null)
        } else {
          setCopied(false)
          setMessage({ kind: 'error', text: t('action.copyFailed') })
        }
      }, [snapshot, t])

      const onCopyTemplate = useCallback(async () => {
        const ok = await copyText(STARTER_TEMPLATE)
        setCopied(false)
        setMessage(ok
          ? { kind: 'success', text: t('state.templateCopied') }
          : { kind: 'error', text: t('state.templateCopyFailed') })
      }, [t])

      const onAdvance = useCallback(async () => {
        if (snapshot === null || snapshot.status !== 'ready' || snapshot.state.activeIndex < 0 || advancing || refreshing) return
        const active = snapshot.state.stages[snapshot.state.activeIndex]
        const id = ++requestId.current
        setAdvancing(true)
        setRefreshing(false)
        setCopied(false)
        setMessage(null)
        try {
          const result = await callRpc('advanceStage', { sessionId, stageId: active.id, revision: snapshot.revision })
          if (id !== requestId.current) return
          if (result.snapshot !== undefined) {
            setSnapshot(result.snapshot)
            setFatalError(null)
          }
          if (result.ok === true) {
            setMessage({ kind: 'success', text: transitionNotice(result.snapshot, result.transition, t) })
          } else {
            setMessage({ kind: 'error', text: `${t('notice.advanceFailed')}${result.message ?? ''}` })
          }
        } catch (error) {
          if (id !== requestId.current) return
          setMessage({ kind: 'error', text: `${t('notice.advanceFailed')}${error instanceof Error ? error.message : String(error)}` })
        } finally {
          if (id === requestId.current) setAdvancing(false)
        }
      }, [advancing, callRpc, refreshing, sessionId, snapshot, t])

      const status = snapshot?.status ?? (fatalError !== null ? 'transport-error' : loading ? 'loading' : 'unknown')
      const content = []

      if (snapshot === null && loading) {
        content.push(h('div', { className: 'dsh-wft-loading', role: 'status', 'data-wf-loading': '' },
          h('span', { className: 'dsh-wft-spinner', 'aria-hidden': true }), t('state.loading')))
      } else if (snapshot === null && fatalError !== null) {
        content.push(h('div', { className: 'dsh-wft-empty', role: 'alert', 'data-wf-transport-error': '' },
          h('div', { className: 'dsh-wft-empty-art' }, h(AlertIcon, { size: 26 })),
          h('h3', null, t('state.transportTitle')),
          h('p', null, t('state.transportHint')),
          h('pre', { className: 'dsh-wft-diagnostic' }, fatalError instanceof Error ? fatalError.message : String(fatalError)),
          h('div', { className: 'dsh-wft-actions', style: { maxWidth: '190px', marginLeft: 'auto', marginRight: 'auto' } },
            h('button', { type: 'button', className: 'dsh-wft-btn', onClick: onRefresh, disabled: refreshing }, t('action.retry')))))
      } else if (snapshot !== null) {
        if (message !== null) content.push(h(Notice, { kind: message.kind }, message.text))
        if (snapshot.status === 'missing') {
          content.push(h('div', { className: 'dsh-wft-empty', role: 'status', 'data-wf-missing': '' },
            h('div', { className: 'dsh-wft-empty-art' }, h(WorkflowIcon, { size: 27 })),
            h('h3', null, t('state.missingTitle')),
            h('p', null, t('state.missingBodyPrefix'), h('code', null, snapshot.workflowFile), t('state.missingBodySuffix')),
            h('p', null, t('state.missingHint')),
            h('div', { className: 'dsh-wft-actions', style: { maxWidth: '230px', marginLeft: 'auto', marginRight: 'auto', marginTop: '14px' } },
              h('button', {
                type: 'button', className: 'dsh-wft-btn dsh-wft-btn-primary',
                onClick: onCopyTemplate, 'data-wf-copy-template': '',
              }, h(CopyIcon), t('state.copyTemplate')))))
        } else if (snapshot.status === 'error' || snapshot.state === null) {
          content.push(h('div', { className: 'dsh-wft-empty', role: 'alert', 'data-wf-error': '' },
            h('div', { className: 'dsh-wft-empty-art' }, h(AlertIcon, { size: 27 })),
            h('h3', null, t('state.errorTitle')),
            h('p', null, t('state.errorHint')),
            h('pre', { className: 'dsh-wft-diagnostic' }, snapshot.error?.message ?? 'Unknown workflow error'),
            snapshot.error?.code ? h('code', null, snapshot.error.code) : null,
            h('div', { className: 'dsh-wft-actions', style: { maxWidth: '190px', marginLeft: 'auto', marginRight: 'auto' } },
              h('button', { type: 'button', className: 'dsh-wft-btn', onClick: onRefresh, disabled: refreshing }, t('action.retry')))))
        } else {
          if (snapshot.status === 'fallback') {
            content.push(h(Notice, { kind: 'warn' },
              t('state.readOnlyBody'),
              h('span', { className: 'dsh-wft-alert-detail' }, snapshot.error?.message ?? '')))
          }
          const { state } = snapshot
          const percent = state.counts.total === 0 ? 0 : Math.round((state.counts.done / state.counts.total) * 100)
          content.push(h('div', { className: 'dsh-wft-meter' },
            h('div', { className: 'dsh-wft-meter-head' },
              h('span', null, t('summary.doneLabel')),
              h('strong', null, `${state.counts.done} / ${state.counts.total}`)),
            h('div', { className: 'dsh-wft-meter-track', role: 'progressbar', 'aria-label': t('summary.doneLabel'), 'aria-valuemin': 0, 'aria-valuemax': state.counts.total, 'aria-valuenow': state.counts.done },
              h('div', { className: 'dsh-wft-meter-fill', style: { width: `${percent}%` } }))))
          content.push(h(Stepper, { t, state }))
          content.push(h(CurrentStage, {
            t, snapshot, copied, advancing, refreshing, onCopy, onAdvance,
          }))
          content.push(h(Notes, { t, notes: state.notes }))
          content.push(h('div', { className: 'dsh-wft-footer' }, h(ShieldIcon), h('span', null, t('footer'))))
        }
      }

      return h('div', {
        className: 'dsh-wft-root', 'data-wf-root': '', 'data-wf-status': status,
        'aria-busy': loading || refreshing || advancing ? 'true' : undefined,
      },
      h('style', null, styles),
      h(Header, { t, snapshot, refreshing: refreshing || loading || advancing, onRefresh }),
      h(PathRow, { t, snapshot }),
      ...content)
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'connection'],
      _internals: { advanceActionKey, transitionNotice, isCompleteState, STARTER_TEMPLATE, messages: { zh, en } },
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
