# Released skins adaptation report / 已发布皮肤适配报告（0.2.0-rc.3，2026-12-10）

Owner authorization: t36u（“都做适配，已经有的 asuka 和 rei 的皮肤都做完适配”）。

## What was integrated / 接入内容

| Pack id | 角色 · 形态 | Source / 来源 | spritesheet.webp SHA-256 | 工作形态 |
|---|---|---|---|---|
| `asuka-school` | 明日香 · 校服 | asuka-desktop-pet `delivery/asuka-v2_20261026` @ `c0568ea` | `51ecce00…0c29` | – |
| `asuka-work` | 明日香 · 白色战斗服 | 同上 | `0d402494…5049` | ✓ |
| `asuka-summer` | 明日香 · 黄裙夏日版 | Release `asuka-summer-v1.0` | `763f2c81…d2` | – |
| `rei-school` | 绫波丽 · 校服 | Release `rei-v1.0` | `e8564b31…65ec` | – |
| `rei-white` | 绫波丽 · 白色战斗服00 | Release `rei-v1.0` | `182369db…e61e` | ✓ |
| `rei-black` | 绫波丽 · 黑色战斗服09 | Release `rei-v1.0` | `15e65fb6…a200` | ✓ |

Full hashes and URLs: [`characters/RELEASED_SKINS.json`](../../characters/RELEASED_SKINS.json). Files are **byte-identical** to the published packages (no redraw, no re-encode, no resize). The v2 atlas (1536×2288, 8×11 cells of 192×208) is the engine's native format, so only a DSH `character.manifest.json` was generated per skin (`scripts/vendor-released-skins.mjs`).

## State mapping / 状态映射

| Codex row | Codex state | Engine state | DSH protocol states |
|---|---|---|---|
| 0 | idle (6) | `idle` / `fallback` | IDLE |
| 1 | running-right (8) | `moving` | – (manual / drag) |
| 2 | running-left (8) | `movingLeft` (real frames, never mirrored) | – |
| 3 | waving (4) | `waving` (×3) | click |
| 4 | jumping (5) | `jumping` (×3) | double-click |
| 5 | failed (8) | `error` (×3) | ERROR |
| 6 | waiting (6) | `waiting` | WAITING_APPROVAL |
| 7 | running (6) | `working` | WORKING / THINKING / TOOL_CALLING |
| 8 | review (6) | `review` (×3) | SUCCESS |
| 9–10 | look (16) | `gaze`, `convention: compass-cw` | pointer, idle only |

Gaze: the engine's pointer angle is math-convention (0° = east, CCW); Codex v2 look frames are ordered 000° up, clockwise (R9 = 000…157.5, R10 = 180…337.5). The new `compass-cw` convention converts `90° − angle` before picking the sector. Legacy packs without the field are unchanged.

When DSH reports a working state the controller switches to the character's work form (asuka-work; rei-white or rei-black per the saved preference) as before; asuka-summer has no work form of its own.

## Verification / 验证（机器证据，不等于美术或实机验收）

- `npm test`: 178/178 pass (25 new tests in `tests/engine/released-skins.test.mjs`: hashes, manifest validity, row mapping, WebP header 1536×2288, registry/grouping, untrusted-root integrity, gaze compass mapping).
- Atlas cell occupancy (Pillow): every mapped row is filled to `framesPerRow`; asuka-school / asuka-work 73 cells, the other four 74 (R0C6 neutral = idle_00).
- Headless Electron 45.5.0 under Xvfb (Linux), `DSH_PET_FUNC=1` functional chain per skin with settings `formId=<id>`: **17/17 steps for each of the six skins**, active pack = requested skin. Captures (idle / wave / jump at 1.5×): [`docs/previews/released-skins-headless-electron.png`](../previews/released-skins-headless-electron.png).

## Not verified / 未验证（需所有者目视）

1. Windows real-machine run of the bundled skins (only Linux Xvfb headless was run).
2. Gaze direction: with the pointer above / right / below / left of the pet, the character should look up / right / down / left.
3. Running-left for the original asuka-school / asuka-work: row 2 holds real non-mirrored frames, now used instead of the old mirror; check they read as left-running.
4. Work-form switching during real DSH activity (real DSH event arrival is still UNVERIFIED).
5. Scale 50–150 % and multi-monitor appearance.
