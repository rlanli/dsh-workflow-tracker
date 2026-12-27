# DSH 版本兼容性（0.3.0-rc.5 与 0.4.0-alpha.2）

整理日期：2026-12-27（Asia/Shanghai）。

## 结论

- 从插件版本 `0.2.3` 起，`engines.dsh` 为：

  ```text
  ^0.3.0-rc.5 || ^0.4.0-alpha.2
  ```

- 已在真实的独立 DSH 运行时中验证 `0.3.0-rc.5` 和 `0.4.0-alpha.2`：插件可安装、组合、启动、注册 Host RPC 并下发 Client bundle。
- 本次只修改版本声明、测试和文档；`client.js`、`lib/`、`index.js` 的运行时代码未因兼容性而改写。
- 不需要为了使用本插件把 DSH 降级；同一份 `dsh-workflow-tracker@0.2.3` 可以同时安装在这两个 DSH 版本中。

## 先确认“正式 0.3.0”

截止整理时，npm 上**没有精确的 `0.3.0` 正式版**。`@deepseek-ai/dsh` 的 dist-tags 为：

```text
latest: 0.3.0-rc.5
next:   0.4.0-rc.1
alpha:  0.4.0-alpha.3
```

因此本文把“正式渠道 0.3.0”按实际 latest 的 `0.3.0-rc.5` 处理。`^0.3.0-rc.5` 按 SemVer 也会接受以后发布的 `0.3.0`、`0.3.x`；但本机没有正式 `0.3.0` 包，未来它真正发布后应重新跑一次验证，不能把 rc.5 的测试结果当成对最终版的无条件验证。

## 两个版本整体差别大吗

DSH 自身在两个版本之间有较多变化；已安装的 `0.4.0-alpha.2` 升级索引包含 Agent 工厂、事件名、Session 存储、Workspace 环境、Cordis 关联键、客户端命令、滚动标记等调整。但对本插件实际使用的窄接口，差别不大：

| 插件使用的接口 | 0.3.0-rc.5 | 0.4.0-alpha.2 | 兼容性结论 |
|---|---|---|---|
| Manifest `engines.dsh`、`dsh.bundle.patch`、`dsh.client` | 支持 | 支持 | 只需放宽版本范围 |
| Host `sessions.get(sessionId)` | 存在 | 存在 | 插件已按返回值判空，行为兼容 |
| Host `ctx.get('workingDirectory').get(session)` / `session.header.cwd` | 存在 | 存在 | 读取签名与本插件用法兼容 |
| Typert Remote service（`ctx.reflect.provide`、`typertRemote`、远程方法描述符 v1） | 存在；协议类型声明与 alpha.2 一致 | 存在 | RPC 实际调用通过 |
| Client `sidebarRightTabs.register` | 存在 | 存在 | `id/kind/priority/title/guide` 等字段在两边均可用 |
| Client `slots.inject` / `slots.register` | 类型声明一致 | 类型声明一致 | 兼容 |
| Client `locale.bind` / `locale.register` | 存在 | 存在 | 兼容 |
| Client `connection` 注入与 RPC 调用 | 存在 | 存在；类型声明补充了 Context 接口 | 插件只使用 `connection.rpc.call`，兼容 |

`workingDirectory` 在 alpha.2 增加了可选执行主机参数和 `setHost` 等能力，`sidebarRightTabs`/`connection` 的类型文件也有增量变化；这些变化是扩展性的，没有移除或改变本插件调用的签名。`dsh-client-ui-slots` 与 `dsh-typert-protocol` 的声明在两边完全相同。

## 实际验证记录

隔离测试使用独立 `DSH_HOME` 和临时 profile，不修改当前桌面 profile：

| 检查 | 0.3.0-rc.5 | 0.4.0-alpha.2 |
|---|---|---|
| DSH 运行时来源 | npm `@deepseek-ai/dsh@0.3.0-rc.5`（663 个依赖） | 已安装的 Desktop 随附 `0.4.0-alpha.2` |
| 带双版本 `engines.dsh` 的临时插件安装 | 成功 | 成功 |
| `dsh --dump-config` 包含插件行 | 是 | 是 |
| Web profile 启动 | 成功，服务监听并打印地址 | 成功，服务监听并打印地址 |
| 页面包含 `dsh-workflow-tracker/client.js` | 是 | 是 |
| Client bundle 下载 | HTTP 200；包含 `sidebarRightTabs`、`slots.inject`、标签 ID | HTTP 200；相同 |
| Host RPC 探针 `workflowTracker/getState`（不存在的会话） | HTTP 200，返回插件自己的 `SESSION_NOT_FOUND` | HTTP 200，返回插件自己的 `SESSION_NOT_FOUND` |
| 与 DSH 版本无关的插件测试（Node 24.22.3） | 65 项通过 | 同左 |

Host RPC 返回 `SESSION_NOT_FOUND` 而不是“无此服务/方法”，证明 Host 插件和 Typert 网关在 rc.5 中已实际注册；页面下发并由服务器输出的 Client bundle 包含正确的注册代码，证明 rc.5 识别了该插件的客户端入口。完整的 GUI 点击流程没有在 rc.5 上重新逐项复测；运行时源码没有改变，现有 GUI 验收记录见 [ACCEPTANCE.md](ACCEPTANCE.md)。本次验证范围是“可安装、可加载、RPC 可用、Client 资源可下发”，不是对每个按钮在 rc.5 上的重新验收。

## 版本范围含义

`^0.3.0-rc.5 || ^0.4.0-alpha.2` 的 SemVer 检查结果（用 `semver` 实际验证）：

| DSH 版本 | 是否接受 |
|---|---|
| `0.3.0-rc.4` | 否 |
| `0.3.0-rc.5` | 是 |
| `0.3.0`（尚未发布） | 是 |
| `0.3.x` | 是 |
| `0.4.0-alpha.1` | 否 |
| `0.4.0-alpha.2` | 是 |
| `0.4.0-alpha.3` / `0.4.0-rc.1` | 是（范围内，但本次未单独做运行时验证） |
| `0.4.0` | 是 |
| `0.5.0` | 否 |

旧范围 `^0.4.0-alpha.2` 不接受任何 `0.3.x`；这是旧版本无法在 rc.5 上激活的直接原因。更旧的 `0.3.0-rc.4` 不在本版本支持范围内；此前 `0.1.x` 的 0.3.0-rc.4 兼容属于历史版本，不作为 0.2.3 的支持承诺。

## 下次升级时怎样复核

1. 在隔离的 `DSH_HOME` 中安装目标 DSH 版本，再安装本插件。
2. 检查 `--dump-config` 中存在 `id: dsh-workflow-tracker`。
3. 启动 web profile，确认页面能加载 `dsh-workflow-tracker/client.js`。
4. 用不存在的会话调用 `workflowTracker/getState`，应返回结构化的 `SESSION_NOT_FOUND`；如果返回未知服务/方法或页面没有 bundle，则说明接口已变化，不能只放宽 `engines.dsh`。
5. 需要时在实际 GUI 中走一遍 Workflow 面板的打开、复制和推进流程；宿主服务与文件写入已由 65 项自动化测试覆盖。

相关文档：[发布流程复盘](RELEASE-LESSONS.md)、[升级到 0.4.0-alpha.2 的历史记录](UPGRADE-0.4.md)、[开发与维护](DEVELOPMENT.md)。
