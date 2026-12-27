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
- `lib/service.js`：宿主侧服务、配置与会话工作目录解析；快照透传 `prompt`、`prompts`（每个 active 阶段一份）与推进/回撤结果；Remote 方法为 `getState`、`advanceStage` 和 `rollbackStage`。
- `lib/workflow.js`：version 1/2 YAML 解析、并行分支组状态校验、提示词生成、保字节状态写入，以及带依赖级联的步骤回撤。
- `client.js`：右侧栏面板 UI、并行组/分支进度视图、多 active 分支切换、已完成阶段回撤按钮、客户端注册与交互。
- `vendor/yaml`：随包内置的 `yaml` 2.9.1（ISC，保留 LICENSE），因此无需额外下载运行时依赖。
- `scripts/install-workflow.ps1`：Windows 便携包离线安装脚本。
- `scripts/release.mjs`：版本递增、测试、构建和便携包生成。
- `.github/workflows`：CI 与标签驱动的 npm 发布、GitHub Release 工作流。

## 测试

纯 Node 测试不需要启动 DSH。使用 Node.js 24（与运行中的 DSH 0.4.0-alpha.2 一致的运行时为 v24.22.3）：

```powershell
cd E:\Work\ds_work\dsh-workflow-tracker
npm test
```

当前共 65 项自动化测试，覆盖：

- version 1 三阶段样例解析、提示词自包含字段与前置条件；并行分支组示例文件解析与完整汇合流程；
- version 2 并行分支组解析（分支内顺序、分支间独立、全部分支完成后汇合）、多 active、`A → [B1→C1→D1, B2→C2, B3→C3→D3→E3] → F` 完整流程、分支切换与按钮/反馈文案、组件渲染树；
- 回撤：version 1 线性级联、跳步时目标恢复为 `pending`、version 2 分支内/汇合后/组前阶段的级联回退、同组其它分支不受影响、错误码与字节保真；
- 面板动态内容使用稳定 key，顶部提示出现/消失或切换分支时不会重挂载步骤条和当前阶段卡片（防止滚动位置丢失）；
- 中文与英文正文标题、缺失说明兜底；
- LF/CRLF/BOM/注释的字节保留，最后阶段结束、跳过中间 `done` 和边缘状态文案；version 2 一次推进修改多个 status 时同样保字节；
- 陈旧版本、陈旧阶段、多 active 未指定分支、非法 schema、嵌套并行组、重复 id、非法分支/流程块状态、正文标记只读降级；
- 宿主服务的路径限制、缺失文件、并发串行化、超大文件与只读降级回绝；version 2 快照的每分支提示词与按所选分支推进/回撤；Remote 方法描述符包含 `rollbackStage`；
- 发布前标签校验、OIDC 发布步骤、npm 版本完整性比较及产物校验。

宿主文件队列与 GUI 验收记录见 [ACCEPTANCE.md](ACCEPTANCE.md)。

## 发布构建

`pnpm run release` 会运行测试并在 `dist/` 生成 `.tgz`、SHA-256、`latest.json` 与便携 zip（Windows 使用系统 `tar.exe`，Linux/macOS 使用 `zip` 命令）。`pnpm run release:patch`（或 `:minor`、`:major`）先递增版本再打包。

推送 `v*` 标签会触发 npm 自动发布和 GitHub Release。完整的发布、OIDC 配置、多机更新与回滚步骤见 [DISTRIBUTION.md](DISTRIBUTION.md)；DSH 升级适配记录见 [UPGRADE-0.4.md](UPGRADE-0.4.md)，当前双版本兼容性及复核方法见 [COMPATIBILITY.md](COMPATIBILITY.md)。

首次发布时的真实故障、误判过程、解决方案和下次检查清单见 [RELEASE-LESSONS.md](RELEASE-LESSONS.md)。
