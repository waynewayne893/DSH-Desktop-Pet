# GOAL_03_SOAK_REPORT｜8 小时稳定性测试（M5 T4）

## 阈值（测量前固化，DECISION_LOG D3）

PASS = 运行 ≥8h ∧ 引擎日志 0 uncaught-exception ∧ RSS 增长 ≤100MB ∧ RSS 峰值 ≤500MB。
采样：5s 间隔（主进程 + 全部子进程），增量持久化 `perf-result.json`（中途退出不丢样本）。

## 当前状态

- **实例运行中（detached，脱离会话存活）**：启动 `2026-11-28T06:14:03Z`，目标 8h（至 ~14:14Z）。
- 启动方式：`node scripts/soak-test.mjs --hours 8 --out=artifacts/goal03/soak8h`
- 引擎日志：`%APPDATA%\dsh-desktop-pet\logs\engine-2026-11-28T06-14-03-*.jsonl`

## 判定方法（运行完成后由用户/验收方执行）

```
node scripts/soak-test.mjs --check
# PASS 输出 verdict:PASS（durationHours>=8, uncaughtExceptions:0, rssGrowthMB<=100, rssPeakMB<=500）
```

## 历史记录

- 首轮后台实例 ~5 分钟无日志退出（原因不可诊断）→ 已修复为退出原因+调用栈日志（graceful-quit 事件），soak 脚本改为 detached spawn（脱离会话）。首轮退出最可能为会话工具链清理进程组（环境因素）。
- GOAL-01 的 10 分钟缩短版：RSS +0.5MB、CPU 0.23%（参考性，不替代 8h 门禁）。

## 门禁判定

**UNVERIFIED-pending**（运行中）。在 8h 实际完成且 `--check` PASS 前，本门禁不得标记 PASS——不缩短、不伪造。
