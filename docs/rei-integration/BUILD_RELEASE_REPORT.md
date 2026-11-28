# BUILD_RELEASE_REPORT｜0.2.0-rc.1 构建与交付（M5）

版本冻结：产品+插件+锁文件 = **0.2.0-rc.2**。

## 构建

- `npm test` → exit 0（146/146）
- `npm run build:rc` → `releases/dsh-desktop-pet-0.2.0-rc.1.tgz`
- 归档 SHA-256：`9401cbae5b8b19e156f4a9ae5be7eaf44561a886acad52e6786a09d36f2f96bb（rc.2；rc.1 归档 ac47d16f… 为历史批次）`
- 逐文件清单：`releases/final-candidate/app/SHA256SUMS.txt`
- final-candidate：app 树 + 归档 + RELEASE_MANIFEST.json（dualPack 字段含 Rei CANDIDATE 状态）+ KNOWN_ISSUES + ACCEPTANCE_CHECKLIST

## 双角色导入工具（复用通用机制，引擎零复制）

| 工具 | 命令 |
|---|---|
| Asuka 导入 | `app/import-asuka.cmd "<delivery-dir>"` |
| Rei 导入 | `node scripts/import-rei-local.mjs "<review-center-dir>"`（Pillow 合成图集→manifest+完整性哈希→assets/characters/） |
| 校验机制 | validateManifest（行号/尺寸/格式/哈希/信任策略）+ 引擎加载时二次校验 |

## T13 干净副本

`git archive HEAD` 导出 → npm ci（0）→ 146/146 → placeholder fallback ✓ → 导入 Asuka+Rei → 六包注册 verified → rei-school 启动运行 ✓。
（过程发现 clean-copy 导出未刷新问题——工作区复用所致，已重导出修复；记录于 DUAL_PACK_TEST_REPORT）
