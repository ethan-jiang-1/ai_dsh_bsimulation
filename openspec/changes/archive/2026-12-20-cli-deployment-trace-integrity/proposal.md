# Proposal: 2026-12-20-cli-deployment-trace-integrity

## Why

Round 1 的 C9 候选簇把 CLI 输入、profile 补丁所有权、隔离部署、trace/session 投影和版本导航放在同一个边界上检验，六处都让“看上去成功”超过真实证据：带值旗标后的 `--help` 被吞并真实写入 feedback；profile patch 的行/注释/卡片 YAML 解析与 symlink 写入破坏用户文件；doctor 对真实 `~/.dsh` 工作区零告警，失败 setup 留下 home/profile；冻结 trace 泄漏宿主机 cwd 且 20 行截断打坏 Markdown 表；session 摘要锁死首个工具列表，坏 zstd 崩溃且 unreadable-session 重复；v8 导航含不应出现的 brief gate，`migrate-case` 可洗白 v99/丢问题，`adopt` 接收 `.archive`，缺失 `--dsh` 崩溃。

## 可观察断言

- 入口: `parseCommand`/`bsim <command> --flag --help`、`removeRows`/`findBlockRow`/`writeProfilePatch`、`bsim doctor`/`bsim setup`、`traceSummaryDocument`/`traceRun`/`portableCaseText`、`summarizeSessionLog`/`diagnoseRun`、`nextGate`/`bsim migrate-case`/`bsim adopt`/`bsim start`。
- 看到: `--help` 只显示帮助且不写反馈；profile 补丁保行保注释、双单引号/键序正确且拒绝 symlink 祖先；doctor 对任一 DSH home 里的 workspace 报错，失败 setup 无残留；trace 不泄漏绝对 cwd、表格带表头和分隔行可解析；session 摘要取最新 `request/header` 工具，坏 zstd 返回单条 unreadable smell；v8 导航与 phase gates 一致，v99 迁移拒绝、受支持旧 case 问题保留、隐藏 `.archive` 与缺失 dsh 均优雅拒绝。
- 反例: 恢复任一处分歧分支，`tests/lib/run/round1-cli-deployment-trace.e2e.ts` 的对应命名回归变红。

## What Changes

- **CLI 与用户文件边界**：值旗标拒绝任何以 `--` 开头的下一 token；help 扫描不跳过这类 token。唯一明示例外是既有 `feedback --text` 自由文本契约（既有测试固定允许 `--foo`/`--help` 字面值），通过 `allowFlagLike` 保留，其它值旗标不放宽。profile 块切分同时识别裸 `-`、按 top-level 字段读取 id/disabled、仅把 config 内 `documentsDirectory` 作为路径，修复单引号 `''` 转义；尾随注释保留，removeRows 谓词只看块正文；writer 在 rename 前拒绝叶/父链 symlink。
- **部署与安装**：doctor 用 `dshHomeRoots()` 检查当前和默认 `~/.dsh` 对 workspace 的包含并作为 error；setup 失败时清理本轮新建的 profile/home。
- **trace/session 投影**：`portableCaseText` 的 root 替换按路径边界锚定；冻结 summary 的 cwd/workingDirectory 相对 workspace/. 化并做全文去主机路径；最近 20 行表保留表头与分隔行；session 摘要每次 request/header 都更新 tools；lead 日志读取异常被归一为单个 unreadable-session。
- **版本、迁移、adopt、start**：导航与 structure 的 expected Gate line 的所有 `phaseGates` 调用传 `state.run_schema_version`；migrate 检查 RUN_RECORD 声明的版本并拒绝不受支持的 v99，同时从源 RUN.md 原文读取问题而不是 readQuestion 的确认态占位；adopt 拒绝 `.`/`_` 开头的隐藏源目录名；`start` 监听 child `error` 并以 `bsim: start failed` 非零退出。
- 明确不做：不修改 vendor/dsh，不写 ~/.dsh，不新增迁移格式、配置 key 或 host patch；doctor 的检查仍是 read-only。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/profile-patch.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `tests/lib/run/round1-cli-deployment-trace.e2e.ts`, `tests/lib/README.md`
- Compatibility: 既有的合法 profile patch、合法 run/session/trace、正常 setup/doctor/adopt/start 行为保持；只拒绝此前错误接受的隐藏名称、未来 schema、越界 symlink 与缺失二进制。CLI 仍保留合法负值/文本值。
- Acceptance: `tests/lib/run/round1-cli-deployment-trace.e2e.ts` 6 条命名回归；既有 profile-patch、CLI、doctor/setup、trace/session-diagnose 套件保持绿色。

## Decomposition

- source_issue: `BUG-851-cli-value-flag-swallows-help`
- change_count: 1
- this_change: none
- carried_issues: `BUG-852-profile-patch-yaml-destruction-symlink`, `BUG-853-doctor-home-warning-setup-leftover`, `BUG-854-trace-summary-host-path-and-broken-table`, `BUG-855-session-summary-tool-latch-zstd-crash`, `BUG-856-v8-gates-migrate-adopt-start-boundaries`
- why_this_many: 同一 C9 契约：CLI/profile/deployment 的边界输入必须 fail closed，trace/session 投影必须以当前真相与可携带形态导出。
- not_split_because: 这些入口共用 `cli-main`、`env`、`paths`、`session-log` 的边界读取器；拆开修复会把同一 `--help`/profile 解析/路径脱敏/版本导航逻辑复制，并在入口与投影间再次漂移。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/args.ts`
- seam: protocol
- bounded question: CLI、profile、部署、trace/session 与迁移导航面对边界输入时，是否由同一边界读取器 fail closed 并保留用户数据？
- adjacent contracts: `platform/deployment`, `run/evidence`, `run/legacy`, `run/lifecycle`
- evidence seam: `tests/lib/run/round1-cli-deployment-trace.e2e.ts`
- not in scope: 协议证据（E）与数值内核（F）
- triggered policies: `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/args.ts`
- discovery entry: `openspec/specs/platform/deployment/spec.md`
- earliest capture layer: `tests/lib/run/round1-cli-deployment-trace.e2e.ts`
