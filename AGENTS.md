# AGENTS.md｜dsh-desktop-pet 执行规则

本文件为本仓库所有执行 Agent 的最高优先级约束。

## 0. 所有者授权更新（2026-12-10，t36u）

- 仓库所有者已明确授权：将 `phase/asuka-rei-dual-pack` 合并进 `main`、接入已发布的明日香 / 绫波丽皮肤、发布 GitHub 预发布（pre-release）、调整 LICENSE 与仓库可见性（公开）。下文 §1 的 GOAL-01 分支模式与 §2 第 4 条中“merge main / 创建正式 Tag / 公开发布”的禁止项**仅对历史阶段有效，已被本授权取代**；其余红线（禁止 force push / reset --hard / clean、凭据、受控暂存等）继续有效。
- 当前开发主线：`main`。`phase/*` 分支保留为历史记录，不删除。
- t42u 追加：本仓库作为 DSH 插件交付；插件可 spawn **包内**引擎（固定路径，禁止配置覆盖可执行文件）。详见 `docs/goal03/GOAL_03_DECISION_LOG.md` D5。

## 1. 历史模式（GOAL-01，2026-11-27 起；已被 §0 取代）

- 目标：从 P0 基线交付 V0.1.0 Release Candidate（M1 插件 → M2 引擎+Asuka → M3 联动+多角色 → M4 稳定性+RC）。
- 工作分支：`phase/goal-01-v0.1.0`；仓库 `waynewayne893/DSH-Desktop-Pet`（Private）。
- 详细授权/禁止：GOAL-01 任务书 §5；持久化状态：`docs/goal/`。

## 2. 禁止事项（红线，始终有效）

1. 修改 DSH 主程序、desktop profile、既有插件（GitManager/eva-skins）、Asuka/Rei 原工程、Codex Pets 注册信息。
2. 读取/传输凭据（.credentials.yaml、ext-bridge-token、agent-proxy.json、auth、token、session）。
3. 修改系统防火墙/注册表/启动项/全局安全配置；安装全局依赖。
4. `git add .` 式无审查提交；`reset --hard`/`clean`/force push；merge main；创建正式 Tag；公开发布。
5. 调用真实付费模型 API 测试；上传未获许可第三方素材或专有源码。
6. 将未验证能力写成已实现；证据必须分级标注（见 §3）。

## 3. 证据分级（AUDIT-01 F04，强制）

每条能力断言标注：`HIST-RT`（既有插件历史运行证据）/ `STATIC`（静态证据）/ `PROJ-RT`（本项目运行时实测）/ `MOCK` / `REAL` / `INFERENCE` / `UNVERIFIED`。技术可行性 ≠ 产品验收；MOCK 不得冒充 REAL。

## 4. 提交门禁

1. `node scripts/scan-secrets.mjs` exit 0 才可 commit。
2. 受控路径暂存（明确文件清单），禁 `git add .`。
3. 每里程碑：测试结果（命令+退出码）→ 证据索引更新 → diff 审查 → 扫描 → commit → push → 本地远程 SHA 核对。

## 5. 只读样本边界（维持）

- 允许只读查看：DSH 插件样本（DSH-GitManager、dsh-eva-skins）、`--dump-config-schema`、桌面 profile 哈希（不读内容）。
- 禁止读取：上述目录中的凭据/profile 备份；`backup-desktop-profile-*`。

## 6. 素材权利约束（2026-12-10 更新，所有者授权 t36u / t37u）

- 历史规则（已被取代）：EVA 同人素材仅限私有本地使用；RC 发布包只含原创占位素材；公开前必须权利审查。
- 现行规则：所有者在知晓权利风险后，明确授权在 `characters/` 内置已发布的六套皮肤、在预发布包中分发并公开本仓库；权利**未核实**，以 `ASSET_RIGHTS.md` 的粉丝作品声明与下架承诺为准（收到权利人下架通知后及时下架）。
- 仍然禁止：生成、重绘任何角色美术；把本地导入目录 `assets/` 入库；声称已获授权。

