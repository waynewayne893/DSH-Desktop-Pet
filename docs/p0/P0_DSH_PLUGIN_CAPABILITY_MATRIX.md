# P0-2｜DSH 插件能力矩阵（P0_DSH_PLUGIN_CAPABILITY_MATRIX）

> **⚠️ AUDIT-01 F04 证据分级修正（2026-11-27，GOAL_01_DECISION_LOG D3）**：本文写作时使用的"VERIFIED"混杂了多种证据来源，按下表重新分级。原文保留，**以本修正表的等级为准**。
>
> 等级定义：
> - **HIST-RT**：既有插件（GitManager / eva-skins）的历史运行证据（本机桌面部署验收、真机反馈）——真实但非本项目运行时证据。
> - **HIST-STATIC**：既有插件的静态源码/配置证据（package.json、patch 文件、源码引用）。
> - **STATIC-DSH**：DSH 主程序侧静态证据（主包 dump、CLI --help、schema）。
> - **PROJ-RT**：本项目在 pet-lab 内的运行时实测证据（P1 起才可能产生）。
> - **INFERENCE**：工程推断。**UNVERIFIED**：无证据。
>
> 原文等级 → 修正等级：§2 表中全部 "VERIFIED" → **HIST-RT 或 HIST-STATIC**（见修正表）；"VERIFIED（能力存在）"（文件系统/子进程行）→ **HIST-RT + INFERENCE**（能力在 Node 运行时客观存在，但"插件策略上可用"属推断）；本文任何条目在 P1 探针产出 PROJ-RT 证据前，不得作为本项目功能实现的充分依据。

证据等级：【VERIFIED】=本机实物/验收记录直接证据；【PARTIAL】=有部分实物证据但不完整；【UNVERIFIED】=无证据；【UNSUPPORTED】=有明确反证。
所有样本证据已只读复制到 `references/dsh-plugin/`，原件未动。

## 1. 插件机制总览【VERIFIED】

DSH 插件 = **Cordis（@deepseek-ai/cordis 4.x）bundle**，ESM Node 包，入口导出 `apply(ctx, config)`，可用 `inject` 声明服务依赖。

| 机制 | 证据 |
|---|---|
| 包内声明 | `package.json` 的 `dsh.bundle.patch` 指向 `cordis.patch.yml`（GitManager 与 eva-skins 均如此） |
| 安装 | CLI：`dsh plugin --profile <name> add <tarball|目录> [--ignore-scripts]`；实验安装 exit 0，自动写入 profile `package.json` 依赖 + `dsh.profile.bundles` + pnpm 安装（GitManager 安装计划） |
| 启用/停用 | profile `cordis.patch.yml` 的 insert row（`id/name/disabled/config`）；仅 profile patch 中的 row 可被 Web 插件页寻址切换；只存在于 bundle patch 的 row 不可寻址（"unaddressable"，Activation Fix Plan 根因分析，含 dsh-plugin-manager 源码行号引用） |
| 生命周期 | `ctx.effect(()=>…)` 注册副作用并可返回清理函数（GitManager plugin.js、eva-skins `ctx.effect(()=>()=>journal("host-plugin-stopped"))`） |
| 版本约束 | `package.json` 的 `engines.dsh`（eva-skins：`">=0.2.0-rc.1 <0.3.0-0"`）与 `peerDependencies.@deepseek-ai/cordis` |
| Web 管理页 | Web Plugins 页（运行中的 profile；可切换 bundle 与可寻址 row）；本机 Web UI 地址形如 `http://127.0.0.1:<port>`（记录值 51685 / 57106，端口随会话变化） |

## 2.1 逐条等级修正表（F04；与 §2 原表行对应）

| 原条目 | 原等级 | 修正等级 | 修正依据 |
|---|---|---|---|
| ctx.tools.register 注册 agent 工具 | VERIFIED | **HIST-RT**（GitManager 桌面部署 8 工具运行时注册） | 历史验收记录，非本项目运行时 |
| ctx.webServer.register HTTP 路由/静态资源 | VERIFIED | **HIST-RT**（eva-skins 109 资源 HTTP 200 真机反馈） | 同上 |
| ctx.logger 日志 | VERIFIED | **HIST-RT** | 同上 |
| 客户端 UI 注入（dsh.client.inject + ModuleLoader） | VERIFIED | **HIST-STATIC + HIST-RT**（package.json 字段 + 真机反馈确认槽位） | 混合来源 |
| 客户端 DOM/样式操控 | VERIFIED | **HIST-RT** | eva-skins 真机 |
| 文件系统/子进程访问 | VERIFIED（能力存在） | **HIST-RT（execFile 先例）+ INFERENCE（插件策略可用性）** | 需 P1 在 pet-lab 内 PROJ-RT 复核 |
| CLI `dsh plugin add` 安装面 | VERIFIED | **HIST-RT（lab profile 实验 exit 0）+ PROJ-RT 预留** | GOAL-01 已实测 `dsh --version`/`--help`（PROJ-RT 局部确认 CLI 可用） |
| profile patch 行启停机制 | VERIFIED | **HIST-STATIC + HIST-RT**（Activation Fix 源码行号 + 部署验收） | 混合来源 |
| 插件创建独立浮窗 | UNVERIFIED | **UNVERIFIED（维持）** | 仍无证据 |
| 会话/任务事件总线 | UNVERIFIED | **UNVERIFIED（维持）** | 仍无证据 |
| 卸载子命令 | PARTIAL | **UNVERIFIED（降级）** | 原判 PARTIAL 缺直接证据；`dsh plugin` remove 存在性列入 M1 探针 P-C |

> DSH 版本补充（PROJ-RT，2026-11-27）：`dsh --version` = **0.2.2-rc.5**（exe FileVersion 双源一致），高于原文记录的 0.2.1-rc.3 / 0.2.2-rc.1。

## 2. 宿主服务（插件 ctx 可用面）——按实物证据

| 服务/能力 | 等级 | 证据 |
|---|---|---|
| `ctx.tools.register(tool)` 注册 agent 工具（name/description/parameters JSON Schema/output render/execute/timeoutMs） | VERIFIED | GitManager 8 个只读工具在桌面 profile 运行时注册成功（FINAL_PASS 验收） |
| `ctx.webServer.register({prefix,…})` 在 DSH 内置 Web 服务上挂载 HTTP 路由/静态资源 | VERIFIED | eva-skins 四套开机动画路由（109 资源全部 HTTP 200）+ `/eva-skins-version`、`/eva-skins-health` 诊断路由 |
| `ctx.logger` 日志 | VERIFIED | eva-skins mount 失败告警；GitManager audit |
| 客户端 UI 注入：`dsh.client.inject` 槽位 + `platform:"web"`，客户端 bundle 用 `window.__ModuleLoader__.load` 包装，导出 `name/inject/apply` | VERIFIED | eva-skins package.json `dsh.client.inject:["@deepseek-ai/dsh-client-ui-theme"]`；运行反馈确认槽位 `conversation.input.left`（list 型，session 作用域）存在 |
| 客户端 DOM/样式操控（皮肤、装饰层、开机动画遮罩） | VERIFIED | eva-skins：`<html data-unit02>` 属性、样式表、装饰层、three.js 开机动画 |
| 文件系统/子进程访问（Node 全量） | VERIFIED（能力存在） | GitManager 用 execFile 跑 git；eva-skins host 写临时目录日志。**策略上应视为高危能力，本插件自我约束不用**（见 P0-5） |
| 插件创建**独立浮窗**（Electron BrowserWindow 等） | UNVERIFIED | 无任何样本插件创建过窗口；主包含 Electron API 但未发现暴露给插件 ctx 的证据。P1 专项探针 |
| DSH 会话/任务生命周期事件总线（session start/end、task state 变更通知） | UNVERIFIED | 两个样本插件均未使用；未见 ctx 事件面文档/代码证据。P1 专项探针 |
| 读取其他插件的工具调用/会话内容 | UNVERIFIED（默认按"不可"设计） | 无证据 |
| 卸载 | PARTIAL | 机制存在（CLI/plugin-manager/patch row disabled）；本机未见卸载验收记录；`dsh plugin` 的 remove 子命令存在性未验证 |

## 3. 插件形态与用途映射（对本项目）

| 形态 | 能做什么 | 对桌宠项目的意义 |
|---|---|---|
| 宿主插件（Cordis，Node 侧） | 注册工具、挂 HTTP 路由、读写自身目录、生命周期钩子 | **状态适配器 + 渲染进程管理器**：提供状态查询端点、拉起/守护渲染进程、随 DSH 退出清理 |
| 客户端 UI 插件（web 注入） | 在 DSH 窗口内部绘制 UI/动画 | 只能出现在 DSH 窗口内，**不能成为浮在桌面的桌宠**；可作为附加彩蛋或降级形态 |
| 独立渲染进程（插件 spawn 或用户手动启动） | 透明置顶点击穿透窗口 + 图集动画 | **桌宠本体的真正载体**（方案 B，见 P0-4） |

## 4. 安装/启停/卸载流程（P1 将按此执行，全部有样本先例）

1. 发布 tarball（GitManager 模式：`npm pack` + SHA256 清单 + 版本化 releases 目录）。
2. `dsh plugin --profile <实验室profile> add <tgz> --ignore-scripts`（先在非 desktop profile 验证）。
3. 需要启用时写入 profile patch row（`disabled:false`）或经 Web 插件页操作（可寻址 row）。
4. 卸载/回滚：patch row `disabled:true` → 移除依赖（恢复备份的 profile `package.json`/`cordis.patch.yml`）。**安装前必须备份 profile 四文件**（GitManager 安装计划的门禁模式）。

## 5. 结论

- DSH 具备承载桌宠适配插件的**已验证最小能力集**：Cordis 生命周期 + HTTP 路由 + 工具注册 + 客户端注入。
- 两个关键缺口（浮窗创建权限、任务事件总线）均为 UNVERIFIED，不阻塞"独立渲染进程 + 插件适配"主方案，但决定 P4 状态联动的实现深度。
- 不得宣称的 capability：插件直接开浮窗、监听任意会话事件、跨插件通信、自动换装式 Codex 图集切换接口（后者属于 Codex Pets 域，与 DSH 无关）。
