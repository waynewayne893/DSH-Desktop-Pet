# GOAL_03_DECISION_LOG

## D1（2026-11-28）｜Managed Mode 保持实验性未交付
插件按配置路径 spawn 引擎 = 任意命令执行接口（GOAL-03 明禁）。审计确认插件从不 spawn（lifecycle.js 无调用方）。裁定：Independent Mode 为唯一交付路径；engine 端 stdin 契约保留（27ms 自退实测）。**依据**：GOAL-03 §M1 F04。**影响**：插件 README/FIX_MATRIX 明确标注。

## D2（2026-11-28）｜不引入 electron-builder
评估结论：新工具链（+依赖树、首次构建下载量大）、产出未签名 exe（SmartScreen 拦截，收益有限）、打包配置与沙盒环境磨合风险。源码运行包已 7 步闭环验证可用。**裁定**：保留源码运行包；RELEASE_MANIFEST 明确声明形态；不混淆 exe。**依据**：GOAL-03 §M4"不引入高风险依赖"。

## D3（2026-11-28）｜soak 阈值预先固化
PASS = 运行 ≥8h + 引擎日志 0 uncaught-exception + RSS 增长 ≤100MB + RSS 峰值 ≤500MB。判定工具 `node scripts/soak-test.mjs --check`（采样频率 5s，增量持久化）。

## D4（2026-11-28）｜soak 退出可观测性
GOAL-03 首轮 soak 于 ~5 分钟无日志退出（原因不可诊断）→ gracefulQuit 增加 reason+调用栈日志（修复）；soak 脚本改为 detached spawn（脱离会话存活）。首轮退出最可能为会话工具链对进程组的清理（环境因素，非产品缺陷——修复后 detached 实例持续运行）。
