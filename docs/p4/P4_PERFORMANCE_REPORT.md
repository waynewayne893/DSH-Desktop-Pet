# P4_PERFORMANCE_REPORT｜M4 性能测试报告（2026-11-27）

方法与阈值见 `docs/p4/P4_PERF_PLAN.md`（测量前固化）。钩子：`DSH_PET_PERF=1`（`app.getAppMetrics()` 每 5s 采样 + 帧推送间隔统计）。原始数据：`artifacts/m4/perf-result.json`、`artifacts/m4/soak/perf-result.json`（本地）。

## 1. 结果 vs 阈值

| 指标 | 阈值 | 实测（60s 动画运行） | 判定 |
|---|---|---|---|
| 冷启动 | ≤3000ms | readyMs ≈ 167ms（spike 实测） | **PASS** |
| 空闲/动画内存（主进程 RSS） | ≤450MB | 133.9 → 133.1MB（60s 无增长） | **PASS**（进程合计含 GPU/Utility/Tab ~295MB，spike 基线） |
| 动画播放 CPU（合计） | ≤12% | **0.2%** 均值 | **PASS** |
| 帧调度稳定性 | p95 ≤120ms | **85ms**（718 帧推送，标称 80ms+6%） | **PASS** |
| 10min soak 内存增长 | ≤30MB | **+0.5MB**（131.1→131.6）；CPU 0.23%；p95 86ms；7181 帧 | **PASS（缩短版）** |
| 8h soak | 原规划 | **未执行** | **UNVERIFIED**（本会话时长限制；无泄漏趋势的 10min 证据仅作参考，不得宣称 8h 结论） |

## 2. 备注

- 软件渲染模式（禁用硬件加速，spike 决策）；GPU 进程存在但为软件路径。
- 帧推送为"变化才推"（key 去重），718 帧/60s ≈ 12fps 与 12.5fps 调度一致。
- GPU 占用：软件渲染下无独立 GPU 利用率采样（UNVERIFIED；如需精确 GPU 数据须另行工具）。
