# AGENTS.md｜dsh-desktop-pet 执行规则

本文件为本仓库所有执行 Agent 的最高优先级约束。

## 1. 授权范围（P0 阶段）

- 唯一授权写入位置：本仓库根目录（`dsh-desktop-pet/`）。
- 只读调查范围：现有 Asuka 工程（`Desktop\Codex_Asuka`）、Rei 工程（`Desktop\Rei Desktop Pet`）、DSH 主程序与历史 DSH 插件样本（仅读，见 §3）。
- P0 报告落盘位置：`docs/p0/`。

## 2. 禁止事项

1. 修改本仓库之外的任何文件（含 Asuka 工程、Rei 工程、DSH 主程序、其配置与数据目录）。
2. 安装、卸载、升级任何插件或依赖；启动、停止、重启现有服务或进程。
3. Git commit / push / reset / clean / 建远程仓库（P0 阶段未授权）。
4. 读取、输出、传输 API Key、Token、密码、auth/session 文件等敏感凭据；遇到即跳过并记录文件名。
5. 扫描与本项目无关的私人文件；不在 DSH 相关目录之外扩大只读范围。
6. 将未验证的接口、事件、权限、能力描述为已实现能力；不把 Agent 自声明的 PASS 当作验证证据。
7. 不假设 Codex 原生渲染引擎可以直接移植；复用研究聚焦角色动画资产、图集协议与状态映射。

## 3. 只读样本边界

- 允许只读查看：`Desktop\DSH插件\DSH-GitManager`（历史 DSH 插件参考样本）、`Desktop\dsh换皮\dsh-eva-skins`（DSH 换肤工程）、DSH 主程序安装/配置目录的清单级信息。
- 禁止读取：上述目录中的凭据/密钥/profile 备份类内容；`backup-desktop-profile-*` 一律不进入。
- 所有发现必须注明证据来源（路径、代码位置或官方文档），区分已确认事实 / 工程推断 / 未验证事项。

## 4. 素材权利约束

- 第三方角色素材（EVA 系列同人衍生）仅限私有本地使用；不得公开、再分发（见 Asuka 工程 `ASSET_RIGHTS.md`）。
- 本仓库默认私有；公开发布前必须另行完成权利审查。
