# DSH 版本兼容性（当前：`^0.4.0-rc.1`）

整理日期：2026-12-29（Asia/Shanghai）。

## 当前结论（插件 `0.5.0` 及以后）

- 从本版本起，`engines.dsh` 为：

  ```text
  ^0.4.0-rc.1
  ```

- 已在本机 Desktop DSH **`0.4.0-rc.1`** 上验证：同一个 bundle 同时加载 `dsh-workflow-tracker` Host/Client 面板和 `preset-workflow-copilot` 模式声明；两个插件行均为 `enabled: true`、`fiberPhase: active`，且没有重复的 `workflow-copilot` 模式声明。
- 旧的独立模式包 `dsh-workflow-copilot-mode` 已从当前 `desktop` profile 移除；新的模式声明合并进 `dsh-workflow-tracker` 的 `cordis.patch.yml`，不再单独分发。
- `0.3.x` 与 `0.4.0-alpha.*` 不再在本包的支持范围内。旧版 DSH 可能不认识随包提供的 agent preset 声明；本版本没有在旧运行时上验证这一组合。
- 不要用版本豁免绕过 `engines.dsh` 检查。确实需要支持旧 DSH 时，应先做隔离验证，或把面板和模式拆成两个独立 bundle，而不是放宽版本范围。

## 兼容范围含义

| DSH 版本 | 是否在 `^0.4.0-rc.1` 范围内 |
|---|---|
| `0.4.0-alpha.2` | 否（早于 `0.4.0-rc.1`） |
| `0.4.0-rc.1` | 是，已在当前 Desktop 环境验证 |
| `0.4.0` / `0.4.x` | 是，范围内的后续 0.4 版本 |
| `0.5.0` | 否 |

## 本版本验证记录

验证环境：Windows、DESKTOP 当前 Node 24 运行时、DSH `0.4.0-rc.1`。

| 检查 | 结果 |
|---|---|
| `dsh-workflow-tracker` Host/Client 行 | `active` |
| `preset-workflow-copilot` 行 | `active`；`config.id` 为 `workflow-copilot`，名称为「工作流协作」 |
| 独立模式包 `dsh-workflow-copilot-mode` | 已从 desktop profile 移除，仅保留原始工作区文件作为迁移参考 |
| 模式声明内容 | 与独立模式声明一致：persona 授权边界、内置工具列表、平台条件表达式均保留 |
| 面板顶部重读栏与自动变化提示 | 自动化测试覆盖 revision 检测、可见/焦点触发、提示按钮和草稿保护；本机已重载插件，未逐项人工点击页面 |
| 源码显示与编辑 | 自动化测试覆盖按需读取、始终可编辑、保存后的流程更新提示、缺失文件新建、revision 冲突与错误文件修复；本机已重载插件 |
| 流程历史与回滚 | 自动化测试覆盖流程加载归档、面板操作不追历史、默认 10 个上限、恢复及再次回滚；历史仅保留在当前运行内存 |
| 三页签与总览布局 | 自动化测试覆盖流程/提示词/源码页签、顶部总览浮层、分支联动选择、页签切换滚动位置、提示词独立复制页和步骤行内标记完成；本机已重载插件 |
| 自动化测试 | 109 项通过（当前仓库） |

模式选择器属于 DSH 的会话创建界面。当前已运行的会话可能不会自动变成新模式；新建会话后应在模式选择器中看到「工作流协作」。如果没有显示，先确认 profile 中没有旧的 `dsh-workflow-copilot-mode` 包，再检查 `preset-workflow-copilot` 行是否为 active。

## 下次升级时怎样复核

1. 在隔离的 `DSH_HOME` 中安装目标 DSH 版本，再安装本插件包。
2. 检查 `--dump-config` 中存在 `id: dsh-workflow-tracker` 和 `id: preset-workflow-copilot`。
3. 启动 Web/Desktop 会话，确认 Workflow 标签仍可打开并读取项目 `WORKFLOW.md`。
4. 新建会话，在模式选择器确认「工作流协作」可见，且旧独立模式包不存在。
5. 运行 `npm test`，确认面板、工作流状态机、小步骤、提示词、打包和模式声明回归通过。
6. 需要时在实际页面验证顶部重读栏、更新提示、清单编辑和并行分支切换。

## 历史记录

- 2026-12-27：插件 `0.2.3` 曾在 `0.3.0-rc.5` 与 `0.4.0-alpha.2` 上做过仅面板运行时的隔离验证，`engines.dsh` 当时为 `^0.3.0-rc.5 || ^0.4.0-alpha.2`。该记录不覆盖本版本合并后的 agent preset 声明，因此不作为当前支持承诺。
- 相关文档：[发布流程复盘](RELEASE-LESSONS.md)、[升级到 0.4.0-alpha.2 的历史记录](UPGRADE-0.4.md)、[开发与维护](DEVELOPMENT.md)。
