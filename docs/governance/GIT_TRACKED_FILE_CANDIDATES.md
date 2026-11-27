# GIT_TRACKED_FILE_CANDIDATES｜GitHub 入库候选文件清单

日期：2026-11-27。状态：**候选，未 add/commit**。等待主控批准首次提交范围。

## 1. 候选清单（19 文件，约 60 KB）

### 根目录（4）
| 文件 | 字节 | 说明 |
|---|---|---|
| `.gitignore` | ~1.0 KB | 入库排除规则（含 references/、assets/、凭据模式） |
| `AGENTS.md` | 2.0 KB | 执行 Agent 约束（含只读样本边界与素材权利约束） |
| `LICENSE` | 1.1 KB | All Rights Reserved + 第三方素材排除声明 |
| `README.md` | 1.6 KB | 项目定位/目录结构/阶段授权边界 |

### docs/p0/（9）
P0 全部调研报告（均已完成个人路径脱敏）：
P0_ENVIRONMENT_INVENTORY / P0_DSH_PLUGIN_CAPABILITY_MATRIX / P0_ASUKA_ENGINE_REUSE_ANALYSIS / P0_ARCHITECTURE_DECISION_RECORD / P0_AGENT_STATE_LINKAGE_MATRIX / P0_CHARACTER_PACK_SCHEMA / P0_SECURITY_RISK_REGISTER / P0_DEVELOPMENT_ROADMAP / P0_EXECUTION_SUMMARY

### docs/p1/（1）
| 文件 | 说明 |
|---|---|
| `P1_P0_CORRECTIONS.md` | P0 勘误记录（帧数口径/9vs8/ADR 存在性/清洁度/脱敏图例） |

### docs/governance/（5）
GIT_INITIALIZATION_REPORT / GIT_TRACKED_FILE_CANDIDATES / GIT_SECURITY_REVIEW / VERSION_INDEX / ACCEPTANCE_EVIDENCE_INDEX

> 注：`src/`、`tests/`、`scripts/` 当前为空目录（git 不跟踪空目录），P1 插件与测试实现后经新一轮审查加入候选。

## 2. 排除清单及原因（.gitignore 生效验证）

| 路径 | 原因 |
|---|---|
| `references/` | 第三方项目文档样本与他人仓库内容，本地参考专用；入库会造成许可与归属混淆 |
| `assets/` | 未来角色素材 = EVA 同人衍生，仅限私有本地使用，严禁分发 |
| `artifacts/` `releases/` `sandbox/` | 构建产物、发布 tarball、隔离实验区（含 pet-lab 记录与日志） |
| `*.tgz` `*.log` `*.tmp` | 临时产物与运行日志 |
| `node_modules/` `.venv/` `__pycache__/` | 依赖与运行时 |
| `.dsh/` `*.profile/` | DSH profile / 本机运行状态 |
| `.env` `auth.json` `credentials*` `*token*` `*.pem` `*.key` `.secrets/` | 凭据类（防御性排除） |

## 3. 首次 Commit 建议范围

上述全部 19 个文件一次性入库（p0-baseline 基线提交），建议提交信息：
`chore: initialize dsh-desktop-pet repo with P0 baseline and governance docs`

**不进入**首次提交：任何 src/tests 实现代码（P1 完成并验收后按 `v0.1.0-alpha.1` 节点单独提交）。

## 4. 远程 Private 仓库创建建议

- 建议仓库名：**`dsh-desktop-pet`**（全小写连字符，与本地目录/插件名一致）。
- 注意：主控指令中同时出现 `waynewayne893/dsh-desktop-pet`（§1）与 `DSH-Desktop-Pet`（末尾链接）两种大小写；GitHub 仓库名大小写不敏感但会保留创建时的写法，**建议按 §1 的小写形式创建**，避免文档/remote 双写法漂移。
- 创建方式建议：由用户在 GitHub 网页创建 Private 空仓库（不勾选 README/license/gitignore 初始化，保持空仓库以便首次推送即基线）；或后续授权 `gh repo create waynewayne893/dsh-desktop-pet --private`。
- 首次推送前需再次通过 GIT_SECURITY_REVIEW 的入库前复扫。
