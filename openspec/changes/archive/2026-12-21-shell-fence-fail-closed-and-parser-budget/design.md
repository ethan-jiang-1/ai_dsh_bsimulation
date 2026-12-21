# Design

## Context

- Touched plane: deterministic software plane（Host tool guard & untrusted parser primitives）。
- Checked rejected: `R-001`（`vendor/dsh` 只读）、`R-003`（零运行时 npm 依赖）、`R-023`（保护人工/治理文件）、`R-024`（单通道 fail-closed 解析）。

## Goals / Non-Goals

- Goals:
  - 封死受管 case 内无法静态可靠判定的动态/元编程 Bash 构造（`<(`/`>(`、`${!`、`exec` FD 重定向、`declare`/`typeset`/`local` `-n`、`alias`/`shopt`/`enable`、函数定义、动态命令头）。
  - 统一 `ParseBudget` 原语，消除 `session-log.ts` 四份重复 zstd 解压循环并给 `ingest-pdf.ts` 增加统一步数与输出预算。
  - 在 `openspec/rejected/run.md` 固化 `R-060`。
- Non-Goals:
  - 不重写或删除既有的 `shell.ts` 词法器（避免无必要回归面）。
  - 不阻断常规单引号字面量或 heredoc 数据体内的文本。
  - 不破坏 `readSessionHeader` 超过预算返回 `null`、`forEachSessionHeadEvent` 达到 `META_HEAD_BYTES` 提前停止、`decompressZstdFrames` / `forEachSessionEvent` 越界抛错的既有调用契约。

## Decisions

1. **`hasOpaqueShellMetasyntax(command)` 基于 `shellCodeOnly(command)` 做词法级扫描**：
   - 先用 `shellCodeOnly` 清空注释与 heredoc 数据体（已修复 `<<<` here-string 被误判为 heredoc 的问题），防止注释或 heredoc 内的 `alias` / `<(` / `${!` 误报。
   - 引号处理：elide `\\\n` 行续接；将 `'...'`、`"..."`、`$'...'`（经 `ansiCQuotedAt`）的解码字符保留到 word 文本供命令头/选项识别（防 `e'x'ec` / `'alias'` / `declare '-n'` 绕过）；在双引号内拦截 `${!` 并递归扫描 `$(...)` 与 `` `...` ``。
   - 在引号外拦截：`<(`、`>(`、`${!`；以及在语句边界（起始、`;`、`&&`、`||`、`|`、`\n`、`(`、`)`、`{`、`}`）后跳过前导重定向、`NAME=value` 与控制词检查：函数定义（含 `-`/`.`/空格 `w ( )`，要求 `()` 来自未引号括号）、`alias`/`shopt`/`enable`/`function`、`declare`/`typeset`/`local` 带 `-n`（含短参数捆绑如 `-gn`）、`exec` 带任意重定向/FD 操作符（在 `WRAPPER_PREFIXES` 解包前拦截）、以及命令头本身含未引号 `$` 或 `` ` ``。
   - 在 `egress.ts` `shellCommandTouchesProtected` 与 `role-guard.ts` `evaluateLeadBoundary` 同时接入，确保两条守卫共享同一个判断函数。
2. **`parse-budget.ts` + `forEachBoundedZstdFrame`**：
   - `createParseBudget` 提供 `chargeOutput(bytes)`、`chargeSteps(steps?)`、`remainingOutput()`、`usedOutput`、`usedSteps`，零依赖且可 100% 覆盖。
   - `session-log.ts` 四处 zstd 循环统一委托给 `forEachBoundedZstdFrame(raw, frames, options, visit)`，保证 per-frame 上限与总输出上限永远同步生效。
   - `ingest-pdf.ts` 用 `createParseBudget` 替代私有 `PdfTextBudget` 并在 `parsePdfObjects` / `unpackObjectStreams` / `hasEncryptedTrailerOrDict` / `parseToUnicodeCMap` / `decodeTjArray` / `extractTextFromContentStream` 计费步数上限（`MAX_PDF_PARSE_STEPS`）。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `hasOpaqueShellMetasyntax`（经 `egress.ts` / `role-guard.ts`） | 空命令放行（`false`） | 未闭合引号/残缺 `${!` 不崩溃并按安全边界判定 | 旧 `bsim` 包装脚本与受管 case 均适用 | 新受管 case 自动受护 | 无 session 状态，同/新 session 一致判定 | 拒绝无副作用，改用简单命令或 `bsim` CLI 可立即重试成功 |
| `createParseBudget` / `forEachBoundedZstdFrame` | 无限制选项默认 `Infinity` | 负数/NaN 字节或步数不绕过，超过即抛错/按调用方约定返回 `null` | 单帧与多帧历史 zstd 日志均受总预算约束 | 新 v4 多帧日志同样受限 | 无 session 状态，纯函数每调用独立创建预算 | 失败不修改磁盘日志，换合法输入立即成功 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `hasOpaqueShellMetasyntax`（经 `egress.ts` / `role-guard.ts`） | 沿用 `egress.ts` / `paths.ts` 既有 symlink containment；元语法拦截不触碰磁盘 | 纯内存字符串扫描，无 fs I/O |
| `createParseBudget` / `forEachBoundedZstdFrame` | 不改变 `session-log.ts` 既有路径校验 | 不可读/坏帧仍按既有 `bad zstd framing` / `null` fail-closed |

## Alternatives

- 全面禁止非 `bsim` 的所有 bash 命令：会破坏现有受管工作目录的 `cat`/`grep`/`sed -n`/`echo > work/note.md` 等合法工作流。
- 继续往 `shell.ts` 按语法补黑名单：不可判定，越补越臃肿。
- Promote to openspec/rejected/: yes (run: R-060 — 拒绝继续扩展开放式静态 Bash 模拟器)

## Risks / Trade-offs

- 若未来有人在 benign 测试里使用 `declare -n`、`exec 2>&1` 或 `<(`/`>(` 读文件，会被显式拒绝并引导为简单命令或工具调用；已核查 `tests/hitl/` 全部既有 benign 用例未触发。
- `MAX_PDF_PARSE_STEPS` 若设得过小可能误伤合法大 PDF，设为宽松但有界上限（`500_000` 步）且在跳过空白后计费，既挡住病态放大又不伤正常文档。

## Migration Plan

- `none`（无磁盘格式或既有 case 迁移）。
