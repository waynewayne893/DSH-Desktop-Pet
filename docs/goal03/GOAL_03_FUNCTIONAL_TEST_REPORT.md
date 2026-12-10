# GOAL_03_FUNCTIONAL_TEST_REPORT｜功能验证（M2）

## 自动化回归

`npm test`（node --test "tests/**/*.test.mjs"）→ **exit 0，123 pass / 0 fail**（GOAL-02 基线 109 + GOAL-03 新增 14）。

## 功能链真机演练（DSH_PET_FUNC=1，17 步自动证据链）

| 步骤 | 内容 | asuka-school | asuka-work |
|---|---|---|---|
| 01-17 | idle→暂停→截图→恢复→挥手→截图→穿透开→截图→穿透关恢复→隐藏→显示→1.5x→截图→跳跃→截图→复原→终帧 | **17/17 ok** | **17/17 ok** |

- 证据：`artifacts/goal03/func-asuka-school/`、`func-asuka-work/`（17 PNG × 2，本地；校服/战斗服截图哈希互异：`d999f61e…` vs `62fdd7b7…`）。
- 穿透恢复：tray 独立窗口保证可达（代码路径演练 + 人工清单项）。
- 演练过程中暴露并修复：paused 帧 rect 缺失（回归测试已固化）。

## Asuka 素材核对（只读，未修改）

- 导入对账：asuka-school `51ecce0097b0…` / asuka-work `0d4024945ca4…`（与交付 SHA256SUMS.txt 一致）。
- 布局协议：1536×2288 = 8 列 × 11 行 × 192×208；framesPerRow=[6,8,8,4,5,8,6,6,6,8,8]（57 动作帧 + 16 注视 = 73 有效帧；15 透明空格）——单测固化（atlas.test）。
- 换装动画保持：petcontroller 集成用例覆盖（工作期手换/边沿重评估/瞬态跨包）。
