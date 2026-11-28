# GOAL_03_PROGRESS｜滚动进度（更新至结项）

- 提交链：`bfd4f12`(GOAL-02 基线) → `15bf961`(M1 修复) → `0019773`(M2-M4) → （M6 文档提交，SHA 见 FINAL_REPORT）
- 测试：**123/123**（GOAL-02 的 109 + dshpoll 8 + petcontroller/anim F03 回归 6）
- M1：G02-F01 异步竞争（dshpoll generation）✓；F02 重连语义（恢复≠状态变化+安全状态+放弃策略）✓；F03 瞬态残留+rect 同帧 ✓；F04 包边界/重复 ID/IPC 校验/重定向/回退死循环 ✓；F05 日志脱敏/守卫清理 ✓；F06 安装器加固 ✓
- M2：功能链 17 步 × asuka-school + asuka-work 全 ok（截图本地 artifacts/goal03/func-*）
- M3：**真实重连闭环 PASS**（drill：polling→applied→degrade→reconnected）；事件到达 PARTIAL（需真实 agent 活动）
- M4：releases/final-candidate（app+tgz+RELEASE_MANIFEST+KNOWN_ISSUES+ACCEPTANCE_CHECKLIST+加固启动器）
- M5：干净副本回归（ci=0/test 123/rc=0）；soak **运行中**（detached，见 SOAK_REPORT）；安全终审完成
- 恢复命令：`git checkout phase/goal-03-final-delivery && npm ci && npm test && node scripts/soak-test.mjs --check`
