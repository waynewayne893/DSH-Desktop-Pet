# P1_TEST_REPORT｜M1 插件自动化测试与安装循环记录

日期：2026-11-27。全部命令在本仓库根目录实跑；退出码为真实 shell 退出码。`PROJ-RT`

## 1. 单元测试（26 用例）

命令：`node --test "tests/plugin/*.test.mjs"` → **exit 0，26 pass / 0 fail**（本会话两次复跑一致）。

覆盖映射（对应 GOAL_01_TEST_MATRIX）：

| 覆盖项 | 用例数 | 关键断言 |
|---|---|---|
| 配置 Schema 校验（T01） | 3 | 未知键拒绝；routePrefix 正则；enabled 布尔 |
| 状态枚举与来源（T02） | 6 | 10 状态全收；未知状态降级 IDLE/UNAVAILABLE；TTL 过期回 UNAVAILABLE；同态去重 updatedAt 稳定 |
| 路由响应 Schema（T03） | 5 | prefix 单挂载；health/version/state/probe 最小字段；404；无敏感内容标记 |
| 生命周期清理（T04） | 1 | dispose 后路由清零（无残留） |
| 重复注册保护（T05） | 1 | 同 ctx 二次 apply 拒绝（WeakSet 守卫） |
| D1 受管生命周期契约 | 4 | managed 参数序；ownership 文件写/校验回环；token/pid 不匹配拒绝 |
| 缺失服务防护 | 2 | 无 webServer / 无 ctx 时 fail-fast 错误码 |

## 2. 敏感信息扫描门禁

命令：`node scripts/scan-secrets.mjs` → exit 0（0 命中）。提交前强制门禁（AUDIT-01 F02）。

## 3. tgz 构建与内容清单

- 命令：`npm pack ./src/plugin --pack-destination artifacts/m1`
- 产物：`artifacts/m1/local-dsh-desktop-pet-0.1.0-alpha.1.tgz`
- SHA-256：`fcc096f2a207a99e95b3d1239b05414146ddbb76a46dcd9810c207e9297897e6`（本会话复算一致）
- 内容清单（`tar -tzf` 实读，10 文件，与 package.json `files` 白名单逐一对应，无多余文件）：
  `package/index.js, package/package.json, package/README.md, package/cordis.patch.yml, package/src/{plugin,state,config,lifecycle,logger,errors}.js`

锁文件说明：插件为**零运行时依赖**（peerDeps 空、无 dependencies），无独立 lockfile 需求；宿主侧依赖解析由 pet-lab profile 的 pnpm-lock 管理（属本机 profile 数据，不入库）。

## 4. 真机端点验证（cycle 4，插件启用 + pet-lab 实跑）

启动：`dsh --profile pet-lab --no-open` → webServer 监听 `127.0.0.1:3080`（netstat 实证）。curl 实测：

| 端点 | HTTP | 关键响应字段（脱敏全文） |
|---|---|---|
| `/dsh-desktop-pet/health` | 200 | `ok:true, version 0.1.0-alpha.1, uptimeSec, pid=<host pid>, stateSource MOCK` |
| `/dsh-desktop-pet/version` | 200 | `protocol dsh-desktop-pet-state/v1, states[10], ctxServices[fiber]` |
| `/dsh-desktop-pet/state` | 200 | 初始 `UNAVAILABLE/UNAVAILABLE` + protocolVersion/updatedAt/expiresAt |
| `/dsh-desktop-pet/probe` | 200 | 服务探针结果（见 P1_CAPABILITY_PROBE） |
| 未知后缀 | 404 | `{"error":"not found"}` |

pid 与宿主进程一致 → 插件随宿主进程内运行（非独立服务）。`PROJ-RT`

## 5. 安装/启用/停用/卸载循环（≥3 轮，全记录）

管理命令（P-C 实证）：`dsh plugin --profile pet-lab <pnpm-args>`（add/remove/why 转发 pnpm）。

| 轮次 | 安装 exit | 启用/停用 | 卸载 exit | 残留核验 |
|---|---|---|---|---|
| R1 | 0（add，`+ @local/dsh-desktop-pet 0.1.0-alpha.1`） | patch 行 enabled=true 启动成功（cycle1-3，前会话） | 0（remove，deps 清零） | 仅空 scope 目录 `@local/`（无文件无链接）+ `.pnpm` 干净 |
| R2 | 0（index.js 在位核验） | —（本轮为快速复现性验证） | 0；`rmdir @local` exit 0（证明确为空） | 全净 |
| R3 | 0（`pnpm why` 确认依赖边） | 启动 + 四端点 200（cycle4） | 0 | `@local` 已消失、`.pnpm` 无 desktop-pet 条目、package.json 0 处引用 |
| 终态 | — | patch 行复位 disabled（bundle 插入默认模式） | — | cycle5 启动无激活错误，路由 404 |

**残留结论**：pnpm remove 后唯一残留是空 scope 目录（pnpm 已知行为，无文件/无符号链接/无进程），人工可 rmdir；无异常资源残留。

## 6. 已知问题

1. 插件路由不受宿主 `?token=` 信任围栏保护（本机任意本地进程可读 4 个只读端点）——见 DECISION_LOG D6 风险评估与缓解。
2. 路由挂载采用 `kind:"prefix"` 单挂载 + 内部分发（`kind:"exact"` 两段路由在宿主未解析，PROJ-RT 前会话发现）；对宿主路由器行为的依赖已在单测中固定。
