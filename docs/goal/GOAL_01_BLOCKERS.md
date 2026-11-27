# GOAL_01_BLOCKERS｜阻塞与降级登记

> 规则：每项阻塞必须包含"现象/证据/降级路径/解除条件"。UNVERIFIED 项不等于阻塞，单独列在"待探针"。

## 当前阻塞

（无）

## 待探针（非阻塞，M3 内继续）

| # | 项 | 当前状态（2026-11-27 M1 实测后） | 剩余方法 | 失败时的降级 |
|---|---|---|---|---|
| P-B | DSH 是否暴露会话/任务/工具调用事件 | **部分**：`events` 总线存在（tapable 风格 emit/on/dispatch/bail，PROJ-RT）；无已命名 agent 状态事件；ctx 无 sessions/tasks 服务 | `--dump-config-schema` + 主包静态 dump 搜钩子名；pet-lab 内 events.register 试验 | 联动降级为 MOCK/手动（C-1 允许）；协议与降级逻辑已交付 |

## 已解决（2026-11-27，M1）

| # | 项 | 结论 | 证据 |
|---|---|---|---|
| P-A | DSH 是否向插件暴露原生窗口创建 API | **不存在**（候选键全 access-thrown）→ 浮窗降级生效 | P1_CAPABILITY_PROBE 探针 A（PROJ-RT） |
| P-C | `dsh plugin` 卸载子命令 | 存在：转发 pnpm，add/remove/why 均可用 | 探针 C（PROJ-RT） |
| P-D | pet-lab webServer 端口与绑定 | `127.0.0.1:3080` 仅本机；外部接口连接被拒 | 探针 D 三层证据（PROJ-RT+STATIC） |

## 历史阻塞（已解除/转决策）

（无）
