# GOAL_03_FIX_MATRIX｜G02-F01—F06 修复矩阵（主控源码审查项）

| # | 缺陷 | 修复位置 | 回归测试 | 结果 |
|---|---|---|---|---|
| G02-F01 异步轮询竞争 | dshTick 异步后访问全局 dshClient；stop/start 竞争；重复调度 | `src/pet-engine/dshpoll.js`（新模块）：generation 绑定在途请求 + stop/restart 递增 + 递归调度仅存活链；`main.js` 接线（gracefulQuit → poller.stop） | `tests/engine/dshpoll.test.mjs` 8 用例：stop 后在途结果不落地/重开新代旧结果丢弃/quit 无写入无崩溃 | **FIXED**（8/8） |
| G02-F02 重连缺陷 | 同状态恢复 changed=false 不清降级；无安全状态；畸形无限重试 | dshpoll：**任意 ok 即恢复**（reconnect 事件）；5min 降级后 applySafeState（回 idle）；12 次连续失败 onGiveUp→手动（有限频率 30s）；畸形计入客户端失败 | dshpoll 8 用例：同状态恢复/异状态恢复/反复中断/关闭期间返回/安全状态/放弃上限 | **FIXED**（8/8） |
| G02-F03 瞬态残留 | animDesire.transientKey 不随播放结束清除→换装重放；tick() 与 currentRect() 帧不同步 | `anim.js` tick() 附带同帧 rect（两路径含 paused）+ rectFor 守卫；`petcontroller.js` tick() 同步清除已完成瞬态；优先级规则文档化（DSH 转换>本地瞬态；gaze 为机器内层） | petcontroller 4 新用例（完成清除/进行中保留跨包/DSH 覆盖本地/error 清除）+ anim 2 用例（rect 同帧/填充格守卫） | **FIXED**（6/6） |
| G02-F04 包与接口安全 | manifest 自身边界/包级边界/重复 ID/IPC 校验/重定向/回退死循环 | `characters.js`：manifest 文件 realpath+lstat+包根含界；sprite 包根含界+symlink 拒绝；重复 packId 首个胜出其余隔离；`main.js`：loopbackFetch redirect:'error'（禁重定向离机）；IPC payload 校验；sprite-error 回退记忆坏包（无无限跳包） | 现有 123 全绿 + 真机扫描/演练沿用；安全复审 §3 | **FIXED** |
| G02-F05 日志与托管 | engine-start 记录原始 argv（含 token）；WeakSet 守卫不清；部分监听失败泄漏 | `main.js` argv→仅 mode 标志；`plugin.js` init 失败/disabled 清除 applied；监听注册 try 包裹部分失败即回收 | 全量 123 + 日志抽查（engine-start 无 token/args） | **FIXED** |
| G02-F06 安装构建 | 无 Node 版本检查/postinstall 缺失/误报成功/卸载边界/版本不一致 | `scripts/win-launchers.js`（install.cmd Node≥20+npm ci 失败传播+electron 二进制检查+install.js 补跑；start-pet 不谎报运行；uninstall 保留/删除数据选项；全脚本非零退出码）；版本统一 0.1.0-rc.2 | 干净副本 7 步闭环（GOAL_02 TEST_REPORT §2 模式）exit 0 全过 + RC.2 构建 | **FIXED** |

新增发现并自主修复：paused 帧 rect 缺失（功能链演练暴露，uncaught-exception）→ anim.js 两路径统一附 rect；首轮 soak 无日志退出（可观测性缺口）→ gracefulQuit reason+stack 日志 + detached soak 脚本。
