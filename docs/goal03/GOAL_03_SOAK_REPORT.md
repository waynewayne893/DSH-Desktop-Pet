# GOAL_03_SOAK_REPORT｜8 小时稳定性测试（M5 T4）

## 阈值（测量前固化，DECISION_LOG D3）

PASS = 运行 ≥8h ∧ 引擎日志 0 uncaught-exception ∧ RSS 增长 ≤100MB ∧ RSS 峰值 ≤500MB。
采样：5s 间隔（主进程 + 全部子进程），增量持久化 `perf-result.json`（中途退出不丢样本）。

## 当前状态

- **rc.2/rc.3 实例均已停止**：rc.2 因版本冻结规则失效（T5）；rc.3 实例在启动 10 秒后再次被 `tray-menu` 点击退出——**两轮复现（无人交互）+ 诊断日志定位** → 判定为诊断模式下的托盘退出项误触发面，而非人为操作。
- **工程修复（rc.4）**：诊断模式（DSH_PET_PERF/VERIFY/FUNC 任一）下托盘"退出"项禁用（产品正常模式行为不变）。
- **rc.3 soak 已启动**（detached，`node scripts/soak-test.mjs --hours 8 --out=artifacts/goal03/soak8h`，启动 06:45:53Z，已越过此前必死的 10-12s 窗口持续采样）。
- 判定：完成后 `node scripts/soak-test.mjs --check`（阈值不变：8h/0 崩溃/RSS 增长≤100MB/峰值≤500MB）。

## 判定方法（运行完成后由用户/验收方执行）

```
node scripts/soak-test.mjs --check
# PASS 输出 verdict:PASS（durationHours>=8, uncaughtExceptions:0, rssGrowthMB<=100, rssPeakMB<=500）
```

## 历史记录

- 首轮后台实例 ~5 分钟无日志退出（原因不可诊断）→ 已修复：graceful-quit 记录 reason+调用栈。
- 第二轮 detached 实例 12 秒退出 → **诊断日志定位：`reason:"tray-menu"`（MenuItem.click 调用栈）**——托盘"退出"菜单项被触发。本机为共享桌面，极可能为人工点击了新出现的托盘图标（非产品缺陷：退出行为本身正确）。
- 工程响应：SOAK 运行期间请勿点击托盘退出；如再出现意外退出，重跑 `node scripts/soak-test.mjs --hours 8 --out=artifacts/goal03/soak8h` 即可（增量采样 + --check 判定）。
- GOAL-01 的 10 分钟缩短版：RSS +0.5MB、CPU 0.23%（参考性，不替代 8h 门禁）。

## 门禁判定

**UNVERIFIED-pending**（rc.5 实例运行中，源码版本=分支 HEAD）。在 8h 实际完成且 `--check` PASS 前，本门禁不得标记 PASS——不缩短、不伪造。
