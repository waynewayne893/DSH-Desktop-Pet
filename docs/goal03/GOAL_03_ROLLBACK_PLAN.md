# GOAL_03_ROLLBACK_PLAN｜回滚方案

## 桌宠引擎（源码运行包）
删除程序目录 + （可选）删除 %APPDATA%\dsh-desktop-pet——无系统级写入，删除即完全回滚。

## DSH 插件（pet-lab / desktop）
1. 停用：patch 行 disabled:true（或 Web 插件页）
2. 卸载：`dsh plugin --profile <p> remove @local/dsh-desktop-pet`
3. 残留：空 scope 目录 rmdir；pnpm-lock 由 pnpm remove 自动回收
4. desktop profile 回滚：四文件哈希对照部署前备份（见 DEPLOYMENT_PLAN）

## 版本回退
git checkout 上一验收分支（phase/goal-02-rc-hardening = bfd4f12）→ 重新构建（构建可复现）。

## 引擎异常处置
日志（%APPDATA%\dsh-desktop-pet\logs\engine-*.jsonl）graceful-quit/uncaught-exception 事件定位；graceful-quit 携带 reason+调用栈（G02-F05 修复后）。
