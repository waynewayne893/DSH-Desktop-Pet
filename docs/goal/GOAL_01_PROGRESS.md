# GOAL_01_PROGRESS｜执行进度（滚动更新）

> 恢复指引：新会话先读 GOAL_01_HANDOFF.md 的"恢复执行所需命令"，再读本文件"下一任务"。

## 当前快照（每次提交后更新）

- 里程碑：**M4 完成，GOAL-01 结项 = PARTIAL**（2026-11-27）
- 分支：`phase/goal-01-v0.1.0`
- 提交链：A=`94f5986` → M1=`d04015b` → M2=`e5e85a3` → M3=`8ef8ac4` → M4=（HEAD，见 FINAL_REPORT）
- 环境：node 24.19.0 / npm 11.17.0 / Electron 45.5.0（锁定）/ DSH 0.2.2-rc.5
- RC：`releases/dsh-desktop-pet-0.1.0-rc.1.tgz` sha256 `a9acfa2cfef3c065a12e43e6dc1cbfea2e092e8237c9c46965c69195042fc904`（51 文件，本地）

## 已完成（累计）

- [x] A / M1 / M2 / M3（见里程碑历史）
- [x] M4-T2：性能实测全阈值 PASS（CPU 0.2%、p95 85ms、RSS 平稳、启动 167ms）
- [x] M4-T3：故障演练（缺 spritesheet 降级、损坏 tgz 拒装、DSH 失效降级、单实例）+ soak 10min PASS（8h UNVERIFIED 如实标注）
- [x] M4-T4：安全审查（npm audit 0 漏洞、依赖面最小、R1–R13 更新）docs/p4/P4_SECURITY_REVIEW.md
- [x] M4-T5：RC 打包（build-rc.mjs → 51 文件 + SHA256SUMS + install/start/import-asuka 脚本）
- [x] GOAL_01_FINAL_REPORT.md 结项（PARTIAL：P-B2 事件到达 + 8h soak 为待真机项）

## 下一步（等待主控/真机）

- 主控独立 GitHub 验收 + Codex 真机终审（建议清单见 FINAL_REPORT §8）。
- 真实 agent 事件到达验证（P-B2）：pet-lab 内真实活动一次即可解除。
- 8h soak 挂机复测。

## 里程碑历史

| 日期 | 里程碑 | Commit | 备注 |
|---|---|---|---|
| 2026-11-27 | A | `94f5986` | F01–F04 + GOAL 记录建立 |
| 2026-11-27 | M1 | `d04015b` | 插件+隔离+探针全过；docs/p1/×3 |
| 2026-11-27 | M2 | `e5e85a3` | 引擎+双形态+GUI 证据；docs/p2 选型记录 |
| 2026-11-27 | M3 | `8ef8ac4` | 联动+降级+多角色+Rei 指南；78 单测 |
| 2026-11-27 | M4 | （HEAD） | 性能/安全/RC/结项报告；PARTIAL 结项 |
