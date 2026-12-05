# DSH Black — 完整实施计划（v15，现行版）

> 目标：把 DSH 做成**真正跑在手机里的手机版**——引擎在 APK 内自启动，不依赖电脑；
> 全部字节由 GitHub Actions 构建；本地只写代码，绝不本地打包。

## 0. 不可协商的硬约束（来自任务书）

| # | 约束 | 执行方式 |
|---|---|---|
| C1 | APK 只能由 Actions 产出 | 本地无 flutter/dart/gradle/java（已核实）；工作区只有源码 |
| C2 | 公开仓 `coserplay/DSH-black` 为唯一同步与构建仓 | Git Data API 单 commit 推送 |
| C3 | 下载/克隆/推送 ≥30MB/s 且断点续传 | 镜像优先 + Range 分块 + 落盘续传 + sha256 校验 |
| C4 | 推送后校验完整性、仓库无多余内容 | 每次 sync 比对 blob sha；`.gitignore` 阻断产物 |
| C5 | 禁止虚假/占位/模拟 | 每个结论附命令与输出；做不到就写"缺什么能力" |
| C6 | 单人完成 | 不启用队友 |

## 1. 分层架构

```
┌──────────────────────────────────────────────┐
│ UI 层   Flutter：对话 / 会话 / 终端 / 文件 / 游戏 / 设置 │
├──────────────────────────────────────────────┤
│ 桥接层  MethodChannel「dsh/engine」：启动/停止/日志/端口  │
├──────────────────────────────────────────────┤
│ 引擎层  Debian arm64 rootfs + Node 24 + @deepseek-ai/dsh │
│         proot 做 rootfs 隔离；node 监听 127.0.0.1:PORT   │
├──────────────────────────────────────────────┤
│ 执行层  RAL（Root Abstraction Layer）四档                │
│         R0 proot / R1 子进程注入 / R2 Shizuku / R3 Magisk│
├──────────────────────────────────────────────┤
│ 扩展层  dsh-offense / dsh-hook / dsh-games / dsh-store   │
└──────────────────────────────────────────────┘
```

### 目录契约

```
app/                     Flutter 源码（lib 为权威，平台目录由 CI 生成）
app/android/…/jniLibs/   CI 放入 libproot.so / libtalloc.so（运行期可执行）
runtime/                 引擎打包清单（版本、sha256、URL 优先级）
scripts/                 push.mjs / fetch-fast.mjs / verify-bundle.mjs
docs/                    PLAN.md、transfer-report.md、capability-matrix.md
.github/workflows/apk.yml 唯一构建路径
```

## 2. 阶段与验收

### P1 管线（已完成 ✅）
- 交付：Actions 出签名 APK；推送单 commit。
- 证据：run 47557684563 success；APK 19,176,150B；sha256 `b1f3230d…794fbd`（CI 日志同值）。

### P2 引擎进 APK（进行中）
- 内容：proot + Debian rootfs + Node 24 + dsh 引擎随 APK 分发；App 启动即在本地拉起引擎并显示 Web/原生界面。
- 验收：设备上打开 App → 3s 内出现 DSH 会话页 → 发一条消息得到模型回复；`dsh-engine.log` 有 node 版本与端口。
- 现状：proot 5.1.107.104 (aarch64) 已取得，缺 `libandroid-shmem.so`（下一步）；rootfs 与 Node 打包脚本待写。

### P3 原生 UI 与协议层
- DshTransport：`/connect?token=` → `POST /api`（multipart）→ `WS /api/remote.mux`；断线退避 500ms→10s，抖动 50–100%。
- 会话/分叉/回退、模型切换、密钥 Keystore + AES-GCM。
- 验收：断网 30s 重连后消息不丢；密钥只以密文落盘（`strings` 检查不到明文）。

### P4 四档 root（RAL）
- R0：proot + fakeroot 映射，`apt install` 可用。
- R1：目标作为子进程，ptrace/`/proc/pid/mem` 读写、LD_PRELOAD 函数替换（**已在真机验证**：time()→1700000000、hp 100→999、断言 4/4）。
- R2：Shizuku/无线 ADB 的 uid 2000 通道。
- R3：Magisk 模块（可选）。
- 验收：每档给出 `dsh-root doctor` 的真实能力表；无能力时必须返回 `capability_unavailable`。

### P5 扩展子系统
- dsh-offense：nmap/sqlmap/nuclei/mitmproxy/chisel，`dsh-offense doctor` 逐项自检；raw socket 不可用则走 `-sT`，MITM 走 VpnService。
- dsh-hook：LD_PRELOAD + gadget + `libdshx` 游戏 API 表。
- dsh-games：多源搜索（Play/APKPure/APKCombo/QooApp/TapTap/Steam/GOG/itch/F-Droid/Web 兜底 + 归档源）、套件安装状态机、GMS 容器、更新与分包合成、AI 改造、实时数据抓取。

### P6 稳定性与交付
- 冷启动 <3s、连续 72h 不崩、终端 10 万行不卡；release 附 `evidence/`（日志、sha256、run URL）。

## 3. 传输方案（C3 落地）

1. `runtime/sources.json`：每类资源多源（TUNA/阿里/华为/npmmirror/官方），带优先级。
2. `scripts/fetch-fast.mjs`：4MB 探速 → aria2c 16 线程续传 → sha256+size 校验 → 3 源×3 重试；连续 3 次 <20MB/s 中止并报错。
3. 克隆：`--depth=1 --filter=blob:none --no-tags --single-branch`；大仓禁止整仓。
4. 推送：Git Data API 单 commit；每次记录耗时与字节数入 `docs/transfer-report.md`。

## 4. 已知边界（不粉饰）

- proot 无独立内核：无 systemd、无 Docker、无内核模块。
- R1 只覆盖"自己拉起的子进程"，跨 App 进程不可见。
- 容器内 GMS 过不了 Play Integrity 强校验，游戏兼容分 A/B/C 级。
- 部分游戏需真实签名的系统级 GMS，只有 R3 可解。

## 5. 进度表

| 阶段 | 状态 | 证据 |
|---|---|---|
| P1 管线 | ✅ 完成 | run 47557684563 / APK sha256 b1f3230d… |
| P2 引擎 | 🟡 进行中 | proot 已取，缺 libandroid-shmem；rootfs 待打包 |
| P3 UI/协议 | ⬜ 未开始 | — |
| P4 RAL | 🟡 R1 已验 | time() 替换、内存写 100→999 |
| P5 扩展 | ⬜ 未开始 | — |
| P6 稳定性 | ⬜ 未开始 | — |
