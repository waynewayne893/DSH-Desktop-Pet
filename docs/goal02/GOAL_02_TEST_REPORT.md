# GOAL_02_TEST_REPORT｜GOAL-02 测试报告（2026-11-28 实测记录）

全部命令真实执行，退出码为真实 shell 退出码。证据分级 `PROJ-RT`。

## 1. 全量自动化测试

```
npm test
# = node --test "tests/**/*.test.mjs"
# exit 0 — tests 109 / pass 109 / fail 0
```

分布：plugin 46（routes 13 + agent-events 7 + agents 9 + state 8 + config 5 + lifecycle 4）/
engine 42（petcontroller 14 + stateclient 15 + settings 6 + managed 6 + atlas 5…以汇总为准）/
shared 24（atlas 5 + anim 11 + manifest 10）。总 109。

GOAL-02 新增：petcontroller 集成 14、agents 场景 9、stateclient F02 边界 7、routes 安全 3、
state TTL 刷新断言更新、manifest gaze 边界。

## 2. 干净副本构建闭环（F06，sandbox/clean-copy，git archive HEAD 导出）

| 步骤 | 命令 | 退出码 | 结果 |
|---|---|---|---|
| 导出 | `git archive HEAD \| tar -x -C sandbox/clean-copy` | 0 | 551KB 纯受控树（无 node_modules/artifacts/assets） |
| npm ci | `npm ci` | 0 | 0 vulnerabilities |
| 全部测试 | `npm test` | 0 | 109/109 |
| 插件打包 | `npm pack ./src/plugin --pack-destination artifacts/plugin` | 0 | `local-dsh-desktop-pet-0.2.0-alpha.2.tgz`（需先建目标目录——npm pack 不自建，已记入指南注意事项） |
| RC 构建 | `npm run build:rc` | 0 | 56 文件 + SHA256SUMS.txt + 归档 |
| RC 解压+安装 | `tar -xzf …` + RC 目录内 `npm ci` | 0 | electron postinstall 偶发未随 ci 执行 → `node node_modules/electron/install.js` 手动补跑（exit 0，二进制就位；已记录为已知注意事项） |
| RC 启动 | `DSH_PET_VERIFY=1 electron src/pet-engine/main.js` | 0 | 自退 + captures ok（registryIds 仅 placeholder=RC 无本地素材，符合设计） |
| RC 卸载/回滚 | `rm -rf rc-extracted` | 0 | 目录删除=完全回滚（RC 不写系统任何位置） |

主仓侧同命令构建的 RC 归档 SHA-256：

- 主仓构建：`releases/dsh-desktop-pet-0.1.0-rc.1.tgz` = `a2d1dc4706cd2d2e0ddc2d9ea4085238c3a1281e48a9895f055951ad9a78156e`
- 干净副本构建：`c75c64e3364627f0d73e0cbb5218e4851426d69985a88ab08e8f4d8463da16a5`

两次 SHA 不同属预期：tgz 为压缩格式，内含文件 mtime 因构建批次而异；**内容权威以包内
`SHA256SUMS.txt`（逐文件内容哈希）为准**，不以前缀归档哈希做内容对账。

## 3. 真机 GUI 复验（GOAL-02 代码全链）

`DSH_PET_VERIFY=1` → exit 0：

- captures 3 帧互异（`5ab121b3…` / `17cefb6e…` / `b2c68c49…`）——占位角色 gaze/idle/waving。
- `dshDegradeObserved=true`：F03 新语义下故障后 pet **继续独立渲染**（不再是旧"降级回手动"）。
- 证据：`artifacts/goal02/gui-placeholder/`（本地）。

## 4. 静态门禁

- `node scripts/scan-secrets.mjs` → 83 候选文件 0 命中，exit 0。
- `git status`：分支干净，本地=远程（SHA 见 FINAL_REPORT）。

## 5. 未执行/保持 UNVERIFIED

- 8 小时 soak：**未执行，保持 UNVERIFIED**（GOAL-01 的 10 分钟缩短版结论仍为参考性，不宣称完整通过）。
- 真实多显示器位置恢复：单屏环境，代码路径就绪，**UNVERIFIED**（人工清单待 Codex 真机）。
- 真实 agent 事件到达（P-B2 沿承）：需 pet-lab 内真实 agent 活动；本轮适配器/聚合器侧以 mock 事件全场景覆盖。
