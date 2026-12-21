# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-928 | 重叠 `bfrange`（每行 `<0000> <FFFF> <0041>`） | 同 64k×320k 形状：non-overlap 35 ms，overlap 20 s 超时（O(ranges×codes)） | `tests/lib/run/round2-parser-budgets.e2e.ts` :: overlapping PDF bfrange ranges keep lookup linear |
| BUG-929 | `beginbfrange` 重复且无 `endbfrange` | CMap 块 regex O(n²)：64k → 12.6 s | `tests/lib/run/round2-parser-budgets.e2e.ts` :: unterminated PDF CMap blocks stay linear |
| BUG-930 | 1 MB 长 bfrange target × 2000 codes | 5 亿字符，128 MB heap OOM（SIGABRT） | `tests/lib/run/round2-parser-budgets.e2e.ts` :: a long PDF bfrange target cannot amplify decoded output past the budget |
| BUG-931 | 17k 个 59 B zstd 小帧（1 MB 文件） | `readSessionHeader` 解压 17 GiB / 9.5 s；`readSessionText` 会拒 | `tests/lib/run/round2-parser-budgets.e2e.ts` :: readSessionHeader shares the zstd aggregate budget |
| BUG-932 | 末帧压缩后 205 KB（窗口 128 KiB） | `readSessionTailText` 返回 ''，last cwd 丢失 | `tests/lib/run/round2-parser-budgets.e2e.ts` :: a compressed frame larger than the tail window still yields its last committed lines |
| BUG-933 | 64k objects × 32k `trailer` tokens | trailer 扫描 2.38 s（10 个 trailer 为 136 ms） | `tests/lib/run/round2-parser-budgets.e2e.ts` :: the PDF trailer scan stays linear in objects and trailer tokens |
| BUG-934 | tar 里 `i.md` 与 `ı.md` | host 两者共存，但 readTar 抛 case-insensitive duplicate | `tests/lib/run/round2-containment-residuals.spec.ts` :: names the host keeps apart are not treated as a tar collision |
| BUG-935 | 1 个根 log + 128 个 media 附件（129 entry） | 抛 ZIP contains too many entries；真实 DSH export 带附件 | `tests/lib/evidence/trajectory-diagnose.spec.ts` :: a real export ZIP with attachments is diagnosed |
| BUG-936 | 250 行 CSV | extracted 只有 199 行，无 truncation note / record.truncated | `tests/lib/run/ingest.spec.ts` :: a 200+ row CSV records its truncation like XLSX |
| BUG-937 | DOCX `mc:AlternateContent` 两个 `mc:Choice` | 两个分支文本都拼接（重复） | `tests/lib/run/round2-parser-budgets.e2e.ts` :: DOCX AlternateContent emits only the first understood Choice |

## Context

- deterministic software plane；无 model-visible prompt 变更。
- Owner: `lib/ingest-pdf.ts`, `ingest-ooxml.ts`, `ingest.ts`, `session-log.ts`, `case-tar.ts`, `trajectory-diagnose.ts`, `trace.ts`。
- Checked rejected: `openspec/rejected/run.md` R-019/R-024/R-031, `openspec/rejected/platform.md` R-001 — 无一条被复活。
- 预算口径：bounded = 输出/时间在既有预算内；linear = 对输入类线性；lossless = well-formed 输入文本/结构保持。

## Goals / Non-Goals

- Goal: 10 条永久回归在修复后通过；攻击形状不再超时/OOM/静默丢；well-formed 输入保持。
- Goal: 修复在 parser owner 内，不新增 spec 条款。
- Non-Goal: 不改 vendor/dsh；不修非 parser cluster；不做 drive-by 重构。

## Decisions

- **BUG-928**：bfrange 每宽度索引把重叠区间合并（或等价的区间查找），不再靠 `prefixMax` 反向扫描；保持 target increment 语义。
- **BUG-929**：`parseToUnicodeCMap` 的三个 lazy block regex 换线性扫描（逐 opener 只前进一次）。
- **BUG-930**：给单次 CMap 查找 / 总解码文本加预算；超限 fail closed（不产生 5 亿字符）。
- **BUG-931**：`readSessionHeader` 的 zstd 循环共享 `MAX_ZSTD_TOTAL_BYTES` 聚合预算。
- **BUG-932**：tail 窗口在窗口内找不到帧起点时向前读取到合法帧起点（或按 compressed frame 的预算读）；仍受窗口/预算约束。
- **BUG-933**：trailer 位置用排序后的 stream interval 索引判断 in-stream，不再每 token 全表 `.some`。
- **BUG-934**：`foldArchiveCase` 只把 host 真会冲突的 case fold 视作碰撞（dotless ı 与 i 不折叠）。
- **BUG-935**：export ZIP entry 上限只计 log 文件（跳过 `media/`、`files/` 等附件）。
- **BUG-936**：CSV/TSV 截断写与 XLSX 同样的 truncation note 与 manifest 标志。
- **BUG-937**：`unwrapAlternateContent` 只取第一个可理解的 `mc:Choice`（无 Choice 才用 Fallback）。
- 全 10 卡：先写红测试（在未修树上断言失败），再改代码；不弱化现有测试。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| PDF bfrange / CMap 预算 | 合法 CMap 正常解码 | 重叠/未闭合/超长 target → 预算内失败或线性完成 | n/a | n/a | n/a | 幂等 |
| session zstd / tail 预算 | 合法日志正常读 | 多帧/大压缩帧 → 共享预算，不 OOM | 旧 generation 同判 | 新 generation 同判 | 同 session / 新 session 同判 | 幂等 |
| tar case-fold | 不冲突名通过 | 真冲突（ß/ss、ς/σ）拒绝；host 保留的 ı/i 通过 | n/a | n/a | n/a | 幂等 |
| export ZIP entry 预算 | 正常导出通过 | 附件不计入 log entry 上限；超 log 上限拒绝 | n/a | n/a | n/a | 幂等 |
| CSV/DOCX 文本边界 | 合法文本无损 | 截断显式记录；多 Choice 只取第一个 | n/a | n/a | n/a | 幂等 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| 本 cluster 的 parser | 不跟随逃逸 symlink（既有 containment） | 不可读 → contained 错误 / 预算 fail closed，不 throw 原始 errno |

## Alternatives

- 拆成 10 个 change：更符合 bug-fix 的窄 cluster 偏好，但用户明确要求少 change，且 10 条共享同一 parser-budget 规则；不采用。
- 用 timeout 兜底而不修复杂度：把真实负载变成超时，不是 bounded；不采用。
- Promote to openspec/rejected/: no (local repair of existing requirements; no rejected route revived)

## Risks / Trade-offs

- 线性化/索引改写可能改文本结果：用既有 well-formed 样本与新增 boundary 断言守护。
- 预算收紧可能拒绝合法大文档：预算取既有常量，不降低阈值；合法 boundary 测试保持。
- 计时类测试对机器负载敏感：沿用 round2 的 10 s/child-timeout 形式，避免过紧阈值。

## Migration Plan

none

## Open Questions

none
