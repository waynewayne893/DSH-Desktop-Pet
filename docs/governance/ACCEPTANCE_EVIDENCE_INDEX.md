# ACCEPTANCE_EVIDENCE_INDEX｜验收证据索引

日期：2026-11-27。用途：集中登记各阶段机器可核验证据的位置与状态；避免"Agent 自述 PASS"成为唯一依据。

## 1. P0（已完成，CONDITIONAL PASS）

| 证据 | 位置 | 可核验方式 |
|---|---|---|
| P0 九份报告 | `docs/p0/` | 文档在案（已脱敏） |
| 素材哈希实测 | `P0_ENVIRONMENT_INVENTORY.md` §4.1 | 在原工程重跑 `sha256sum` 对账 |
| P0 勘误记录 | `docs/p1/P1_P0_CORRECTIONS.md` | — |
| 参考样本清单与清洁度 | `references/README.md`（本地）+ `GIT_SECURITY_REVIEW.md` §3 | 本地核对 |
| 资产权利边界 | `LICENSE` + 原工程 `ASSET_RIGHTS.md`（本地引用） | — |

## 2. GIT-01（本轮）

| 证据 | 位置 |
|---|---|
| git init 执行与验证输出 | `GIT_INITIALIZATION_REPORT.md` §3 |
| 入库候选清单（19 文件/约 60 KB） | `GIT_TRACKED_FILE_CANDIDATES.md` |
| 敏感扫描结果（0 命中） | `GIT_SECURITY_REVIEW.md` §1–§3 |
| 版本节点规划 | `VERSION_INDEX.md` |
| git 当前状态 | 本地：`git status --short --branch` → main 分支 0 提交、19 个未跟踪候选文件 |
| 基线提交与推送（主控指令"推送分支"后执行） | Commit `646558f3dfef000943e5b3d6d55e57c2e9d42b12`（19 文件/873 行）；`git ls-remote origin refs/heads/main` 与本地 HEAD 一致；remote 已更正为规范名 `waynewayne893/DSH-Desktop-Pet`（记录见 GIT_INITIALIZATION_REPORT §8） |
| GOAL-01 基线核验（2026-11-27） | 本地 main = origin/main = `7da4db7a…bc4`（`git rev-parse main origin/main` + `git ls-remote`）；分支 `phase/goal-01-v0.1.0` 创建；工具链实测 node 24.19.0 / npm 11.17.0 / python 3.14.6+Pillow 12.3.0 / DSH 0.2.2-rc.5（`dsh --version` exit 0，exe FileVersion 双源） |
| F02 扫描门禁 | `node scripts/scan-secrets.mjs` → 26 候选文件 0 命中 exit 0（首轮发现 3 处自身文档泄漏并已修正，过程记录于 GOAL_01_DECISION_LOG D4） |
| F04 证据分级修正 | `docs/p0/P0_DSH_PLUGIN_CAPABILITY_MATRIX.md` §2.1 修正表（VERIFIED→HIST-RT/HIST-STATIC 分级 + 1 项降级 UNVERIFIED） |

## 3. P1（规划中的证据位，未产生）

| 计划证据 | 计划位置 |
|---|---|
| pet-lab 隔离验证（desktop profile 哈希前后对照） | `docs/p1/P1_ISOLATION_REPORT.md` + `artifacts/p1/`（本地日志） |
| 插件构建/安装/启停/卸载×3 循环记录 | `docs/p1/P1_TEST_REPORT.md` + `artifacts/p1/` |
| tgz 与 SHA-256 清单 | `artifacts/p1/`（本地，清单哈希入库） |
| 自动化测试命令/退出码/日志 | `docs/p1/P1_TEST_REPORT.md`（摘录入库，全量日志本地） |
| 能力探针（浮窗/事件总线）三值结论 | `docs/p1/P1_CAPABILITY_PROBE.md` |
| desktop profile 零影响证明 | P1_ISOLATION_REPORT（哈希对照表） |

## 4. 登记规则

1. 每阶段结项时由执行方更新本索引；证据文件本体存 `artifacts/<阶段>/`（本地不入库），**入库的是摘要与哈希**。
2. 任何验收结论必须能从本索引追溯到至少一条机器输出（命令+退出码、哈希对照、测试日志摘录）。
3. 证据缺失 = 阶段不得标记 PASS。
