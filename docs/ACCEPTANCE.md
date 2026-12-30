# 验收记录

日期：2026-12-26（Asia/Shanghai）  
首次验收运行版本：DeepSeek Harness `0.3.0-rc.4`，Windows Desktop 窗口，当前会话项目目录 `E:\Work\ds_work`。  
2026-12-26 DSH 更新后的复验见 [DSH 0.4.0-alpha.2 兼容性修复](UPGRADE-0.4.md)：插件 `0.1.1` 的兼容范围已更新为 `^0.4.0-alpha.2`，并在新 GUI 中恢复加载。2026-12-27 的后续版本 `0.2.3` 又将范围放宽为 `^0.3.0-rc.5 || ^0.4.0-alpha.2`，见 [DSH 版本兼容性](COMPATIBILITY.md)。
被测文件：项目根目录 `WORKFLOW.md`（与 [三阶段初始样例](../examples/three-stage-project/WORKFLOW.md) 相同起点）。  
说明：当前运行的 GUI 使用 `desktop` profile；`web` profile 已按要求用 `dsh plugin --profile web add "link:..."` 安装并单独做了启动冒烟验证。为在现有 GUI 中实际看到界面，同一份包也安装进了当前 `desktop` profile。

## 安装核对

- `dsh plugin --profile web add "link:E:/Work/ds_work/dsh-workflow-tracker"` 成功，`C:\Users\Rlan\.dsh\profiles\web\package.json` 包含 `@local/dsh-workflow-tracker`，其 `node_modules` 链接到 `E:\Work\ds_work\dsh-workflow-tracker`。
- `dsh --profile web --dump-config` 成功，组合配置包含 `id: dsh-workflow-tracker`、`name: '@local/dsh-workflow-tracker'` 与 `workflowFile: WORKFLOW.md`。
- 用 `dsh --profile web --port 13402 --no-open` 实际启动 web profile：成功打印监听 URL，端口进入监听；未认证访问根路径返回预期的 401。验证后已停止这个临时实例并释放端口，没有替换现有 GUI 的服务。
- 当前运行 Host 的插件清单中 `include:dsh-workflow-tracker` 为 `enabled: true`、`fiberPhase: active`；实时检查到的 Client `sidebar.right.pane.tab` 占位包含 `@local/dsh-workflow-tracker/workflow`，状态 `active: true`。
- 右侧栏指南卡显示 **Workflow** 及说明；点击后作为独立 tab 打开，标签标题 **Workflow**。
- 插件管理器的“已安装插件”行显示本地化标题“工作流进度”、完整简介、启用开关和可辨认的原创路线/勾选图标（[plugin row 截图](screenshots/workflow-plugin-row.png)）；点进详情页后，中文标题/描述/README 正常显示。随后临时切到 English，详情标题变为 `Workflow tracker`、英文功能描述正常、打开面板后当前阶段/状态/两个操作等排版后的 UI 文案实时切换为英文，无元数据诊断；验证后已切回原简体中文与深色主题（profile 中 `preference: zh` 与 `preference: dark`）。英文验证时的截图未纳入最终文档，因为其后又完成了布局与对比度修订。

## 端到端结果

| 验收项 | 结果 | 实测证据 |
|---|---|---|
| 1. 初始渲染 | 通过 | 面板显示项目 `DeepSeek Harness Workflow Tracker`、进度 `0 / 3`；`contract · 整体方案与数据契约` 为第一阶段 `进行中`，`implementation` 与 `acceptance` 为 `未开始`；三节点纵向步骤条及连接线位于提示词之前并一次可见，截图：[workflow-initial.png](screenshots/workflow-initial.png)。 |
| 2. 复制当前阶段提示词 | 通过 | 实际点击“复制当前阶段提示词”，按钮显示成功态与“已复制到剪贴板”；读取系统剪贴板得到 1,247 字符的完整 Markdown。包含项目名、5 条 `notes`、当前 `goal`/`boundary`、必须产出、验收标准、首阶段前置声明和执行约定；无 DSH 聊天史/工具依赖。剪贴板原文备份在开发临时目录比对后未纳入交付。修订后的浅色成功态实拍见 [workflow-light-copied.png](screenshots/workflow-light-copied.png)。 |
| 3. 手动推进 | 通过 | 实际点击“标记完成并进入下一阶段”，面板显示成功反馈与进度 `1 / 3`：第一阶段绿色勾选 `已完成`，第二阶段高亮 `进行中`，第三阶段保持 `未开始`。截图：[workflow-after-advance.png](screenshots/workflow-after-advance.png)（修订后并通过真正页面重载的最终画面）。 |
| 3a. 仅改状态、保留正文 | 通过 | `WORKFLOW.md` 从 4,495 → 4,492 字节；SHA-256 从 `11F5A683…340D319A` → `DCFD7B95…2A96C62E`。实际文件与对推进前副本执行纯函数 `advanceWorkflowText` 的期望结果逐字符相等；只有 `contract` 的 `active→done` 和 `implementation` 的 `pending→active` 两处文本改变，3 个 `status` 最终为 `done, active, pending`；正文、注释、引号与其余字节不变。 |
| 4. 重载保持 | 通过 | 在修订后的最终 UI 上，先用“复制”让按钮出现临时的“已复制到剪贴板”状态；再打开 Electron Developer Tools（F12），在 DevTools 窗口按 `Ctrl+R` 重载被检查的整页。观察到中栏短暂显示“载入历史…”并重新载入，临时的复制成功状态被清空，右侧 Workflow tab 恢复并直接显示磁盘状态 `1 / 3`：第一阶段绿色勾选、第二阶段高亮进行中、第三阶段未开始；提示词为第二阶段，磁盘哈希仍为 `DCFD7B95…2A96C62E`。之后已关闭 Developer Tools。注：在应用窗口内直接按 `Ctrl+R` 会被 DSH 当作聚焦侧栏页的刷新命令，不保证是浏览器整页重载，因此最终证据采用 DevTools 重载。 |
| 4a. 第二阶段提示词 | 通过 | 重载后再次点击复制，得到 1,520 字符；包含“前置阶段「整体方案与数据契约」（contract）已完成（status: done）。前置阶段已完成，可以开始本阶段。”，并包含第二阶段目标、边界、产出和验收。 |
| 5. 浅色主题与对比度 | 通过 | 在 DSH 设置临时切到“浅色”，截图 [workflow-light-theme.png](screenshots/workflow-light-theme.png) 与 [workflow-light-copied.png](screenshots/workflow-light-copied.png)；随后切回原“深色”，确认 profile 的 `ui-theme.preference` 恢复为 `dark`。两种主题下正文、徽标、完成/进行中状态、预览和按钮均可读；修订后的语义前景色对比度见下表。 |
| 6. 损坏 frontmatter 的降级 | 通过（补充） | 临时把根 `version: 1` 改为非法 YAML 并在正文附加三条 `workflow-stage` 标记，点击“重新读取”：显示“只读”标签与警告、仍从标记恢复三阶段和第二阶段提示词；推进按钮禁用，点击后文件哈希不变。修订后截图：[workflow-readonly-fallback.png](screenshots/workflow-readonly-fallback.png)。随后从推进后的逐字节备份恢复文件并重新读取，正常可编辑状态返回。 |
| 7. 首次无文件引导（补充） | 通过 | 临时把自有的根 `WORKFLOW.md` 移到开发备份位置（未删除），点击“重新读取”：面板显示项目目录名、目标路径、缺失说明和“复制三阶段模板”主按钮。实际点击后按钮上方显示“模板已复制…”成功反馈（[workflow-missing-template.png](screenshots/workflow-missing-template.png)）；系统剪贴板得到 900 字符 / 69 行 Markdown，解析为 `新项目`，阶段状态 `active, pending, pending`，3 个阶段都具备目标/边界/产出/验收且 `warnings=0`。随后移回原文件并重新读取，正常状态与哈希 `DCFD7B95…2A96C62E` 恢复。 |

当前根 `WORKFLOW.md` 停留在验收后的状态：`contract: done`、`implementation: active`、`acceptance: pending`；[初始三阶段样例](../examples/three-stage-project/WORKFLOW.md) 保持 `active, pending, pending`，方便重复验收。

## 提示词实际内容抽查

- 初始阶段剪贴板包含：`DeepSeek Harness Workflow Tracker`、`所有设计文档放在 docs/ 下`、`实测通过前不登记版本`、`确认 WORKFLOW.md v1 的格式与边界…`、`只定义数据契约、解析/校验规则…`、`必须产出`、`验收标准`。
- 初始阶段前置条件为“这是工作流的首个阶段，没有前置阶段。”
- 第一阶段完成后复制第二阶段，前置条件为该阶段 `done`，明确出现“前置阶段已完成，可以开始本阶段。”
- 两个提示词均包含独立执行声明和“不要修改 WORKFLOW.md 的阶段状态；外部工作完成后由用户回到 Workflow 面板手动推进。”

## 自动化与审查跟进

- 当次验收时自动化测试共 **28 项全部通过**（`pnpm test` / `node --test`，Node 24.22.3；追加自动发布工作流测试后的当前数量见 README）。覆盖核心解析、提示词、写入字节、服务队列/文件 I/O、客户端状态文案与模板解析；另有未完成前置阶段提醒、无 `active` 阶段、全部完成、缺失说明兜底、CRLF/BOM 的覆盖。
- 已按 DSH 文档要求运行一次独立只读 UI/UX 审查（子代理），检查了初始/推进后/浅色/只读降级真实截图和源码。审查确认主流程、可发现性、只读降级和令牌基础成立，同时发现两项 P1 与若干 P2，均已处理：
  - **状态误报已修复**：`[pending, active] → [pending, done]` 不再显示“结束流程/全部阶段已完成”；按钮意图与成功反馈改由最新快照的 `counts`/`activeIndex` 判定，提示无后续待开始阶段且仍有未开始阶段。新增核心 + 客户端文案测试覆盖该边缘状态，`FORMAT.md` 与 `README.md` 同步修正。
  - **浅色对比度已修复**：成功、警告、错误的前景分别由对应原生状态色与 `--dsw-alias-label-primary` 混合为 `--dsh-wft-success-ink`（42%）、`--dsh-wft-warn-ink`（35%）、`--dsh-wft-error-ink`（55%）；完成徽标、勾选圆标、进度填充、只读徽标、警告/错误图标和复制成功按钮统一使用这些自适应语义前景，不再把亮状态色直接当浅底文字色。
  - **可用性增强**：步骤条移至当前阶段卡与提示词预览之前；“重新读取”改为带文字的可见按钮，并在操作提示中说明外部修改后需重新读取；缺失文件空状态新增“复制三阶段模板”；适当提高徽标、预览、说明与辅助文案字号，增强 pending 圆标数字与边框对比度；保留 `role=progressbar`、`aria-current=step`、焦点可见、减少动效与窄栏换行。
- 复核后又补了一处非阻断文案边角：复制三阶段模板失败时使用独立提示“复制模板失败，请重试；也可以检查浏览器剪贴板权限。”，不再复用会提及“上面的提示词”的提示词复制失败文案，并加入对应中英文断言。

### 修订后的对比度核对（WCAG 2.x，实际 DSH `0.3.0-rc.4` 令牌）

| 主题 | 前景 / 背景用途 | 对比度 |
|---|---|---:|
| 浅色 | `done` 徽标文字 / 12% 成功色底 | 7.19:1 |
| 浅色 | `done` 圆标勾选 / 16% 成功色底 | 6.94:1 |
| 浅色 | 进度填充 / 轨道底色 | 7.96:1 |
| 浅色 | “只读”徽标文字 / 12% 警告色底 | 8.38:1 |
| 浅色 | 警告图标 / 8% 警告色底 | 8.64:1 |
| 浅色 | 错误图标 / 8% 错误色底 | 8.55:1 |
| 浅色 | 复制成功按钮文字 / 成功语义前景底色 | 7.96:1 |
| 浅色 | pending 数字 / 底色 | 5.80:1 |
| 深色 | `done` 徽标文字 / 12% 成功色底 | 10.25:1 |
| 深色 | `done` 圆标勾选 / 16% 成功色底 | 8.02:1 |
| 深色 | 进度填充 / 轨道底色 | 10.65:1 |
| 深色 | “只读”徽标文字 / 12% 警告色底 | 11.05:1 |
| 深色 | 警告图标 / layer-1 上的 8% 警告色底 | 10.09:1 |
| 深色 | 错误图标 / 8% 错误色底 | 7.20:1 |
| 深色 | 复制成功按钮文字 / 成功语义前景底色 | 12.36:1 |
| 深色 | pending 数字 / layer-2 底色 | 9.13:1 |

上述数值由实际令牌与 `color-mix(in srgb, ...)` 权重按 WCAG 相对亮度公式计算；结论来自代码与真实截图核对，未进行独立读屏软件实测。推进不提供撤销/二次确认是有意的单步手动工具取舍，已在提示与文档中明确。

## 未包含的范围

- 没有实现 HTTP 回写 API（用户允许预留，第一版不做自动集成）。
- 没有调用任何外部 AI，也没有实现外部完成后的自动回写；推进完全由用户手势触发。
- 未实现 UI 内的 `workflowFile` 编辑表单或文件监听；配置通过 profile 补丁的 `workflowFile`，外部编辑后用面板重新读取按钮刷新。
- 未执行版本打包/发布；按要求先完成 `link:` 本地安装与实测。

## 2026-12-29 小步骤清单与完整/简短提示词

本次为本地功能更新，不打包、不上传、不发布。当前 `desktop` profile 中的 `dsh-workflow-tracker` 已重新安装为指向源码目录的本地链接：

```text
E:\workspace\dsh_work\dsh-workflow-tracker
```

- 重装后 `plugin_manager` 返回 `application: applied`；实时 Client Slot 中 `dsh-workflow-tracker/workflow` 为 active。
- 当前源码共 **89 项**自动化测试全部通过（`node --test test/workflow.test.mjs test/service.test.mjs test/client.test.mjs test/automation.test.mjs`，Node 24.22.3），覆盖：
  - 阶段正文 `### 执行清单` 解析、代码围栏隔离、version 1/2 与并行分支隔离；
  - 小步骤自由勾选/取消、新增/修改/删除/排序、缺失小节创建、CRLF/BOM 与无关说明文字保留、revision 并发保护；
  - 小步骤更新不改变阶段 `status`、不触发推进，完整提示词包含最新清单，简短提示词按第一条未勾选项生成并在全部勾选后提示等待用户确认；
  - 面板展开/折叠结构、只读禁用编辑、编辑行回调、提示词模式切换、复制目标与 RPC 参数；
  - 宿主 `setStageChecklist` 持久化、回读快照、远端方法描述符与既有推进/回撤/降级回归。
- 独立 UI/UX 只读审查后补修并新增覆盖：
  - 小步骤草稿只在取消或保存成功时重置；其它阶段或外部刷新仅改变 revision 时保留草稿，同阶段内容变化时显示冲突、保留草稿并禁用保存，取消后重新载入最新清单；
  - 刷新、推进、回撤或保存进行中时，小步骤控件禁用并显示忙碌状态；编辑期间禁止收起该阶段；
  - 生成后的完整文件超过 1 MiB 时返回 `WORKFLOW_TOO_LARGE` 且不写文件；
  - 小步骤复选框和编辑输入的可访问名称包含任务文本；编辑草稿使用稳定 uid 作为列表 key，排序后回调仍作用于被移动项；进入编辑聚焦首个输入框，取消/保存后返回“编辑/添加”入口；
  - 快照降级为只读、错误或阶段列表变更时，编辑状态自动退出并对编辑阶段表做清理，避免残留“编辑中”锁定；
  - 空阶段 H2 紧邻下一个 H2 时仍能正确插入执行清单小节；
  - revision 文档措辞明确为“拒绝基于旧快照的覆盖”，并注明未提供跨进程文件锁的窄窗口限制。
- 真实 DSH Web 面板（当前 `http://127.0.0.1:51199`）加载了包含两阶段和四项执行清单的临时验证文件：
  - 面板显示项目、`0 / 2` 阶段进度、两个阶段以及各自的“小步骤”入口和独立计数（`1 / 4`、`0 / 0`）；
  - 当前阶段卡片显示“完整提示词 / 简短提示词”切换，默认选中完整提示词，预览内包含 `## 当前阶段执行清单` 及勾选状态；
  - 实际展开第一阶段小步骤并用键盘勾选第一项后，临时 `WORKFLOW.md` 中 `- [ ] 起草架构方案` 变为 `- [x] 起草架构方案`，两个阶段的 `status` 仍为 `active` / `pending`，没有自动推进。
- 验证用的根目录 `WORKFLOW.md` 是本次新建的临时文件，验证后已删除；工作区原有文件未被改动。少数交互（例如编辑模式保存、切换后复制）由组件/服务自动化测试覆盖，未在真实页面逐一人工点击。
- 独立审查补修（草稿保留/冲突、生成后 1 MiB 上限、可访问名称、稳定编辑 key、紧凑 H2 新增清单）由新增自动化测试覆盖；补修后重新启用本地链接返回 `application: applied`，实时 Client Slot 中 Workflow 标签仍为 active。补修项未再次进行人工页面点击。
- 新增当前项目本地工作文件 `WORKFLOW.md`（version 2，共 9 个阶段，含三个并行分支、整合与验收）；解析结果为 `status: ready`、`warnings: []`、首个 active 为 `plan`。该文件已在 `.gitignore` 中登记（`git check-ignore -v WORKFLOW.md` 命中 `/WORKFLOW.md`），不会被 Git 跟踪。
- 空状态复制模板已扩充为两个入口：详细三阶段模板和并行任务示例；两者均通过解析、无阶段说明缺失，模板内容包含完整目标/边界/产出/验收和小步骤清单。
- 修复本地 `pnpm run release:minor` 在 pnpm 12 下的打包错误：`npm_execpath` 可能是原生 `pnpm.exe`，发布脚本不再固定用 Node 启动它；新增 `scripts/release-pack.mjs` 并验证 `pnpm run release` 可生成 0.4.0 的完整 `dist` 产物。

## 2026-12-29 0.5.0：「工作流协作」模式合并与自动更新提示

本次版本更新目标：把独立模式包合并进同一个 `dsh-workflow-tracker` 分发包，并改进 Workflow 面板重读与文件变化提示。

- 版本和兼容范围调整为 `0.5.0`、`engines.dsh: ^0.4.0-rc.1`；当前运行的 Desktop DSH 实测版本为 `0.4.0-rc.1`。
- 将原独立模式包中的 `preset-workflow-copilot` 配置完整合并进 tracker 的 `cordis.patch.yml`，保留 `config.id: workflow-copilot`、名称「工作流协作」、persona 文本、内置工具和平台条件。
- 迁移前先从 `desktop` profile 移除独立包 `dsh-workflow-copilot-mode`，避免两个 bundle 同时声明同一 preset；随后重载 tracker。
- 重载后 `plugin_manager` 返回 `application: applied`；`include:preset-workflow-copilot` 与 `include:dsh-workflow-tracker` 均为 `enabled: true`、`fiberPhase: active`，`@deepseek-ai/dsh-agent-preset` 配置列表中存在 `include:preset-workflow-copilot`。
- 面板侧边栏新增粘性顶部项目栏和常驻「重新读取」按钮；面板可见时每 5 秒检查一次 `WORKFLOW.md` 的 revision，窗口重新聚焦、页面恢复可见或点击面板非交互区域时也会立即检查；检测到变化显示顶部更新提示，不自动替换内容或小步骤草稿，点击提示/按钮才重读。
- 自动化测试覆盖新增的模式声明合并、persona 关键边界、工具条件、版本范围、revision 变化判断、交互目标过滤、更新提示渲染和轮询/焦点/可见性接线；当前测试共 **92 项全部通过**。
- 本机重新打包验证使用 `pnpm run release`，生成 `0.5.0` 的 `.tgz`、`.sha256`、便携 zip 和 `latest.json`；自动化页面点击未逐项重做，面板自动更新提示以组件/源码测试和本地经 `application: applied` 重载为验证依据。
- 未执行提交、推送、打标签或 npm 发布；这些操作由用户手动完成。
