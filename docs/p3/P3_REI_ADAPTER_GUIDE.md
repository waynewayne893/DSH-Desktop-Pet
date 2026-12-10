# P3_REI_ADAPTER_GUIDE｜Rei 角色包适配规范与接入说明

> 状态门（GOAL-01 §8 T5 / AGENTS §1）：Rei 正式素材尚未完成独立人工美术终审（163 帧，Rei 工程 PROJECT_STATUS.md 2026-11-27）。
> 本指南只定义**适配规范**；不修改原 Rei 工程、不将其候选素材纳入任何发布包、不标记正式接入完成。该外部依赖不阻塞引擎与多角色平台。

## 1. Rei 图集协议事实（STATIC，来自 P0_ASUKA_ENGINE_REUSE_ANALYSIS）

- Rei 已有 3 套标准图集（校服/白服/黑服 × **57 帧**，**1536×1872**）——与 Asuka 同协议但为**标准版**：8 列 × 9 行、无注视行。
- 帧数表推算：`framesPerRow: [6,8,8,4,5,8,6,6,6]`（9 行，合计 57；无 16 方向注视帧）。
- 与 v2 扩展版差异：缺 rows 9–10（gaze）；manifest 的 `states.gaze` 段应省略或 `driver:null`。

## 2. 适配步骤（终审通过后执行）

1. 获取已终审素材包（ Rei 工程交付目录），核对工程内 SHA256SUMS（如有）或自行计算。
2. 复制到 `assets/characters/<rei-xxx>/pack/spritesheet.webp`（`assets/` 不入库，与 Asuka 同规则）。
3. 编写 `dsh/character.manifest.json`：
   - `id` 与目录名一致（`^[a-z0-9-]{2,32}$`）；
   - `atlas.cell = {192,208}`、`atlas.framesPerRow = [6,8,8,4,5,8,6,6,6]`（9 行标准版）；
   - `states`：九个动作行映射与 Asuka 相同（fallback/idle/moving/waving/jumping/error/waiting/working/review）；**省略 gaze** 或 `{"driver": null}`；
   - `assets_integrity["pack/spritesheet.webp"] = <sha256>`；
   - `source`: 素材来源与权利声明（未终审素材不得填"正式"字样）。
4. 校验：`validateManifest` 通过 + 引擎日志无 `pack-manifest-invalid` / `pack-sprite-hash-mismatch`。
5. 托盘"角色/形态"出现该包 → 切换实测（idle/动作/gaze 缺席回退）。

## 3. 引擎侧行为约定（已实现，无需改代码）

- 无 gaze 段的角色：`machine.setGazeAngle` 存在但 `currentFrame` 不会进入 gaze 分支（`defs.gaze` 缺失）→ 自动回退 base 行。`INFERENCE`（由 anim.js 结构保证）+ 单测覆盖 fallback 路径。
- 哈希不符 → 注册表跳过该包并记 `pack-sprite-hash-mismatch`，引擎保留上一个可用角色。
- manifest 非法 → `pack-manifest-invalid` 拒载，不影响其他角色。

## 4. 验收清单（Rei 终审通过后）

| 项 | 标准 |
|---|---|
| manifest 校验 | validateManifest ok，exit 0 |
| 哈希对账 | 源素材 SHA-256 = manifest 声明 |
| 真机加载 | 托盘切换后窗口显示 Rei idle 帧 |
| 动作回归 | 挥手/跳跃/等待/工作行逐一点播 |
| 无注视降级 | 指针移动时保持 base 行（无 gaze 分支） |
| 切换回退 | 临时改名 spritesheet → 拒载且上一角色保留 |
