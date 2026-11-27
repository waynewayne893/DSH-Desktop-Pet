# P0-3｜现有明日香工程复用分析（P0_ASUKA_ENGINE_REUSE_ANALYSIS）

前提（与用户 2026-11-27 技术背景修正一致）：现有明日香"桌宠"是 **Codex Pets 原生宠物机制**的素材包，不是独立 Windows 桌宠程序。因此不存在"可直接移植的渲染引擎"；复用对象是**素材、图集协议、状态映射、QA 方法论、工具脚本**五类。

## 1. 资产实测核验（本轮流读验证，【已确认】）

| 项 | 值 |
|---|---|
| 图集规格（v2 扩展版） | 1536×2288，8 列 × 11 行，单格 192×208；73 有效帧 + 15 透明空格 |
| 标准动作行（0 基） | 0 idle(6) / 1 右移(8) / 2 左移(8) / 3 挥手(4) / 4 跳跃(5) / 5 failed(8) / 6 waiting(6) / 7 running(6) / 8 review(6) / 9–10 十六方向注视(8+8) |
| 包格式 | 每套仅 `pet.json`（字段：id / displayName / description / spriteVersionNumber=2 / spritesheetPath）+ `spritesheet.webp` |
| chroma | 源条带 `#00FF00` 绿幕（validate_atlas 校验参数在案） |
| 哈希核验 | 三套图集 SHA-256 与交付/验收记录逐字节一致（2026-11-27 实测） |
| 播放语义（Rei 工程对 Codex 内部源码的只读调查转述） | requiredFramesByRow=73；idle 限列 0–5；非循环动作播 3 次回 idle；注视按指针角度 22.5° 就近选择；行触发与任务状态/优先级挂钩（failed/waiting/running/review） |

## 2. 复用分类

### A｜可直接复用
1. **图集与协议**：两套明日香图集 + pet.json 5 字段契约 + v2 帧布局（Rei 工程复用矩阵 A 类：网格/状态协议照搬）。任何 web 渲染器都可用 `background-position` steps() 或 canvas 直接播放。
2. **状态行映射**：9 动作 + 16 注视 + 帧数表 `frames_per_row=[6,8,8,4,5,8,6,6,6,8,8]`——是本插件角色包 Schema 的基准（见 P0-6/T5）。
3. **QA 方法论**：官方脚本流水线（prepare_pet_run / extract_strip_frames / inspect_frames / compose_atlas / validate_atlas --require-v2 / measure_direction_continuity / validate_pet_quality / render_animation_previews）+ 明暗背景边缘检查 + 三人盲检——P3 接入自建渲染器时按同等强度做回归。
4. **本地脚本工具**：`work/phase3_20261025/mix_rows_test.py`（整行 208px 拷贝 + 逐像素/逐格 alpha 断言 + 官方四脚本收口）证明"本地脚本 + 官方校验器"工作流可复制；Rei 工程的 `rei_atlas_tools.py` 是不依赖官方脚本的洁净实现（跨平台 verify/reassemble）。

### B｜需解耦/适配后复用
1. **硬编码路径**：Asuka 制作脚本硬编码官方 skill 缓存绝对路径（`<USER_HOME>\.codex\plugins\cache\openai-curated-remote\work-pets\0.1.6\skills\create-pet`）与 Codex 运行时 Playwright——脱离本机即失效。本工程新脚本一律 `pathlib` + `--root` 参数（Rei 工程红线）。
2. **双形态按行映射**（mixed-test）：行映射换装依赖 Codex 播放器按任务状态选行；在自建 DSH 渲染器中,**状态→行映射由我们自己实现**,反而能完整实现"任务期间战斗服、结束恢复校服"（这正是 Codex 原生机制无法保证、2026-10-29 验收差距所在）。复用方式=沿用其行素材，不复用其"听天由命"的调度。
3. **QA 断言脚本**：与官方脚本耦合，需按 `rei_atlas_tools.py` 模式抽出纯 Python 断言层。

### C｜不可移植/不复用
1. **Codex 原生渲染器/浮窗**：在 app.asar 内，专有，禁止逆向修改；"不得假设 Codex 原生渲染引擎可以直接移植"（用户指令）。
2. **官方 hatch-pet 脚本本体**：MSIX 专有组件，不得复制进本仓库（多份红线）；本工程图集校验用自建洁净工具或只读调用。
3. **Pets 服务/云创建流程**：与 DSH 无关；远端 active 记录≠本机显示（docs/05/06/07 一致结论）。

### D｜硬编码检查结论
- 角色硬编码：Asuka 工程无运行时代码，不存在角色硬编码问题；但其制作脚本硬编码了**路径**（上 B1）。本工程从第一行代码起用"角色资源包 + 配置驱动"（T5 Schema），不内置任何角色常量。

## 3. Rei 工程衔接（未来第二角色）

- Rei 已有 3 套标准图集（校服/白服/黑服 × 57 帧，1536×1872），结构与明日香完全同协议；**阻塞**：163 帧待人工美术终审（`PROJECT_STATUS.md` 2026-11-27），P5 接入前必须等该工程自行完成终审，本工程不代做。
- 其复用矩阵（A/B/C/D 四级）已是跨角色复用的成熟先例，本工程 T5 Schema 直接继承其分类思想。

## 4. 许可与分发限制（硬边界）

- 两套明日香图集与 Rei 全部素材 = EVA 同人衍生，**仅限私有本地使用**；本插件工程（含未来 GitHub 仓库）不得包含可公开再分发的角色素材；仓库保持 Private；发布包（releases/）只允许代码与占位素材。
- 官方工具脚本不随包分发（同上）。

## 5. 结论

可复用度高的三件事：**图集协议（含帧布局/注视/播放语义）、两套已验收素材、QA 方法论**。渲染引擎、窗口管理、状态机是全新代码，但输入格式完全已知——P2 的技术风险集中在 Windows 透明点击穿透窗口与帧动画性能，不在素材侧。
