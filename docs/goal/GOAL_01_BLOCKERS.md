# GOAL_01_BLOCKERS｜阻塞与降级登记

> 规则：每项阻塞必须包含"现象/证据/降级路径/解除条件"。UNVERIFIED 项不等于阻塞，单独列在"待探针"。

## 当前阻塞

（无）

## 待验证（非阻塞；等真实 agent 活动或真机使用时确认）

| # | 项 | 当前状态（2026-11-27 M3） | 解除条件 | 失败时的降级 |
|---|---|---|---|---|
| P-B2 | 真实 `agent/status` 事件到达验证 | 监听器已在 pet-lab 内注册成功（`ctx.on` × 5 事件，PROJ-RT）；事件名契约有宿主 API 目录 STATIC 证据（agent/status={agent,status:idle\|running} 等） | pet-lab 内产生真实 agent 活动（打开会话/主控真机验收），插件日志出现 `agent-event` 到达记录 | 若事件载荷与目录不符 → 适配器按 unknown 降级 UNAVAILABLE（已实现）；联动降级手动（C-1） |

## 已解决（2026-11-27，M1+M3）

| # | 项 | 结论 | 证据 |
|---|---|---|---|
| P-A | 原生窗口 API | 不存在（access-thrown）→ 浮窗降级生效 | P1_CAPABILITY_PROBE 探针 A（PROJ-RT） |
| P-C | 插件卸载命令 | 存在（pnpm 转发 remove） | 探针 C（PROJ-RT） |
| P-D | webServer 监听边界 | 127.0.0.1 仅本机（三证据） | 探针 D（PROJ-RT+STATIC） |
| P-B（事件总线存在性） | `events` 服务与钩子语义 | **已解决**：ctx.on 可注册；宿主事件名已获 STATIC 证据（agent/status、agent/error、approval/request、agent/created/disposed、agent/inbox/*、turn/*）；适配器 v0.2 落地 | app.asar 字符串证据 + pet-lab 注册成功（PROJ-RT） |

## 历史阻塞（已解除/转决策）

（无）
