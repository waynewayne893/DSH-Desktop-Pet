# GOAL_01_PROGRESS｜执行进度（滚动更新）

> 恢复指引：新会话先读 GOAL_01_HANDOFF.md 的"恢复执行所需命令"，再读本文件"下一任务"。

## 当前快照（每次提交后更新）

- 里程碑：**M2 完成**（2026-11-27）→ **M3 进行中**（DSH 联动 + 多角色平台）
- 分支：`phase/goal-01-v0.1.0`
- M1 提交：`d04015b07e5964bfb1f84f94a73ef22eb83a7790`（本地=远程已核对）
- 环境：node 24.19.0 / npm 11.17.0 / Electron 45.5.0（锁定）/ DSH 0.2.2-rc.5

## 已完成

- [x] A 阶段：F01–F04 + GOAL 六件套（`94f5986`）
- [x] M1：插件 + pet-lab 隔离 + 三轮循环 + 探针 A-D（`d04015b`；docs/p1/×3）
- [x] M2-T1：Electron spike 全过（D2 选型确认；scaleFactor 2.01 / ready 167ms / 内存基线 ~295MB）
- [x] M2-T2/T3：共享协议模块（atlas/anim/manifest）+ 引擎（窗口/托盘/调度/managed/设置/角色注册表）+ **61/61 单测**
- [x] M2-T4：Asuka 双形态本地导入（SHA-256 对账一致）+ 原创占位角色包生成（1536×2288 同协议）
- [x] M2-T5：交互与设置（拖拽/点击/双击/gaze/托盘/尺寸/穿透开关/设置持久化+损坏恢复）
- [x] M2-T6：真机 GUI 证据 ×9（三角色三帧互异）+ Managed Mode 27ms 自退 + 单实例 4ms 拒斥
- [x] M2 治理文档：docs/p2/P2_TECH_SELECTION.md + TEST_MATRIX M2 行 + HANDOFF 更新

## 进行中

- [ ] M3-T1：Agent 状态协议（复用插件 state.js 协议 → 引擎映射 DSH 状态→动画/形态）

## 下一任务

1. M3-T2：真实 DSH 状态适配调查（P-B 继续：`--dump-config-schema` + 主包 dump 搜 events 钩子名；pet-lab 实测 events.register）。没有真实事件则按 C-1 交付部分联动 + 手动控制。
2. M3-T3：通信与降级（引擎侧 HTTP 轮询器：限频/超时/去重/迟滞/断线降级，127.0.0.1 only）。
3. M3-T4：多角色平台（占位角色已入库；导入校验/防御已实现——补齐角色切换的托盘联动测试与版本管理 index.json）。
4. M3-T5：Rei 接入准备文档（适配规范，不接素材）。
5. M3 提交 → M4（稳定性/性能/安全/RC 打包）。

## 里程碑历史

| 日期 | 里程碑 | Commit | 备注 |
|---|---|---|---|
| 2026-11-27 | A | `94f5986` | F01–F04 + GOAL 记录建立 |
| 2026-11-27 | M1 | `d04015b` | 插件+隔离+探针全过；docs/p1/×3 |
| 2026-11-27 | M2 | （见 VERSION_INDEX alpha.2 行） | 引擎+双形态+GUI 证据；docs/p2 选型记录 |
