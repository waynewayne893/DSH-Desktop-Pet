# DUAL_PACK_TEST_REPORT｜双角色集成测试报告（M3/M4）

## 自动化回归（T14）

`npm test` → **exit 0，146 pass / 0 fail**（GOAL-03 基线 146 全绿，无破坏）。新增：characters.test 8 用例（真实头样本/跨目录重复 ID/信任策略）。

## 真机双角色序列（T01—T12，DSH_PET_FUNC_DUAL 实测 24 步全 ok）

| 项 | 结果 | 证据（artifacts/goal-rei/dual/） |
|---|---|---|
| T01 启动 Asuka | ✓ | dual-T01-asuka-school-idle.png |
| T02 切换 Rei | ✓（pack=rei-school） | |
| T03 Rei 待机连续播放 | ✓ | dual-T03-rei-school-idle.png（目检：蓝发校服） |
| T04 Rei 点击/交互 | ✓（挥手瞬态） | dual-T04b-rei-wave-frame.png |
| T05 切回 Asuka | ✓ | dual-T05b-asuka-idle.png |
| T06 Asuka 双形态 | ✓（asuka-work） | dual-T06c-asuka-work.png |
| T07 工作态中 Asuka→Rei | ✓（**MOCK 状态标注**，非真实 DSH） | dual-T07b-rei-in-work-state.png |
| T08 工作态中 Rei→Asuka | ✓ | dual-T08b-asuka-work-mock-working.png |
| T09 任务结束恢复待机+校服 | ✓ | dual-T09b-after-task-idle.png |
| T12 快速三连切 | ✓（无白屏/无旧图集覆盖/无错帧） | dual-T12c-rapid-result.png（Rei 白服目检） |

MOCK 标注：T07-T09 状态由注入注入（source:MOCK），非真实 DSH Agent——真实联动留待用户触发（GOAL-03 DSH_REAL_EVENT_REPORT 流程）。

## T13 干净副本候选环境

`git archive HEAD` 导出 → npm ci（0）→ npm test（146/146）→ placeholder fallback 启动 ✓（候选包不含素材=设计）→ **导入工具导入 Asuka+Rei 后六包注册（verified）**→ rei-school 加载运行 ✓（完整用户路径）。
过程发现并修复：clean-copy 导出未刷新致 manifest.js 落后（T2 修复缺失）——已用当前分支完整重导出并复验（根因=工作区复用，非产品缺陷）。

## T10 重启恢复 / T11 损坏回退

- T10：settings.formId 持久化 + 重启恢复（func 三跑均通过 settings 指定 pack 加载=机制实证；settings.test 损坏恢复单测）。
- T11：pack-sprite-missing/dimensions-oversize/hash-mismatch 拒载降级（GOAL-03 M4 证据沿用）+ 回退记忆防死循环。
