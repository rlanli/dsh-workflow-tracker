# 开发与维护

本文档面向插件维护者，不属于插件功能概述。

## 本地开发安装

在维护机上可直接链接当前源码目录：

```powershell
dsh plugin --profile web add "link:E:/Work/ds_work/dsh-workflow-tracker"
```

`dsh plugin` 会把参数转发给 pnpm；请确保 `pnpm` 在 `PATH` 中。DSH Desktop 自带 pnpm 但未默认加入 `PATH` 时，可先将其 `bin` 目录加入当前终端，或使用已配置 pnpm 的终端。

## 代码结构

- `index.js`：DSH 插件入口。
- `lib/service.js`：宿主侧服务、配置与会话工作目录解析；快照透传 `prompt` / `prompts`、`shortPrompt` / `shortPrompts`（每个 active 阶段各一份）与推进/回撤结果；Remote 方法为 `getState`、`getFlowState`、`getSource`、`saveSource`、`rollbackHistory`、`advanceStage`、`rollbackStage` 和 `setStageChecklist`。`getSource` / `saveSource` 按需处理整份源码，保留未解析原文并校验 revision，不把源码放进轮询快照。`getFlowState` 在流程加载时维护每文件最多 `historyLimit` 个（默认 10）的内存历史版本，`rollbackHistory` 负责恢复并保留可再次回滚的当前版本；面板操作只同步基线，不追加历史。
- `lib/workflow.js`：version 1/2 YAML 解析、并行分支组状态校验、正文 `### 执行清单` 小步骤解析与保字节写回、完整/简短提示词生成、保字节状态写入，以及带依赖级联的步骤回撤。
- `client.js`：右侧栏面板 UI、“流程 / 提示词 / 源码”三页签、并行组/分支进度视图、多 active 分支切换、顶部“总览”按钮与点击展开的紧凑标题关系图浮层、提示词独立页、步骤行内标记完成、页签切换保留流程滚动位置、阶段小步骤展开与编辑、源码整文件视图、保存后按外部更新提示加载流程、历史版本选择与回滚、完整/简短提示词切换、粘性顶部重读栏、可见时自动检查更新并提示、已完成阶段回撤按钮、客户端注册与交互。
- `cordis.patch.yml`：bundle 补丁，同时声明 `dsh-workflow-tracker` 面板和 `preset-workflow-copilot` DSH agent 模式；模式声明已合并，不再单独分发 `dsh-workflow-copilot-mode`。
- `vendor/yaml`：随包内置的 `yaml` 2.9.1（ISC，保留 LICENSE），因此无需额外下载运行时依赖。
- `scripts/install-workflow.ps1`：Windows 便携包离线安装脚本。
- `scripts/release.mjs`：版本递增、测试、构建和便携包生成。
- `scripts/release-pack.mjs`：根据 `npm_execpath` 选择 Node 入口或原生包管理器可执行文件进行 `pack`。
- `.github/workflows`：CI 与标签驱动的 npm 发布、GitHub Release 工作流。

## 测试

纯 Node 测试不需要启动 DSH。使用 Node.js 24（本机验证使用 v24.22.3；当前运行 DSH 为 `0.4.0-rc.1`）：

```powershell
cd E:\Work\ds_work\dsh-workflow-tracker
npm test
```

当前共 109 项自动化测试，覆盖：

- version 1 三阶段样例解析、提示词自包含字段与前置条件；并行分支组示例文件解析与完整汇合流程；
- version 2 并行分支组解析（分支内顺序、分支间独立、全部分支完成后汇合）、多 active、`A → [B1→C1→D1, B2→C2, B3→C3→D3→E3] → F` 完整流程、分支切换与按钮/反馈文案、组件渲染树；
- 回撤：version 1 线性级联、跳步时目标恢复为 `pending`、version 2 分支内/汇合后/组前阶段的级联回退、同组其它分支不受影响、错误码与字节保真；
- 面板动态内容使用稳定 key，顶部提示出现/消失、切换三页签或切换分支时不会重挂载步骤条；切换流程、提示词、源码页签时恢复各视图之前的滚动位置；
- 中文与英文正文标题、缺失说明兜底；
- LF/CRLF/BOM/注释的字节保留，最后阶段结束、跳过中间 `done` 和边缘状态文案；version 2 一次推进修改多个 status 时同样保字节；
- 陈旧版本、陈旧阶段、多 active 未指定分支、非法 schema、嵌套并行组、重复 id、非法分支/流程块状态、正文标记只读降级；
- 宿主服务的路径限制、缺失文件、并发串行化、超大文件与只读降级回绝；version 2 快照的每分支提示词与按所选分支推进/回撤；Remote 方法描述符包含流程历史、源码读取/保存、`rollbackStage` 和 `setStageChecklist`；
- 阶段正文小步骤清单解析、代码围栏隔离、面板与外部编辑兼容、自由勾选/取消、新增/修改/删除/排序、缺失小节插入、空阶段紧邻下一 H2、CRLF/BOM 保留、revision 并发校验、生成后超过 1 MiB 的拒绝，以及小步骤不会改变阶段状态；
- 完整提示词中的最新清单、简短提示词按第一条未勾选小步骤推进、全部勾选后的等待提示、并行分支简短提示词与 `shortPrompt` / `shortPrompts` 快照；
- 面板小步骤展开、编辑/排序回调、只读模式禁用编辑、完整/简短提示词切换和复制目标；可访问名称包含任务文本、编辑/保存期间忙碌禁用、编辑时禁止收起、稳定草稿 uid、草稿跨无关 revision 保留、同阶段冲突提示与取消重载、只读/阶段列表变化时编辑状态清理；
- 三页签 Header 的当前页与刷新/更新提示、顶部“总览”按钮与浮层标题关系图的分支节点选中、步骤点击选中分支与行内完成按钮的禁用/忙碌状态、提示词独立页的分支选择/完整与简短切换/复制；
- 源码面板：按需读取、始终可编辑、缺失文件新建、保存/重载、加载与错误状态、未保存标记、草稿在视图切换后保留、revision 冲突保留草稿并禁止保存；宿主 `getSource` / `saveSource` 返回源码与诊断快照、允许修复解析失败文件、缺失文件只能以 `null` revision 创建、超限/非法输入拒绝与保存后回读校验；`getState` 快照不携带源码；保存源码不立即替换流程快照；
- 流程历史：`getFlowState` 仅在源码变化时归档上一版、按 revision 去重、遵守 `historyLimit`，面板操作只同步基线、源码保存不立即产生历史；`rollbackHistory` 恢复并回读目标版本、归档被替换版本、支持再次回滚、拒绝陈旧写入和不存在条目；
- 顶部重读栏的粘性样式、revision 变化检测、可点击更新提示、可见性/焦点/面板点击触发；切回流程触发外部更新检查，不用源码保存结果直接覆盖流程；
- 三阶段详细模板与并行任务示例模板解析（含目标/边界/产出/验收/清单完整性）、空状态两个复制入口和对应中英文文案；
- 发布前标签校验、OIDC 发布步骤、npm 版本完整性比较及产物校验。
- 发布脚本在 pnpm 12 下兼容 `npm_execpath`：JS 入口通过 Node 执行，原生 `pnpm.exe` 直接执行，避免把可执行文件当作脚本解析。
- 合并后的 bundle 补丁同时声明面板和 `workflow-copilot` 模式，保留 persona 的授权、验收、审查和状态推进边界，以及内置工具的平台条件。

宿主文件队列与 GUI 验收记录见 [ACCEPTANCE.md](ACCEPTANCE.md)。

## 发布构建

`pnpm run release` 会运行测试并在 `dist/` 生成 `.tgz`、SHA-256、`latest.json` 与便携 zip（Windows 使用系统 `tar.exe`，Linux/macOS 使用 `zip` 命令）。`pnpm run release:patch`（或 `:minor`、`:major`）先递增版本再打包。

推送 `v*` 标签会触发 npm 自动发布和 GitHub Release。完整的发布、OIDC 配置、多机更新与回滚步骤见 [DISTRIBUTION.md](DISTRIBUTION.md)；DSH 升级适配记录见 [UPGRADE-0.4.md](UPGRADE-0.4.md)，当前兼容性及复核方法见 [COMPATIBILITY.md](COMPATIBILITY.md)。

首次发布时的真实故障、误判过程、解决方案和下次检查清单见 [RELEASE-LESSONS.md](RELEASE-LESSONS.md)。
