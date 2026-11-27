# GOAL_01_TEST_MATRIX｜测试矩阵与证据登记

> 每行：测试 ID / 覆盖项 / 命令 / 通过标准 / 结果 / 证据位置。命令必须记录真实退出码。

## M1 插件（2026-11-27 全部执行完毕）

| ID | 覆盖项 | 命令 | 通过标准 | 结果 | 证据 |
|---|---|---|---|---|---|
| M1-T01 | 配置 Schema 校验 | `node --test "tests/plugin/*.test.mjs"` | 全部 ok，exit 0 | **PASS**（exit 0，26/26） | P1_TEST_REPORT §1 |
| M1-T02 | 状态枚举与来源标识 | 同上 | 未知状态降级 IDLE | **PASS** | 同上 |
| M1-T03 | 路由响应 Schema | 同上（进程内 mock ctx） | 最小字段、无敏感内容 | **PASS** | 同上 |
| M1-T04 | 生命周期清理 | 同上 | 路由/句柄清零 | **PASS** | 同上 |
| M1-T05 | 重复注册保护 | 同上 | 幂等拒绝双挂载 | **PASS** | 同上 |
| M1-T06 | 敏感信息扫描门禁 | `node scripts/scan-secrets.mjs` | exit 0 | **PASS**（0 命中） | 提交记录 |
| M1-T07 | tgz 构建与哈希 | `npm pack` + `sha256sum` + `tar -tzf` | 清单一致 | **PASS**（SHA `fcc096f2…7897e6`，10 文件对齐白名单） | P1_TEST_REPORT §3 |
| M1-T08 | pet-lab 安装/启用/停用/卸载 ×3 | `dsh plugin --profile pet-lab add/remove` | 三轮成功、无残留 | **PASS**（R1/R2/R3 全 exit 0；残留=可 rmdir 空 scope 目录；cycle1-5 启动日志） | P1_TEST_REPORT §5 + P1_ISOLATION_REPORT §4 |
| M1-T09 | desktop profile 哈希前后一致 | `sha256sum` 四文件对照（三次实测） | 逐字节一致 | **PASS** | P1_ISOLATION_REPORT §2 |
| M1-T10 | 监听边界（仅本机） | netstat + CLI 帮助 + 外部接口 curl | 仅 127.0.0.1；外部连接失败 | **PASS**（bind `127.0.0.1:3080`；外部 curl exit 7；无 IPv6；CLI 拒绝通配） | P1_CAPABILITY_PROBE 探针 D |
| M1-T11 | 探针 A（窗口）/B（事件） | 静态 + `/probe` 运行时枚举 | 三值结论 | **DONE**（A=不存在；B=总线存在/状态事件无证据；C/D 附加完成） | P1_CAPABILITY_PROBE |

## M2 渲染引擎（2026-11-27 执行）

| ID | 覆盖项 | 命令/方法 | 通过标准 | 结果 | 证据 |
|---|---|---|---|---|---|
| M2-T01 | 图集协议（布局/帧数/透明空格） | `node --test tests/shared/atlas.test.mjs` | 1536×2288/8×11/73 帧数学正确；padding 格不可绘制 | **PASS** | atlas.test 5/5 |
| M2-T02 | 动画状态机（优先级/回退/单次×3/gaze/pause） | `node --test tests/shared/anim.test.mjs` | 瞬态 3 次回 idle；gaze 22.5° 就近；暂停冻结；padding 不绘制 | **PASS**（修复 tick 时序 + totalPlays 字段名两处真缺陷） | anim.test 11/11 |
| M2-T03 | 缺失/损坏资源降级 | manifest 校验单测 + 真机扫描日志 | 非法 manifest 拒载不崩溃；哈希不符拒载 | **PASS**（真机曾实测 asuka manifest 被拒→引擎继续用占位包） | manifest.test 10/10 + engine log `pack-manifest-invalid` |
| M2-T04 | 单实例锁 | 真机双启动 | 第二实例快速退出、第一存活 | **PASS**（第二实例 4ms 记录 second-exit） | engine-*.jsonl |
| M2-T05 | 设置损坏恢复默认 | `node --test tests/engine/settings.test.mjs` | 损坏 JSON→defaults+recovered；未知键/越界值清理 | **PASS**（修复 loadSettings DI 默认参数缺陷） | settings.test 5/5 |
| M2-T06 | Windows 真机窗口+动画证据 | `DSH_PET_VERIFY=1 npx electron src/pet-engine/main.js` | 真机窗口三角色 × 三帧互异截图 | **PASS**（9 帧证据，哈希互异） | docs/p2/P2_TECH_SELECTION.md §5 |
| M2-T07 | Asuka 素材哈希核验与本地加载 | `node scripts/import-asuka-local.mjs …` + 真机加载 | 对账 SHA256SUMS.txt；校服/战斗服真实渲染 | **PASS**（51ecce00/0d402494 对账一致；双形态目检确认） | import 输出 + asuka-school/work/*.png |
| M2-T08 | Managed Mode D1 契约（stdin EOF→自退） | `node sandbox/m2-managed/test-managed.mjs` | ownership 回写 + ≤3s 自退 | **PASS**（27ms 自退；修复 stdin resume 缺陷） | 测试输出（本文档提交时摘录） |
| M2-T09 | Electron 能力 spike（D2 选型确认） | `npx electron scripts/spike-electron-capabilities.mjs` | 透明/置顶/穿透/托盘/单实例/DPI 全过 | **PASS**（scaleFactor 2.01；ready 167ms；内存基线 ~295MB） | artifacts/m2/spike-result.json |

## M3 联动与多角色（2026-11-27 执行）

| ID | 覆盖项 | 命令/方法 | 通过标准 | 结果 | 证据 |
|---|---|---|---|---|---|
| M3-T01 | Agent 状态协议（10 态 + 元数据） | `node --test tests/plugin/state.test.mjs` + `tests/engine/stateclient.test.mjs` | 10 态/来源/TTL/去重全覆盖 | **PASS** | 单测 16 用例 |
| M3-T02 | 真实 DSH 状态适配（事件名契约） | app.asar 静态证据 + 插件 v0.2 适配器单测（mock ctx emit） | 映射 idle/running→IDLE/WORKING、error→ERROR、approval→WAITING_APPROVAL；dispose 无残留；on 异常降级 | **PASS**（STATIC→适配器实现；事件到达=待真机活动，见 BLOCKERS P-B2） | agent-events.test 7/7 + asar offset 18786601 等 |
| M3-T03 | 插件 v0.2 pet-lab 真机注册 | add tgz → enable → boot → 检查插件日志 | agent-listeners-registered via ctx.on ×5 | **PASS**（PROJ-RT） | `Temp/dsh-desktop-pet/plugin.log.jsonl` |
| M3-T04 | 通信轮询器（限频/超时/去重/迟滞/降级） | `node --test tests/engine/stateclient.test.mjs` | 限频拦截首拍外请求；确认阈值 2；抖动不切；3 失败降级；恢复清除 | **PASS**（修复首拍限频误拦缺陷） | stateclient.test 9/9 |
| M3-T05 | 引擎自动降级（DoD #8） | `DSH_PET_VERIFY=1`（无插件 + stateSource=dsh） | 3 次失败→degradeToManual→手动模式 | **PASS**（dshDegradeObserved=true） | artifacts/m3 引擎 verify 输出 |
| M3-T06 | 状态→动画/形态映射（工作锁） | stateclient 单测 + main.js switchFormForWorking | WORKING 类→working 行+战斗服锁定；结束恢复校服；手动切换清除锁 | **PASS**（映射单测；形态锁定为真机待验项） | DSH_STATE_MAP 覆盖 10 态 |
| M3-T07 | 多角色包切换（占位 vs Asuka 双形态） | settings.formId 驱动 + 托盘菜单构建 + 三角色注册表 | 校服/战斗服/占位三包注册并真实渲染切换 | **PASS**（PROJ-RT，M2 证据 + registryIds） | artifacts/m2 + m3 GUI captures |
| M3-T08 | 角色包导入校验/防御 | manifest.test 10 用例（路径穿越/执行文件注入/超大 manifest） | 全部拒载不崩溃 | **PASS** | manifest.test |
| M3-T09 | Rei 接入准备 | docs/p3/P3_REI_ADAPTER_GUIDE.md | 规范就绪、不接素材、不标完成 | **DONE**（文档交付） | P3_REI_ADAPTER_GUIDE.md |

## M4 稳定性/安全（2026-11-27 执行）

| ID | 覆盖项 | 命令/方法 | 通过标准 | 结果 | 证据 |
|---|---|---|---|---|---|
| M4-T01 | 性能阈值先行 | docs/p4/P4_PERF_PLAN.md | 阈值测量前固化 | **DONE** | P4_PERF_PLAN |
| M4-T02 | 性能实测（启动/内存/CPU/帧调度） | `DSH_PET_PERF=1` 60s 采样 | 全部阈值 PASS | **PASS**（CPU 0.2%、p95 85ms、RSS 平稳、启动 167ms） | P4_PERFORMANCE_REPORT §1 |
| M4-T03a | 长时运行（缩短版 soak） | `DSH_PET_PERF=1 DSH_PET_PERF_MS=600000` | 10min RSS 增长 ≤30MB | **PASS**（+0.5MB）；**8h UNVERIFIED**（如实标注） | artifacts/m4/soak |
| M4-T03b | 资源缺失故障（spritesheet） | 改名 spritesheet 后启动 | 拒载跳过、引擎降级其他角色不崩溃、可恢复 | **PASS**（pack-sprite-missing + registryIds 仅 asuka） | artifacts/m4/fault-missing.log |
| M4-T03c | 安装包异常（损坏 tgz） | pnpm add 损坏 tgz | 明确失败、profile 依赖不被污染 | **PASS**（exit 1 + 日志；正常 tgz 复装成功） | artifacts/m4/corrupt-install.log |
| M4-T03d | DSH 失效降级 | M3-T05 降级演练 | 自动回手动 | **PASS**（dshDegradeObserved=true） | artifacts/m3 verify 输出 |
| M4-T04 | 安全与供应链审查 | npm audit + 依赖清单 + R1–R13 更新 | 0 漏洞；0 敏感入库文件；无阻断安全问题 | **PASS**（0 vulnerabilities；71 tracked 0 敏感） | docs/p4/P4_SECURITY_REVIEW.md |
| M4-T05 | RC 打包 + 哈希清单 | `node scripts/build-rc.mjs` | RC 树+tgz+SHA256SUMS；不含未授权素材 | **PASS**（见 FINAL_REPORT §产物） | releases/（本地） |

## 累计测试统计（2026-11-27）

- 单元/集成测试：**78 用例全过**（plugin 33 / shared 27 / engine 18... 以 `node --test` 汇总为准），扫描门禁 0 命中。
- 真机演练：M1 安装循环×3+M3 安装循环、降级演练、单实例、managed 27ms、损坏包、缺资源、soak 10min、GUI 证据 ×12 帧。
