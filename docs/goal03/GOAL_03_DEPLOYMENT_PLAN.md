# GOAL_03_DEPLOYMENT_PLAN｜desktop profile 正式部署方案（未执行——需用户明确批准）

## 目标宿主
DSH 0.2.2-rc.5（本机实测；`dsh --version`）。

## 部署前检查
1. desktop profile 四文件哈希备份：`package.json` `67601dee…` / `cordis.patch.yml` `f241b071…` / `cordis.yml` `c300dcf2…` / `pnpm-workspace.yaml` `51bccaab…`（GOAL-01 基线，部署前重算比对）。
2. 确认 GitManager / eva-skins 插件当前状态可用（部署后对照）。
3. 确认 pet-lab 内本轮插件版本已验收（0.1.0-rc.2）。

## 安装命令（desktop profile——需批准后执行）
```
dsh plugin --profile desktop add "<abs>\releases\final-candidate\app\plugin\local-dsh-desktop-pet-0.1.0-rc.2.tgz"
```
启用：desktop `cordis.patch.yml` 增加 bundle-insert 行（默认 disabled:true，安全模式）→ 显式置 enabled（Web 插件页或 patch 行）。

## 首次启动与联动
1. 启动 desktop profile → 桌宠引擎（Independent）任意时间可独立启动。
2. 插件启用后：`http://127.0.0.1:<port>/dsh-desktop-pet/health` 返回 ok。
3. 引擎托盘勾选"状态来源：DSH 联动"（stateUrl 默认 127.0.0.1:3080，desktop 端口不同时经 settings.stateUrl 配置）。

## 健康检查
- `GET /dsh-desktop-pet/health` → ok:true（pid=宿主）
- 引擎日志 `dsh-polling-on` → `dsh-state-applied` 序列

## 验收操作
releases/final-candidate/ACCEPTANCE_CHECKLIST.md 第 11 项 + 真实 agent 活动一次（用户触发）后核对插件日志事件到达。

## 停用/卸载/回滚
- 停用：patch 行 disabled:true（或 Web 插件页切换）
- 卸载：`dsh plugin --profile desktop remove @local/dsh-desktop-pet`（残留=空 scope 目录可 rmdir）
- 回滚：删除 patch 行 + 卸载 + 四文件哈希复验 == 部署前基线

## 现有插件影响检查
GitManager / eva-skins 与本插件无共享依赖（零依赖设计）；安装前后各跑一次 `dsh plugin --profile desktop why <name>` 确认依赖树无变化。
