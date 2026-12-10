# P1_CAPABILITY_PROBE｜宿主能力探针 A/B/C/D 结论

日期：2026-11-27。探针方法：静态调查（`--dump-config-schema`、既有插件样本、前会话主包 dump 留档）+ 运行时只读枚举（插件 `/probe` 端点，pet-lab 实跑，cycle 4）。

三值结论定义：`存在`（运行时实证可用）/ `不存在`（运行时实证不可用或抛出）/ `无证据`（未找到，但未穷尽）。

## 探针 A｜原生浮窗/窗口创建 API → **不存在**（降级路径生效）

运行时实测（`/probe`，PROJ-RT）：候选键 `electron / desktopHost / windowManager / window / windows` 全部 **access-thrown**——Cordis ctx 为 fiber 代理，未知键访问抛异常，宿主未向插件暴露任何窗口创建 API。

- `ctxOwnKeys` 实测仅 `["fiber"]`；`webServer`(object) / `effect`(function) / `logger`(function) / `events`(object) 可达。
- 影响：浮窗不做主路径（GOAL §6 既定）；桌宠窗口由独立引擎负责（架构 B 不变）。
- 结论定级：**不存在**（运行时实证，非推测）。

## 探针 B｜Agent 会话/任务事件接口 → **无证据（部分发现）**

- `events` 服务**存在**且为 tapable 风格事件总线：原型成员实测 `dispatch, parallel, emit, serial, bail, waterfall, register, unregister, on, once`（PROJ-RT）。
- 但 `sessions / session / tasks / taskEvents / conversation / tools / eventBus / bus` 全部 access-thrown：ctx 上**没有**直接的会话/任务状态服务。
- 未发现任何已命名、已文档化的 agent 状态事件；**不得虚构事件名**（GOAL §8 T2 红线）。
- 影响：真实状态联动（M3 T2）继续以两条路径调查：① `events.emit/on` 的已知钩子语义（ tapable 风格,配合 `--dump-config-schema` 与主包静态 dump 找钩子名）；② 宿主 webServer 暴露的既有只读 API。在此之前状态来源保持 `MOCK`/`UNAVAILABLE`，桌宠侧协议与降级逻辑照常交付（架构 C-1 允许）。
- 结论定级：事件总线存在（PROJ-RT）；agent 状态事件**无证据**（未穷尽静态 dump 的钩子名清单）。

## 探针 C｜`dsh plugin` 卸载子命令 → **存在**

`dsh plugin --help` 实测：转发 pnpm，`add/remove/why` 可用；三轮 `remove` 均成功且依赖清零（P1_TEST_REPORT §5）。PROJ-RT。

## 探针 D｜webServer 监听边界 → **存在（仅本机）**

三层证据：

1. netstat 实测：监听 socket 仅 `127.0.0.1:3080`，无 `0.0.0.0`/`[::]`（PROJ-RT）。
2. CLI 帮助（STATIC）：`--host` 仅接受本机接口字面地址，**通配地址被拒绝**。
3. 外部接口连接实测：对非回环本机接口 IP 的 `:3080` 连接 curl exit 7（连接被拒）（PROJ-RT）。

结论：宿主 webServer 天然仅本机可达；插件状态 API 的暴露面 = 本机进程。**随机路由前缀不作为认证机制**（GOAL §6 红线维持）——安全边界依赖"仅本机绑定 + 最小元数据载荷"（无会话正文/用户输入/文件内容，结构上保证），见 DECISION_LOG D6。

## 汇总表

| 探针 | 结论 | 证据分级 | 对架构的影响 |
|---|---|---|---|
| A 原生窗口 API | 不存在 | PROJ-RT | 浮窗降级生效；引擎独立（B 方案不变） |
| B agent 状态事件 | 总线存在；状态事件无证据 | PROJ-RT + STATIC | M3 联动继续调查；MOCK/UNAVAILABLE 降级路径有效 |
| C 插件卸载命令 | 存在 | PROJ-RT | 生命周期闭环可自动化 |
| D 监听边界 | 仅本机 | PROJ-RT + STATIC | 状态 API 暴露面=本机；IPC 备选路径不必要 |
