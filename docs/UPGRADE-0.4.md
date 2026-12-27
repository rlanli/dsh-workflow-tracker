# DSH 0.4.0-alpha.2 兼容性修复

> 后续更新：从插件 `0.2.3` 起，`engines.dsh` 已放宽为 `^0.3.0-rc.5 || ^0.4.0-alpha.2`，重新同时支持 DSH `0.3.0-rc.5` 和 `0.4.0-alpha.2`；当前兼容性及实测记录见 [COMPATIBILITY.md](COMPATIBILITY.md)。本文其余内容是 `0.1.1` 升级时的历史记录。

## 现象与根因

- 更新前实测运行版本：DSH `0.3.0-rc.4`。
- 更新后运行版本：DSH `0.4.0-alpha.2`。
- 更新后插件没有激活：右侧栏无 Workflow 标签/指南卡，实时 Client 槽位无 Workflow 注册；Host 插件管理器也没有该启用行，`workflowTracker` 服务不可用。用户文件 `WORKFLOW.md` 未被改动。
- 根因是插件清单的版本声明陈旧：插件 `0.1.0` 的 `engines.dsh` 为 `^0.3.0-rc.4`。SemVer 的 `^0.3.x` 范围不包含 `0.4.0-alpha.2`，DSH 在版本兼容检查阶段就跳过了 bundle，因此这不是运行时代码接口损坏。

## 修复

- 插件版本：`0.1.0` → `0.1.1`。
- `engines.dsh`：`^0.3.0-rc.4` → **`^0.4.0-alpha.2`**（按运行版本作为下界，不使用版本豁免绕过）。
- 重新组合 `desktop` profile 后，DSH 重新载入同一个 `link:E:/Work/ds_work/dsh-workflow-tracker` 包；`web` profile 的 `link:` 依赖保持不变。
- 运行时源码（`client.js`、`lib/service.js`、`lib/workflow.js`、`index.js`）未因本次升级改动，因为对照升级指南和实时接口后没有发现本次涉及的破坏性变更；`WORKFLOW.md` 数据保持原样。

## 升级指南核对

按已安装 DSH `0.4.0-alpha.2` 的 `docs/upgrade-guide/README.md`，从 `0.3.0-rc.4` 之后逐版检查 `v0.3.0-rc.4`、`v0.4.0-alpha.1`、`v0.4.0-alpha.2` 的摘要，并核对与插件直接相关的条目：

- 已阅读 `v0.4.0-alpha.1/cordis-associate-colon/guide.zh.md`：变化针对 `inject`/`ctx.get()` 等里的关联服务键（如 `remote.<namespace>` → `remote:<namespace>`）。插件只使用属性访问 `ctx.connection.rpc.call(...)` 与独立服务键 `sessions`、`workingDirectory`、`connection`、`slots`、`locale`、`sidebarRightTabs`，没有使用关联子服务的点号键，因此无需迁移。
- `v0.4.0-alpha.1` 的其他条目涉及 Agent 创建/工厂、压缩、作业 `detach`、模型目录、Forge、工作区存储/环境、日程/Webhook、子代理等；插件均未使用这些接口或数据。
- `v0.4.0-alpha.2` 的条目涉及 Agent 创建、客户端命令、Conversation 滚动标记、timer 服务、CUA helper、Workspace Files、Forge、输入触发器、PTC runtime、Session 搜索、团队默认项等；插件未注入/调用这些接口。插件不注入 `timer`，不调用 Workspace Files Remote，也不使用 Forge 或会话搜索。
- 实际运行时的侧栏槽位与客户端标签仍以同一 `sidebarRightTabs.register` + `sidebar.right.pane.tab` 方式工作，见下方验证。

## 修复后验证

| 检查 | 结果 |
|---|---|
| 清单 | `@local/dsh-workflow-tracker@0.1.1`，`engines.dsh: ^0.4.0-alpha.2`；中英文 locale 与图标资源未改。 |
| Desktop 组合 | `plugin_manager set_bundle` 结果 `application: applied`；`include:dsh-workflow-tracker` 为 `enabled: true`、`fiberPhase: active`。 |
| Client 注册 | 实时 `sidebar.right.pane.tab` 参与者包含 `@local/dsh-workflow-tracker/workflow`，`active: true`。 |
| 真实 GUI | 更新后的 Desktop 窗口直接显示 Workflow 面板，读取并展示原有 `WORKFLOW.md` 的状态 `1/3`、第一阶段 done、第二阶段 active、第三阶段 pending，以及当前阶段的完整提示词预览；见 [升级后实拍](screenshots/workflow-0.4-alpha.2.png)。 |
| 回归测试 | 使用新版运行时随附的 Node `v24.22.3` 与 pnpm `11.28.5` 重新运行，当时的 28 项全部通过（解析、提示词、保字节写入、服务并发/错误、客户端状态文案与模板）。 |
| 数据完整性 | 修复与复验未改动工作流文件；SHA-256 仍为 `DCFD7B95…2A96C62E`，状态仍为 `done / active / pending`。 |
| 测试限制 | 本次成功地在更新后的 GUI 观察了真实加载、宿主读取与面板渲染；CUA 在更新后的 Electron 上无法以非系统输入点击独立右侧 WebContents，系统输入审批又超时，因此没有在升级后的 GUI 里重复实点复制/推进。这两条共享的 RPC/写入路径由当时的 28 项回归测试覆盖，并且运行时代码未改。 |

## 回滚/后续

- 若 DSH 后续升至 `0.5.x`，需重新确认接口并更新 `engines.dsh`；不要通过版本豁免掩盖不兼容。
- 当前 `0.2.3` 支持 `0.3.0-rc.5` 及 `0.4.0-alpha.2`；`0.3.0-rc.4` 及更旧环境不在支持范围内，应为旧环境保留历史插件版本，而不是强制加载范围外代码。
