# GOAL_03_RELEASE_MANIFEST｜发布候选清单（0.1.0-rc.3）

交付目录：`releases/final-candidate/`（本地）

| 文件/目录 | 说明 | SHA-256 |
|---|---|---|
| `dsh-desktop-pet-0.1.0-rc.3.tgz` | RC 归档 | `6187ead2bd44d9a666e7eb5e45ca2760cf03d3ffc038b1600c91d368df899dc3` |
| `app/` | RC 解压树（同归档内容） | 逐文件见 `app/SHA256SUMS.txt` |
| `app/plugin/local-dsh-desktop-pet-0.1.0-rc.3.tgz` | Cordis 插件包（零依赖，engines dsh ≥0.2.0-rc.1 <0.3.0-0） | 见 app/SHA256SUMS.txt |
| `app/install.cmd` / `start-pet.cmd` / `import-asuka.cmd` / `uninstall.cmd` | 加固启动器（非零退出码语义） | 同上 |
| `RELEASE_MANIFEST.json` | 机器可读清单 | — |
| `KNOWN_ISSUES.md` / `ACCEPTANCE_CHECKLIST.md` | 已知问题 / 人工验收清单 | — |

不含：EVA 衍生素材、Rei 候选素材、凭据、profile、私人日志。签名：无（本地候选，非官方信任）。
