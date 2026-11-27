# P0-5A｜多角色扩展机制与角色资源包 Schema（T5 附录）

设计原则：角色无关引擎 + 声明式角色包；与 Codex Pets 原生格式**向下兼容**（同一份图集双目标可用）；缺失资源一律降级不崩溃。

## 1. 目录结构（候选）

```text
assets/characters/
  <character-id>/                 # 例：asuka、rei（角色目录名=包 ID）
    pack/                         # Codex Pets 原生格式（可直接复制到 .codex\pets\<id>\）
      pet.json                    # 5 字段清单（id/displayName/description/spriteVersionNumber/spritesheetPath）
      spritesheet.webp            # 1536×2288（v2 扩展）或 1536×1872（v2 标准）
    dsh/
      character.manifest.json     # 本插件扩展清单（下述 Schema）
      previews/                   # 可选：GIF/MP4 预览（验收留档用）
  index.json                      # 已安装角色注册表（引擎扫描生成/校验）
```

## 2. `character.manifest.json` Schema（v1 草案）

```jsonc
{
  "$schema": "dsh-desktop-pet/character-manifest-v1",
  "id": "asuka",                          // 与目录名一致； engines: ^[a-z0-9-]{2,32}$
  "displayName": "明日香",
  "version": "1.0.0",                     // 语义化版本；升级=新目录或版本号递增，禁止原地覆盖
  "packFormat": { "spriteVersionNumber": 2, "spritesheet": "pack/spritesheet.webp" },
  "atlas": {                              // 与 v2 协议一致的只读声明（引擎据此校验，不改动图集）
    "cell": { "width": 192, "height": 208 },
    "framesPerRow": [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8],
    "neutralCell": [0, 6]
  },
  "states": {                             // 引擎状态 → 图集行映射；未知状态落回 fallback
    "fallback": { "row": 0, "loop": true },
    "idle":      { "row": 0, "loop": true },
    "working":   { "row": 7, "loop": true },
    "error":     { "row": 5, "loop": false, "repeat": 3 },
    "waiting":   { "row": 6, "loop": true },
    "review":    { "row": 8, "loop": false, "repeat": 3 },
    "moving":    { "row": 1, "loop": true, "flipForLeft": true },
    "waving":    { "row": 3, "loop": false, "repeat": 3 },
    "jumping":   { "row": 4, "loop": false, "repeat": 3 },
    "gaze":      { "rows": [9, 10], "driver": "pointer", "sectorDegrees": 22.5 }
  },
  "window": { "scale": 1.0, "anchor": "bottom-center", "opacity": 1.0 },
  "interaction": {
    "drag": true, "click": { "state": "waving" },
    "doubleClick": { "state": "jumping" }, "idleTimeoutSeconds": 90
  },
  "requirements": { "minEngine": "0.1.0" },
  "assets_integrity": { "spritesheet.webp": "<sha256>" }   // 加载时校验，不符即降级
}
```

## 3. 引擎行为约定

1. **缺失降级链**：manifest 缺失 → 内置默认包；单行缺帧 → 该行回退 fallback 行并记日志；图集哈希不符 → 拒载该角色并保留上一个可用角色。
2. **角色切换**：托盘菜单/配置文件选择；切换即时生效（重载 manifest + 图集），失败自动回退原角色。
3. **版本管理**：`index.json` 记录已注册角色与版本；升级新版本并存旧版本目录，手动清理。
4. **双目标兼容**：`pack/` 子目录不经修改即可作为 Codex Pets 原生包安装（明日香已验证的流程）；`dsh/` 清单只服务本插件引擎。
5. **状态映射外置**：引擎不内置任何角色常量（T2 硬编码检查结论的落实）。

## 4. 校验

P3 接入时沿用既有 QA 方法论：图集 SHA-256 对账、`framesPerRow` 逐格 alpha 断言（mix_rows_test.py 模式）、明暗背景合成检查、GIF 预览人工审阅。工具优先复用 `rei_atlas_tools.py verify`（洁净实现），不依赖官方 MSIX 内脚本。
