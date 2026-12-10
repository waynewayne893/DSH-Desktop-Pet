# P1_ISOLATION_REPORT｜pet-lab 隔离与 desktop profile 零影响证明

日期：2026-11-27。证据分级：`PROJ-RT`（本项目运行时实测）为主，`STATIC` 辅助。

## 1. pet-lab 隔离边界

- 创建方式：`dsh pet-lab --from-default-profile web`（内置 web 模板重建，未克隆 desktop profile）。`PROJ-RT`
- Profile 位置：`<USER_HOME>/.dsh/profiles/pet-lab/`（与 desktop 完全独立的目录树）。`STATIC`
- bundle 组成：`@deepseek-ai/dsh-base` + `@deepseek-ai/dsh-web-app`（pet-lab package.json `dsh.profile.bundles` 实读，无 desktop 专属 bundle）。`PROJ-RT`
- 本轮全部插件安装/启用/停用/卸载/启动实验仅作用于 pet-lab。`PROJ-RT`

## 2. desktop profile 哈希对照（修改前后 + 实验后复验）

四关键文件 SHA-256（`sha256sum`，实跑三次：实验前 / 实验后 / 第三轮卸载后）：

| 文件 | SHA-256（三轮实测逐字节一致） |
|---|---|
| package.json | `67601dee0e8929a6a11906abebb42d5cd3cb979db9183edd2301a3e4b6b1e5c3` |
| cordis.patch.yml | `f241b0711aeab4e669fe1a5c1d6b26926e3fe416e29c48f806b1b745edcc403f` |
| cordis.yml | `c300dcf2ebc5f02062d6591268d29d3db6fe45e0cb138f5467276fe2ba06076e` |
| pnpm-workspace.yaml | `51bccaabf6a5371aea0199437ba3d44a8c6dcc2cb2a6222e4a285d04456a7c37` |

对照基线存档：`artifacts/m1/desktop-profile-hashes-before.txt` / `-after.txt`（本地，含原始路径；哈希值入库，路径不入库）。`PROJ-RT`

**结论：desktop profile 零影响。**

## 3. pet-lab 自身哈希变化（对照证明实验只发生在 pet-lab）

| 文件 | desktop | pet-lab（实验后 cycle0） |
|---|---|---|
| package.json | `67601dee…` | `eefd1e5d…`（不同 → 独立） |
| cordis.patch.yml | `f241b071…` | `ef189a8c…`（不同 → 独立） |
| cordis.yml | `c300dcf2…` | `c300dcf2…`（相同为模板同源，desktop 未被触碰） |
| pnpm-workspace.yaml | `51bccaab…` | `ae7c5b68…`（不同 → 独立） |

证据：`artifacts/m1/petlab-hashes-cycle0.txt`（本地）。`PROJ-RT`

## 4. 启停实测（boot cycles）

| Cycle | 场景 | 结果 | 证据（本地） |
|---|---|---|---|
| 1/1b/1d | 插件安装并启用启动 | 启动成功，webServer 127.0.0.1:3080 | `petlab-boot-cycle1*.log` |
| 1c | 端口被占时的失败样本 | EADDRINUSE 明确报错、启动失败（符合预期，无静默冲突） | `petlab-boot-cycle1c.log` |
| 2 / 2b | 启用/禁用对照启动 | 均成功 | `petlab-boot-cycle2*.log` |
| 3 | 第三轮循环 | 启动成功 | `petlab-boot-cycle3.log` |
| 4（本会话） | 插件启用 + 四端点实测 | 启动成功，端点全部 200（见 P1_TEST_REPORT §4） | `petlab-boot-cycle4-verify.log` |
| 5（本会话） | 插件已卸载 + patch 行 disabled 终态 | 启动成功无激活错误；`/dsh-desktop-pet/*` 404（路由未挂载=预期） | `petlab-boot-cycle5-disabled.log` |

注：以上日志含 web 会话 token，属本机运行数据，`artifacts/` 已 gitignore，永不入库；入库摘要已脱敏。

## 5. 停止条件核对

未触发任何停止条件（未修改 desktop profile、未改 DSH 主程序、未动系统配置）。
