# GOAL_03_DSH_REAL_EVENT_REPORT｜真实 DSH 联动闭环（M3）

## 证据分级

| 项 | 级别 | 证据 |
|---|---|---|
| 事件名契约（agent/status 等 5 事件） | STATIC | 宿主 API 目录（app.asar，GOAL-01 P-B） |
| 监听器注册（ctx.on ×5 + 心跳） | PROJ-RT | pet-lab 插件日志 `agent-listeners-registered`（GOAL-01/02 实测） |
| 状态接口→引擎轮询→动画 | PROJ-RT | reconnect drill：`dsh-state-applied` 来自真实 pet-lab HTTP |
| **真实宿主事件到达（agent/status 等）** | **REAL-HOST：UNVERIFIED** | 需要 pet-lab 内真实 agent 活动（模型调用授权留给用户）；不伪造 |

## 断线恢复真实闭环（PASS，REAL 本地通信）

`scripts/reconnect-drill.sh` 实测序列（engine JSONL）：
`dsh-polling-on → dsh-state-applied(UNAVAILABLE，来自运行中的 pet-lab) → [kill pet-lab] dsh-degraded（pet 继续渲染）→ [restart pet-lab] dsh-reconnected`

- 轮询 1s / 重连 2s / 放弃窗 90（诊断 env）；生产默认 5s/30s/12。
- 模拟通信测试（无 DSH）：dshpoll 8 单测（同状态恢复/异状态/反复中断/关闭期间返回/安全状态/放弃）。
- **两类测试分开记录**：本 drill = 真实本地 HTTP；dshpoll = 注入 fetch 模拟。

## 多 Agent 聚合（PROJ-RT，mock 事件全场景）

agents.test 9 用例：A工作B空闲→WORKING；双工作→WORKING；A结束B继续→WORKING；全结束→UNAVAILABLE(待机)；审批/错误优先级（错误>审批>工作）；TTL 衰减；无 id 折叠 unidentified（不伪造身份）；异常退出清理。

## 限制（如实）

- 插件启用时已存在的活动 Agent：agent/created 只对启动后创建的 agent 到达；已有 agent 的初始状态无快照查询接口（STATIC 未见）→ 首个 agent/status 转换前状态为 UNAVAILABLE。不伪造初始快照。
- 真实事件到达需要一次真实 agent 活动：输出最小操作说明（部署计划 §健康检查），由用户批准/亲自触发。


## 最简用户操作流程（真实 Agent 事件到达验收——需您亲自触发，模型调用由您授权）

1. `dsh plugin --profile pet-lab add "<abs>eleasesinal-candidatepp\plugin\local-dsh-desktop-pet-0.1.0-rc.3.tgz"`
2. pet-lab `cordis.patch.yml` 行 enabled:true → `dsh --profile pet-lab --no-open`
3. 启动桌宠引擎（托盘勾选"状态来源：DSH 联动"）
4. 打开 `http://127.0.0.1:3080`（pet-lab Web UI）→ 新建会话 → 发送一条真实任务（产生 agent/created + agent/status running）
5. 核对（任务运行中）：`curl http://127.0.0.1:3080/dsh-desktop-pet/state` → state:WORKING source:REAL；桌宠动画切工作行 + 战斗服
6. 任务结束后：state 回 IDLE；桌宠回校服
7. 事件原始记录：`%TEMP%\dsh-desktop-pet\plugin.log.jsonl`（agent-event 到达与聚合 note）

## 证据升级规则
以上全部核对通过 = P-B2 解除 = DoD #7/#8 升 REAL-HOST；仅部分通过则记录实际到达的事件集，未到达的保持 PARTIAL。
