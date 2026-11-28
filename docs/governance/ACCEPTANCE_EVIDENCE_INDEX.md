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

## 3. P1 / GOAL-01 M1（2026-11-27 完成，证据就位）

| 证据 | 位置 | 机器可核验方式 |
|---|---|---|
| pet-lab 隔离验证（desktop profile 哈希前后对照，三轮一致） | `docs/p1/P1_ISOLATION_REPORT.md` §2 + `artifacts/m1/desktop-profile-hashes-*.txt`（本地） | 重跑 `sha256sum` 对照报告内哈希表 |
| 插件构建/安装/启停/卸载 ≥3 轮循环记录 | `docs/p1/P1_TEST_REPORT.md` §5 + `artifacts/m1/petlab-boot-cycle*.log`（本地，含 token 已 gitignore） | `dsh plugin --profile pet-lab add/remove` 重跑；`node --test` 回归 |
| tgz 与 SHA-256 | `artifacts/m1/local-dsh-desktop-pet-0.1.0-alpha.1.tgz` = `fcc096f2a207a99e95b3d1239b05414146ddbb76a46dcd9810c207e9297897e6`；摘要入 P1_TEST_REPORT §3 | `sha256sum` + `tar -tzf` 对账白名单 |
| 自动化测试命令/退出码 | `docs/p1/P1_TEST_REPORT.md` §1：`node --test "tests/plugin/*.test.mjs"` → exit 0，26 pass / 0 fail | 本地复跑 |
| 能力探针（窗口/事件/卸载/监听）三值结论 | `docs/p1/P1_CAPABILITY_PROBE.md`（A=不存在；B=总线存在/状态事件无证据；C/D=存在） | pet-lab 启动后 curl `/dsh-desktop-pet/probe` 复测 |
| 真机端点验证（health/version/state/probe 全 200） | `docs/p1/P1_TEST_REPORT.md` §4 | pet-lab 启动 + curl 复测 |
| desktop profile 零影响证明 | P1_ISOLATION_REPORT §2（哈希对照表） | 同上哈希复跑 |

## 4. P2–P3 / GOAL-01 M2（2026-11-27 完成，证据就位）

| 证据 | 位置 | 机器可核验方式 |
|---|---|---|
| Electron 能力 spike（D2 确认） | `docs/p2/P2_TECH_SELECTION.md` §1 + `artifacts/m2/spike-result.json`（本地） | `npx electron scripts/spike-electron-capabilities.mjs` 复现 |
| 自动化测试 61/61（atlas 5 / anim 11 / manifest 10 / settings 5 / managed 6 / plugin 26... 共 61） | `node --test "tests/shared/*.test.mjs" "tests/engine/*.test.mjs" "tests/plugin/*.test.mjs"` → exit 0 | 本地复跑 |
| Asuka 双形态 SHA-256 对账 | `node scripts/import-asuka-local.mjs "<delivery>"` 输出（51ecce00…/0d402494… 与 SHA256SUMS.txt 一致） | 重跑导入脚本 |
| 真机 GUI 证据 ×9（占位/校服/战斗服 × gaze/idle/waving 三帧互异） | `docs/p2/P2_TECH_SELECTION.md` §5 + `artifacts/m2/*.png`（本地） | `DSH_PET_VERIFY=1 npx electron src/pet-engine/main.js` 复现 + 哈希对照 |
| Managed Mode D1 契约（ownership 回写 + stdin EOF 自退 27ms） | `sandbox/m2-managed/test-managed.mjs` 输出 | 重跑脚本 |
| 单实例拒斥（第二实例 4ms 退出） | `artifacts/m2/single-instance-*.log` + engine-*.jsonl `single-instance-second-exit` | 双启动复现 |
| 占位角色包（原创几何，入库） | `characters/placeholder/`（1536×2288，同协议） | `python -I scripts/gen-placeholder-character.py` 复现 |

## 5. 登记规则

1. 每阶段结项时由执行方更新本索引；证据文件本体存 `artifacts/<阶段>/`（本地不入库），**入库的是摘要与哈希**。
2. 任何验收结论必须能从本索引追溯到至少一条机器输出（命令+退出码、哈希对照、测试日志摘录）。
3. 证据缺失 = 阶段不得标记 PASS。


## 6. GOAL-03（2026-11-28，最终收敛）

| 证据 | 位置 | 复核方式 |
|---|---|---|
| G02-F01—F06 修复（123/123 测试） | `docs/goal03/GOAL_03_FIX_MATRIX.md` | `npm test` 复跑 |
| 真实重连闭环 | `docs/goal03/GOAL_03_DSH_REAL_EVENT_REPORT.md` + `scripts/reconnect-drill.sh` | 重跑 drill（需 pet-lab） |
| 功能链 17 步 × 双形态 | `docs/goal03/GOAL_03_FUNCTIONAL_TEST_REPORT.md` + artifacts/goal03/func-*（本地） | `DSH_PET_FUNC=1` 复跑 |
| final-candidate | `releases/final-candidate/RELEASE_MANIFEST.json` + 归档 sha256 `42cb322c…` | sha256sum + SHA256SUMS.txt |
| 干净副本构建闭环 | `docs/goal03/GOAL_03_BUILD_INSTALL_REPORT.md` | git archive + 7 步复跑 |
| 8h soak | `docs/goal03/GOAL_03_SOAK_REPORT.md`（运行中） | `node scripts/soak-test.mjs --check` |
| 安全终审 | `docs/goal03/GOAL_03_SECURITY_FINAL_REVIEW.md` | scan-secrets + npm audit |
| 部署/回滚方案 | `docs/goal03/GOAL_03_DEPLOYMENT_PLAN.md` / `GOAL_03_ROLLBACK_PLAN.md`（未执行部署） | 人工评审 |
