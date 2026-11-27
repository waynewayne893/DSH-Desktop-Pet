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

## M2 渲染引擎（规划）

| ID | 覆盖项 | 结果 |
|---|---|---|
| M2-T01 | 图集协议（布局/帧数/透明空格） | 待执行 |
| M2-T02 | 动画状态机（优先级/回退/单次×3） | 待执行 |
| M2-T03 | 缺失/损坏资源降级 | 待执行 |
| M2-T04 | 单实例锁 | 待执行 |
| M2-T05 | 设置损坏恢复默认 | 待执行 |
| M2-T06 | Windows 真机窗口+动画运行证据（截图/录屏） | 待执行 |
| M2-T07 | Asuka 素材哈希核验与本地加载 | 待执行 |

## M3 联动与多角色（规划）→ M4 稳定性/安全（规划）：见 GOAL_01_MASTER_PLAN §里程碑地图，随执行登记。
