# DEVELOPER_EXTENSION｜角色包开发与扩展指南

## 1. 角色包 = 纯数据（无代码执行能力）

一个角色包只有两部分：

```text
<pack-id>/                      目录名必须等于 manifest.id（^[a-z0-9-]{2,32}$）
  pack/spritesheet.webp|.png    图集（v2 扩展 1536×2288 或标准 1536×1872）
  dsh/character.manifest.json   manifest v1
```

manifest 要点（校验器 `src/shared/manifest.js`，非法即拒载）：

- `atlas.framesPerRow`：每行有效帧数；行尾透明空格**永不**被绘制（协议保证）。
- `states`：动作名→图集行；`fallback` 必填；`loop:false` 的动作按 `repeat` 次播放后回退；`gaze` 仅扩展版图集（rows 9–10, 22.5°/扇区）。
- `assets_integrity`：spritesheet 的 SHA-256；不符拒载。
- `source`：素材来源与权利声明（必填建议；string→string）。
- 防御：路径穿越/绝对路径/非图片扩展名/未知字段一律拒绝。

## 2. 开发流程

1. 生成图集（192×208/格；参考 `scripts/gen-placeholder-character.py` 用 Pillow 产出合规布局）。
2. 计算 SHA-256 → 填 `assets_integrity` → 放入 `characters/<pack-id>/`（开发期）或 `assets/characters/`（本地私有，不入库）。
3. 重启引擎（或切换角色触发重扫）——托盘"角色/形态"应出现新包。
4. 回归：逐动作点播 + 哈希篡改测试（改一个字节应拒载并保留上一角色）。

## 3. 与 Codex Pets 的双目标兼容

`pack/` 子目录（pet.json + spritesheet.webp，`spriteVersionNumber: 2`）不经修改即可作为 Codex Pets 原生包安装；`dsh/` manifest 只服务本引擎——同一份图集双端可用（明日香已验证该模式）。

## 4. Rei 接入

见 `docs/p3/P3_REI_ADAPTER_GUIDE.md`（标准版 9 行协议、无 gaze 降级、终审门禁）。

## 5. 引擎模块地图

| 模块 | 职责 | 单测 |
|---|---|---|
| `src/shared/atlas.js` | 图集布局数学/透明格判定 | tests/shared/atlas |
| `src/shared/anim.js` | 动画状态机（draw-then-advance/瞬态/gaze/暂停） | tests/shared/anim |
| `src/shared/manifest.js` | manifest v1 校验（防御） | tests/shared/manifest |
| `src/pet-engine/settings.js` | 设置持久化（损坏恢复） | tests/engine/settings |
| `src/pet-engine/managed.js` | D1 受管生命周期（stdin EOF 自退） | tests/engine/managed |
| `src/pet-engine/stateclient.js` | DSH 轮询（限频/迟滞/降级）+ 10 态映射 | tests/engine/stateclient |
| `src/pet-engine/characters.js` | 注册表扫描/哈希拒载 | （真机演练覆盖） |
| `src/pet-engine/main.js` | 窗口/托盘/调度/IPC/联动接线 | verify/perf 钩子 |
| `src/plugin/` | Cordis 适配插件（HTTP 端点 + 真实事件适配器） | tests/plugin |

测试命令：`node --test "tests/shared/*.test.mjs" "tests/engine/*.test.mjs" "tests/plugin/*.test.mjs"`（提交门禁另需 `node scripts/scan-secrets.mjs` exit 0）。
