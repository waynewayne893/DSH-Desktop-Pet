# GOAL_03_BUILD_INSTALL_REPORT｜构建/安装报告（M4 + M5 T1）

## 干净副本全流程（候选提交 `0019773` 导出，sandbox/clean-copy-g03）

| 步骤 | 命令 | 退出码 |
|---|---|---|
| 导出 | `git archive phase/goal-03-final-delivery \| tar -x -C sandbox/clean-copy-g03` | 0 |
| 依赖锁定还原 | `npm ci` | 0（0 vulnerabilities） |
| 全部测试 | `npm test` | 0（**123/123**） |
| 插件打包 | `npm pack ./src/plugin --pack-destination artifacts/plugin` | 0 |
| RC 构建 | `npm run build:rc` | 0 |
| RC 归档 SHA-256 | `sha256sum` | `6c4b42c668a30039d54e9479cdb99f88c858bb0c4b65cff2fa0d1acb1b582f1a`（干净副本构建） |
| 解压+安装+启动 | RC 目录 `npm ci` → verify 启动 | 0 |
| 卸载/回滚 | `rm -rf`（RC 不写系统位置） | 0 |

主仓同期构建：`releases/dsh-desktop-pet-0.1.0-rc.2.tgz` = `42cb322ccfaa851c4bb142dec737f4341a27fa1b2bfc29abb5c988279b95e30e`（归档含 mtime → 批次间不同；内容权威=包内逐文件 SHA256SUMS.txt）。

## final-candidate 交付目录（releases/final-candidate/）

`app/`（RC.2 完整树，含 install/start/import-asuka/uninstall 四个加固启动器）+ 归档 tgz + `.sha256` + `RELEASE_MANIFEST.json` + `KNOWN_ISSUES.md` + `ACCEPTANCE_CHECKLIST.md`。

**形态声明**：源码运行包（非独立 exe）——electron-builder 评估裁定不引入（DECISION_LOG D2）；无代码签名，SmartScreen 可能提示。

## 已知注意事项

1. electron postinstall 偶发被 ci 跳过 → install.cmd 自动补跑 `node node_modules/electron/install.js`。
2. npm pack 的 --pack-destination 目录需预先存在（构建脚本已处理）。
3. 空格/中文路径：启动器全部加引号 + cd /d（实测工作区路径含中文 ✓）。
