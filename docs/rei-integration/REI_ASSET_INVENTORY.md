# REI_ASSET_INVENTORY｜Rei 素材盘点与哈希核对（M1，只读）

源工程：`Rei Desktop Pet`（只读，未修改）。素材状态：**CANDIDATE**（源工程 PROJECT_STATUS.md：8/171 帧 ACCEPTED、163 帧待人工美术终审）。

## 关键事实（独立核对，非套用 Asuka 规范）

1. `00_原始美术母版/rei-*-base-v1.0.png` = **1024×1536 RGB 单图**（美术母版，非图集，无透明通道）——不可直接用作帧图集。
2. 真实帧素材：`rei-review-center-v1.0/media/frames/<form>/<action>/NN.png`——**192×208 RGBA 分立帧**（与 Asuka 单格尺寸一致）。
3. 帧矩阵（三形态完全一致）：idle 6 / running-right 8 / **running-left 8（真实左移帧）** / waving 4 / jumping 5 / failed 8 / waiting 6 / running 6 / review 6 = **57 动作帧**。
4. **注视帧存在**：`media/directions/<form>/ANG.png`（文件名=角度 000-337.5，16 帧×22.5°）→ **73 帧扩展协议完整对齐**——由 Rei 帧树独立再推导得出（GOAL-REI-01 M1），非套用。
5. 三形态：rei-school（校服）/ rei-white（白服）/ rei-black（黑服）。
6. 正式交付目录 `08_正式交付/` 为空（仅 .gitkeep）——素材从未打包交付。

## 合成图集哈希（本地导入后，assets/ 不入库）

| 形态 | 图集 | SHA-256（前 16） |
|---|---|---|
| rei-school | 1536×2288 RGBA | `cae7015ba0d1c106…` |
| rei-white | 1536×2288 RGBA | `57139dc0f868bbca…` |
| rei-black | 1536×2288 RGBA | `ebe69e69fce49a46…` |

完整 SHA-256 于各 manifest `assets_integrity`（引擎加载时强校验）。

## 素材状态声明

**CANDIDATE**——163 帧未通过人工美术终审。接入目的=功能集成验证；不宣称美术验收通过；不修改源工程；不上传素材至 GitHub。
