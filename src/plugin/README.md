# @local/dsh-desktop-pet（Cordis 适配插件）

DSH 桌宠适配插件 V0.1.0-alpha.1。零运行时依赖，ESM。

## 接口（本机 only，由 DSH 内置 webServer 提供）

| 路由 | 说明 |
|---|---|
| `GET <prefix>/health` | 存活与挂载信息（ok/version/uptimeSec/pid/mounts/stateSource） |
| `GET <prefix>/version` | 版本、协议（`dsh-desktop-pet-state/v1`）、状态枚举、ctx 服务名清单（探针用） |
| `GET <prefix>/state` | 当前 Agent 状态快照（协议 v1） |

状态快照字段：`protocolVersion/state/source/updatedAt/expiresAt/note`。`source ∈ MOCK|REAL|UNAVAILABLE`；未知状态降级 `IDLE/UNAVAILABLE`；过期返回 `UNAVAILABLE`。**不包含**会话正文、用户输入、任务文件内容。

## 配置（profile patch `config:`）

| 键 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `enabled` | boolean | `true` | `false` 时 apply 直接返回不挂载 |
| `routePrefix` | string | `/dsh-desktop-pet` | `^\/[a-z0-9][a-z0-9-]{1,63}$`，禁止遮蔽顶层路由 |
| `stateSource` | enum | `MOCK` | 状态来源声明（MOCK/REAL/UNAVAILABLE） |
| `logDir` | string | `<tmp>/dsh-desktop-pet` | JSONL 日志目录（插件仅写此目录与 ownershipDir） |
| `ownershipDir` | string | — | Managed Mode 归属文件目录（D1 契约） |

## 生命周期

- bundle patch 默认 `disabled:true`（安全安装模式）；启用需 profile patch 行或启动级 `--patch` 覆盖。
- 全部路由注册经 `ctx.effect` 包裹，卸载/停用时由宿主回收。
- Managed Mode（M3 接入引擎）：spawn 携带 `--managed --owner <id> --token <uuid>`，stdin 绑定父进程生命周期；插件只清理自己持有的进程句柄（D1 决策）。
