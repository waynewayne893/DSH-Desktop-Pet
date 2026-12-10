# CHARACTER_COMPATIBILITY_MATRIX｜角色兼容性矩阵

## 形态 × 动作支持

| 动作（引擎状态） | Asuka（73 帧扩展） | Rei（73 帧扩展） | 说明 |
|---|---|---|---|
| idle（row 0, 6 帧） | ✓ | ✓ | 两协议独立对齐 |
| moving 右移（row 1, 8 帧） | ✓ | ✓ | |
| moving 左移 | **镜像右移**（flipForLeft） | **真实左移帧**（row 2，movingLeft 状态——引擎协议扩展） | Rei 素材含真实左移 |
| waving（row 3, 4 帧 ×3） | ✓ | ✓ | |
| jumping（row 4, 5 帧 ×3） | ✓ | ✓ | |
| error（row 5, 8 帧 ×3） | ✓ | ✓ | |
| waiting（row 6, 6 帧） | ✓ | ✓ | |
| working（row 7, 6 帧） | ✓ | ✓ | |
| review（row 8, 6 帧 ×3） | ✓ | ✓ | |
| gaze 16 方向（row 9-10） | ✓（方向序待人工校准） | ✓（文件名即角度，校准可信度更高） | |
| **总帧数** | 73 | 73（57+16） | **独立再推导，非套用** |

## 形态清单

| 角色 | 形态 | pack id | 素材状态 |
|---|---|---|---|
| 明日香 | 校服 | asuka-school | ACCEPTED（GOAL-01 验收素材） |
| 明日香 | 白色战斗服 | asuka-work | ACCEPTED |
| 绫波丽 | 校服 | rei-school | **CANDIDATE** |
| 绫波丽 | 白色战斗服 | rei-white | **CANDIDATE** |
| 绫波丽 | 黑色战斗服 | rei-black | **CANDIDATE** |

## 引擎协议扩展（GOAL-REI-01 M2）

- `manifest.states.movingLeft`：真实左移帧行（引擎优先使用，缺失时回退 mirror-flip）——**向后兼容**（Asuka 无 movingLeft 仍走 flip）。
- `manifest.js` states 白名单/行号边界同步扩展（gaze rows 须为真实图集行且每行 ≥8 帧）。

## DSH 状态映射（跨角色统一）

DSH 协议 10 态 → 动画/服装映射由 PetController 统一处理（角色无关）：IDLE→idle、WORKING/THINKING/TOOL_CALLING→working+工作形态、WAITING_APPROVAL→waiting、ERROR→error 瞬态、SUCCESS→review 瞬态。Rei 无 Asuka 式双服装语义 → 工作态保持当前 Rei 形态并播放 working 行（GOAL-REI-01 §4 单形态规则）。
