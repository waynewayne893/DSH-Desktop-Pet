# GOAL_03_HANDOFF｜会话恢复交接

## 恢复命令
```
cd <LOCAL_WORKSPACE>
git fetch origin && git checkout phase/goal-03-final-delivery && git status --short --branch
npm ci && npm test        # 123/123 预期
node scripts/soak-test.mjs --check   # 若 8h 已过：判定 soak 门禁
```

## 固定事实
- 分支 `phase/goal-03-final-delivery`；提交链 bfd4f12 → 15bf961(M1) → 0019773(M2-M4) → M6 文档（SHA 见 FINAL_REPORT）
- 版本 0.1.0-rc.2（产品+插件统一）；协议 dsh-desktop-pet-state/v1 不变
- soak：detached 实例 06:14:03Z 启动（8h）→ `node scripts/soak-test.mjs --check` 判定
- RC：releases/final-candidate（app+tgz `42cb322c…`+manifest+checklist）
- pet-lab 终态：插件卸载、patch disabled（安全态）
- Asuka 素材：assets/characters/ 本地（51ecce00/0d402494 对账一致）

## 待办（仅剩外部依赖项）
1. soak 完成后 --check 判定（8h 后）
2. 真实 agent 事件到达（P-B2）：pet-lab 真实活动一次（用户批准/触发）→ 插件日志核对
3. 主控 GitHub 验收 → 用户批准部署 → DEPLOYMENT_PLAN 执行
