# P4_PERF_PLAN｜M4 性能阈值与测量方法（测量前固化，2026-11-27）

> 规则（GOAL §9 T2）：先定阈值后测量；测试失败不得无依据降标；无法完成的项如实记录时长与缺口。

## 1. 阈值（Electron 45.5.0 / 软件渲染 / 本机 200% DPI 基线）

| 指标 | 测量方法 | 阈值 | 依据 |
|---|---|---|---|
| 冷启动（ready→窗口可见） | 主进程 readyMs + 窗口 ready-to-show | ≤ 3000 ms | spike ready 167ms；窗口加载余量 |
| 空闲内存（进程合计 RSS） | `app.getAppMetrics()` 每 5s 采样 | ≤ 450 MB | spike 实测 ~295MB（Browser+GPU+Utility+Tab）+50% 余量 |
| 动画播放内存 | 同上（动画运行时窗口） | ≤ 500 MB | 空闲阈值 + 一次性图集解码（1536×2288 RGBA ≈ 14MB） |
| 空闲 CPU（合计 percentCPUUsage） | 同上采样均值 | ≤ 5%（单核归一） | Electron 常驻进程预期 |
| 动画播放 CPU | 动画运行 60s 采样均值 | ≤ 12% | 12.5fps 小幅 drawImage 预期 |
| 帧调度稳定性 | tick 推送间隔分布（60s） | p95 ≤ 120ms（标称 80ms） | setInterval 抖动容差 +50% |
| 长时运行（soak） | 计划 8h；本会话执行 10min 缩短版 | 10min 内 RSS 增长 ≤ 30MB 且无泄漏趋势 | 8h 无法在本会话完成 → 如实标注未完成门限 |

## 2. 测量方法

- 钩子：`DSH_PET_PERF=1`（env 门控，与 DSH_PET_VERIFY 同模式）——启动正常引擎，60s 内每 5s 采样 appMetrics + frame 间隔，写 `artifacts/m4/perf-result.json` 后自退。
- soak：`DSH_PET_PERF=1 DSH_PET_PERF_MS=600000`（10min 缩短版）。
- 冷启动：perf-result 内 readyMs 字段（app.whenReady → window ready-to-show）。

## 3. 判定

- 全部达标 → M4-T2 PASS。
- 超标 → 记录超标项 + 定位原因 + 修复或明确降级理由（禁止无依据降标）。
- 8h soak → UNVERIFIED（留待 Codex 真机验收或后续会话补测）。
