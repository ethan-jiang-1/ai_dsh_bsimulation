---
topic: CLI contract for workspace-scoped runs
intent: Fix the exact command surface, directory classifier, protected roots, setup-record compatibility, adopt semantics, and start-process model so workspace-placement/creation/lifecycle/launch can be implemented and tested without inventing behavior during apply.
---

# CLI 契约：workspace 下的命令面

- date: 2026-11-01
- 服务：[workspace-placement](../../_archive/issues/2026-11-01-workspace-placement.md)（`workspace-placement` / `workspace-creation` / `workspace-lifecycle`）、[workspace-launch](../../_archive/issues/2026-11-01-workspace-launch.md)（`workspace-launch`）
- 证据：**C**（本仓 `scripts/bsim/**`、`src/lib/**` 阅读 + 现有测试）。落地前只需表驱动测试，不需要新的宿主证据。

## 0. 一句话

**一个 workspace 是「含合格 `runs/` 的目录」；一个 run set 是「含 `.bizsim.json` 或至少一个直接子目录含 `state.json` 的 `runs/`」。** 解析、创建、生命周期、doctor 都从这一条推出来，不再有「case root」这个第二概念。

## 1. 命令面（0.2.0）

| 命令 | 形态 | 相对今天的改动 |
|---|---|---|
| `bsim setup` | `--home H [--profile p] [--workspace W] [--create] [--port n] [--from-tarball tgz] [--link] [--confine-workspace] [--allow-global] [--json]` | `--data` 移除（直接报错）；`--workspace` 新；记录写可选 `workspace {path}` |
| `bsim start` | `[--workspace W] [--profile p] [--port n]` | 新增；解析 workspace → `BSIM_WORKSPACE` → exec `dsh` |
| `bsim init` | `--workspace W [--slug s] --bp <file> --type <t> [--question <text>]` | 位置参数 `<runDir>` 移除；落 `<W>/runs/case-<slug>` |
| `bsim list` | `[<dir>] [--workspace W] [--json]` | 增加 workspace 解析与目录分类 |
| `bsim index` | `[<dir>] [--workspace W]` | 同上；仍只写 `INDEX.md` |
| `bsim adopt` | `<case> --workspace W [--move] [--slug s]` | 新增 |
| `bsim workspace use` | `<dir>` | 新增；只改记录的 `workspace`（换默认而不重跑 setup，写者仍是 `bsim`） |
| `bsim doctor` | `[--home H] [--profile p] [--workspace W] [--port n] [--data] [--json]` | 增加 workspace 检查与数据卡两行 |
| 其它 | `status/check/advance/decide/...` 不变 | 仍以 run 路径为参数 |

## 2. 目录分类器（唯一实现，所有命令共用）

```text
qualifiesAsRunSet(dir) = dir 是目录 且 (
    dir/.bizsim.json 是文件
    ∨ 存在直接子目录 X 使 X/state.json 是文件 )

qualifiesAsWorkspace(dir) = dir 是目录 且 qualifiesAsRunSet(dir/runs)
```

解析按顺序命中，第一条成立即返回：

| # | 输入 | 条件 | 结果 |
|---|---|---|---|
| 1 | `--workspace W` / 位置参数 P | 路径存在且是目录 | 记为 `X` |
| 2 | 同上 | `X/state.json` 存在 | `{ kind: 'run', run: X }`——list 输出一行；index 拒绝 |
| 3 | 同上 | `qualifiesAsRunSet(X)` | `{ kind: 'runSet', runSet: X }`——旧根兼容 |
| 4 | 同上 | `X/runs` 不存在，或 `qualifiesAsRunSet(X/runs)` | `{ kind: 'workspace', workspace: X, runSet: X/runs }`（init 时 `X/runs` 可不存在） |
| 5 | 同上 | 都不成立 | 错误：打印命中的 `X`，并说明它既不是 workspace（没有合格 `runs/`）也不是 run set |
| 6 | 无显式路径 | `BSIM_WORKSPACE` 非空 | 按 1–5 解析它 |
| 7 | 无显式路径 | setup 记录有 `workspace` | 按 1–5 解析它；记录缺失目录 → 报错并给 `bsim workspace use` |
| 8 | 无显式路径 | 从 cwd 向上，最近的 D 使 `qualifiesAsWorkspace(D)` | `{ kind: 'workspace', workspace: D }` |
| 9 | 无显式路径 | 都没有 | 错误，列出三条可执行命令（`--workspace` / `BSIM_WORKSPACE` / `bsim setup --workspace`） |

注意 #3 与 #4 的顺序：**先判 run set 再判 workspace**。否则一个恰好含 `runs/` 的旧 run set 会被误判成 workspace。同理，run 的判定必须在最前，因为一个 run 目录里也可能有 `runs/`（例如用户把产物放进去）。

规则细节（全部要有测试）：

- **最近者优先**：嵌套 workspace 时取离 cwd 最近的一层。
- **cwd 在 run 里**：`<ws>/runs/case-x/basis` 向上不会命中（run 里没有 `runs/`），到 `<ws>` 命中。
- **显式路径不要求目录名叫 `runs`**：`bsim list /x/cases`（旧根）仍按 run set 处理，作为兼容读。
- **不猜**：同时存在多个 profile 记录且没有显式路径 → 报错列名，沿用现有行为。
- **canonical**：先 realpath 再比较；symlink 工作路径与真实路径视为同一 workspace。

## 3. 创建

`bsim init --workspace W`：

1. `W` 必须已存在且是目录（不代建；`bsim setup --workspace W --create` 才 `mkdir`）。
2. 拒绝：pack 根、`$DSH_HOME` 本身及其任何子目录、`$DSH_HOME/{profiles,sessions,bizsim,workspace-documents}`（冗余但明确）、文件。
3. `mkdir W/runs`（0700，已存在则复用）；写 `runs/.gitignore`（内容一行 `*`）与 `runs/.bizsim.json`（`{schema:1, created_at, pack:{name,version}}`，可重建）。
4. `slug` 默认 `YYYYMMDD-HHmm`（沿用 `new-case` 的 `defaultSlug`），`--slug` 覆盖；目标已存在 → 拒绝，不覆盖。
5. 之后调用现有 `initRun({ runDir, bpPath, runType, question })`，模板复制路径不变。

`bsim adopt <case> --workspace W [--move]`：

- 源必须是 run（有 `state.json`）；目标 `<W>/runs/<basename>`，默认**保持 basename**（避免触发「目录名与 run_id 不一致」的警告），`--slug` 才改名。
- 默认 copy；`--move` 在 copy 校验（文件数 + 字节数）通过后删除源；源在受保护根内则拒绝。
- 复制排除：`.bsim.lock`、`*.tmp`、`.git/`、`node_modules/`、`manifest.json`。
- `state.json#session_id` 保留：同一个 home 里 log 仍可读，`publish` 照旧；跨 home 时自然退化为 receipt-only（手册说明）。
- 审计：`logs/checks.md` 追加 `adopt` 行 + `logs/migration.json` 记源路径；**不改** `RUN_RECORD.md` / `state.json`。

## 4. 生命周期命令的位置

结构上**不需要改路径推导**，只需确认语义：

- `archive` 的目标本来就是 `dirname(caseDir)/.archive` —— runs 现在在 `<ws>/runs/` 下，所以归档自然落到 `<ws>/runs/.archive/`。
- `index` 写 `dirname(runSetRoot)/…`？不：它写 `runSetRoot/INDEX.md`，即 `<ws>/runs/INDEX.md`；沿用「只覆盖以 `# Cases (derived)` 开头的文件」的所有权保护。
- `export` 默认输出仍是 case 的兄弟文件；`import` 目标由调用者给（`<new-dir>`），要求落在某个 workspace 的 `runs/` 下（否则警告，不阻断，保留旧用法）。

## 4.5 `bsim workspace use <dir>`

只做三件事：校验目录（存在、可写、非受保护根）→ 读取当前 profile 的记录 → 写回 `workspace {path}`。
不建目录、不装包、不改 profile patch。用途：换默认 workspace 而不重跑整个 setup；页面永远不调它。
拒绝：没有 setup 记录（提示先 `bsim setup`）、目录不存在、目录是受保护根。

## 5. `setup.json` 兼容（技术细节）

当前 `validateSetupRecord` **把 `casesRoot` 列为必需字段**。新记录不再有它，所以：

- 必需字段改为：`home`、`profile`、`workspaceDocuments`、`binDir`、`installSpec`、`port`、`pack`；
- 可选：`workspace {path}`、`casesRoot`（旧记录仍有）；
- schema 仍是 `2`：形状（按 profile 的 registry）没变，只增删可选字段；
- `readSetup` 的调用方（doctor、list、new-case）在 `workspace` 缺失时回退到旧解析并打印一次弃用提示。

## 6. `bsim start` 的进程模型

```text
invocation = dshInvocation(flags)              // 复用：.ts → node --import tsx；.mjs/.js → node；其它 → 二进制
env = { ...process.env, BSIM_WORKSPACE: resolvedWorkspace }   // 解析失败则不设，交给页面 onboarding
child = spawn(invocation.file, [...invocation.args, '--profile', profile, '--port', port, ...rest],
              { stdio: 'inherit', env })
forward SIGINT/SIGTERM → child.kill(signal)
exit with child's code（被信号杀死时 128+signal）
```

- 不用 `execFileSync`（现在的 `runDsh` 用于一次性命令，会缓冲输出、拿不到 TTY）。
- 不解析/转发 URL：`dsh` 自己打印，`stdio:'inherit'` 原样呈现。
- Windows：`.cmd` 需要 `shell: true`（或直接让用户跑 `dsh`）；T-019 已声明 Windows 未支持，本 change 只保证 Linux/macOS 并写明。

## 7. 测试策略（每个 change 自带，不集中到最后）

| 行为 | 测试 |
|---|---|
| 分类器/解析表 | 表驱动：workspace / run set / run / 嵌套 / symlink / 多 profile / 无匹配 |
| 创建边界 | pack、home、home 子目录、文件、不存在 → 全部拒绝；正常路径产物清单 |
| `.gitignore` | 临时 `git init` 项目里 `git status` 前后对比 |
| adopt | copy 后源不变（哈希比对）；move 后源消失；同名冲突拒绝；session_id 保留 |
| archive/index | 位置正确 + 所有权保护（同名非生成文件不覆盖） |
| `start` | 用假 `dsh` 脚本（打印 argv/env 后退出）断言 env、参数、退出码、信号转发 |
| setup 记录 | 旧 schema-2 记录（有 `casesRoot`）可读；新记录（有 `workspace`）可读；两者共存 |
| doctor | 每种失败一行可诊断输出；`--data` 行数与 owner |

## 8. 风险

| 风险 | 处理 |
|---|---|
| 解析「最近者优先」在深层嵌套里反直觉 | 错误信息里打印命中的 workspace 路径；`--workspace` 永远可覆盖 |
| 用户目录里有同名 `runs/` 但不是我们的 | 合格判定要求 `.bizsim.json` 或带 `state.json` 的子目录；不满足就继续向上 |
| `--move` 半途失败 | copy 校验通过才删源；失败保留两侧并报出差异 |
| 二进制/大小写不敏感文件系统 | canonical 比较；测试覆盖 macOS 默认大小写不敏感路径 |
