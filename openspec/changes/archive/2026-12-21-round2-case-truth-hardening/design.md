# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-859 | 内部 symlink `jump -> x/y` + `..` target | caseFiles.read validates the canonical target but reads the lexical path (symlink + .. escapes the case)（`caseFiles.read` 读 lexical 外文件） | tests/lib/run/round2-read-containment.spec.ts :: caseFiles.read reads the canonical target, not the lexical path |
| BUG-860 | 4 个 40MiB zstd frame 拼接 | zstd bound is per-frame only: concatenated frames decompress without a total budget（160MiB 输出 / 128MB heap OOM） | tests/lib/run/round2-parser-budgets.e2e.ts :: concatenated zstd frames share one output budget |
| BUG-861 | bfrange ranges × codes 同时翻倍 | PDF lazy bfrange lookup is O(ranges × codes)（5.6s 二次方） | tests/lib/run/round2-parser-budgets.e2e.ts :: PDF bfrange lookup stays linear in ranges and codes |
| BUG-862 | 40k `/Length 0` stream 对象 | PDF object scan re-scans endstream to EOF for every object (O(n²))（57s 二次方） | tests/lib/run/round2-parser-budgets.e2e.ts :: PDF object bounds do not rescan the file per object |
| BUG-863 | 160k 未闭合 `<w:t>` | OOXML extractInlineText lazy closing-tag regex is O(n²) on unclosed <w:t>（15.9s 二次方） | tests/lib/run/round2-parser-budgets.e2e.ts :: unclosed OOXML inline tags do not scan to EOF per tag |
| BUG-864 | 200KiB 单 frame >128KiB window | readSessionTailText returns empty for a valid frame larger than the 128 KiB window（tail=''，last cwd 丢失） | tests/lib/run/round2-parser-budgets.e2e.ts :: a valid zstd frame larger than the tail window still yields its last committed lines |
| BUG-865 | `aß.md` / `ass.md` 在 APFS 冲突 | tar duplicate guard uses JS lowercase, not full case-fold (ß/ss, ς/σ collide on APFS)（静默丢文件） | tests/lib/run/round2-containment-residuals.spec.ts :: tar import rejects entries that collide under host case folding |
| BUG-866 | corrupt/unreadable basis/sources | structure gate returns gate crashed: for corrupt or unreadable Basis sources（structure `gate crashed:`） | tests/lib/gates/round2-gate-totality.spec.ts :: structure returns data for corrupt or unreadable Basis sources |
| BUG-867 | chmod 000 deliverables/ | chmod 000 deliverables/ leaks raw EACCES and an absolute host path through brief/final/structure（raw EACCES + 绝对路径） | tests/lib/gates/hostile-artifact-matrix.spec.ts :: unreadable deliverables directory is a contained gate error |
| BUG-868 | 8 gate × wrong-kind artifact | direct gate functions still throw on wrong-kind artifacts after the hostile sweep (8 gates)（direct gate 抛异常） | tests/lib/gates/round2-gate-totality.spec.ts :: every direct gate returns data on wrong-kind artifacts |
| BUG-869 | v9 agent_pack wrong type | legacy v9 state with non-string agent_pack name/version makes pack/record/structure gate crash（pack/record/structure crash） | tests/lib/gates/round2-gate-totality.spec.ts :: legacy v9 agent_pack wrong types return gate data |
| BUG-870 | setup --create 后 record 写失败 | bsim setup --create leaves the newly created workspace behind when the setup-record write fails（workspace 残留） | tests/cli/setup-leftover.e2e.ts :: a failed setup removes a workspace it created |
| BUG-871 | archived card + bogus change id | openspec:archive reports success for a nonexistent change id when the issue card is already archived（exit 0 "archived"） | tests/checks/openspec/archive-change.test.ts :: an archived card does not close out a nonexistent change id |
| BUG-872 | git mv pack → docs | pre-push path router classifies a rename by destination only and skips the pack lane（docs lane only） | tests/checks/dev/pre-push-route.test.ts :: a pack source renamed into docs keeps the pack lane |
| BUG-873 | logs/checks.md dir + detail=process | projection?detail=process leaks the absolute run directory in errors[]（绝对 runDir 泄漏） | tests/lib/cockpit/process-detail-portability.spec.ts :: detail=process errors never carry the absolute run directory |
| BUG-874 | workingDirectory.set 抛错 + takeover | failed takeover restores state.json and CURRENT.md but still appends the journal.md release line（journal 释放行残留） | tests/lib/host/round2-takeover-journal.spec.ts :: a failed takeover leaves journal.md unchanged |
| BUG-875 | blocked / superseded / revise | projection.research.approved disagrees with researchApprovalOf after block, superseded, or revise（projection approved ≠ predicate） | tests/lib/cockpit/round2-projection-truth.spec.ts :: projection research approval equals researchApprovalOf after block, superseded, and revise |
| BUG-876 | present receipt 指向 ASSESSMENT.md | projection.publish.verified counts any receipt line and the dossier says Verified published while publishRun refuses（verified=true vs publishRun 拒绝） | tests/lib/cockpit/round2-projection-truth.spec.ts :: publish.verified requires a FINAL.md receipt for the current session |
| BUG-877 | rerun 后 takeover 到 session-b | bsim session --takeover after a rerun drops the present-evidence watermark and a pre-rerun presentation publishes the new FINAL（旧 present 可发布） | tests/lib/run/state-sequence-invariants.spec.ts :: a takeover after rerun cannot reuse a pre-rerun presentation |
| BUG-878 | present.invalidated.json 为目录 + rerun | bsim rerun commits state and history before the invalidation write; a marker write failure leaves the run advanced and unretryable（已 commit、不可重试） | tests/lib/run/round2-rerun-transaction.spec.ts :: a failed invalidation write rolls back the rerun |
| BUG-879 | reviewed H2 后 review_route candidates | review_route switch to candidates after an H2 recorded at reviewed leaves that H2 in force and decision_review closes without a validated H2（用 reviewed H2 关闭） | tests/lib/run/state-sequence-invariants.spec.ts :: a reviewed H2 does not validate a later candidate comparison set |
| BUG-880 | `echo x > $'state\x2ejson'` | bash ANSI-C quoting $'...' bypasses the shell write fence and the Lead role guard（guard ALLOW，真 bash 写 state） | tests/hitl/bash-differential.e2e.ts :: ANSI-C quoting of a protected path is denied by every shell guard |
| BUG-881 | URL + license 各一个反引号 | research record writes a Sources row its own gate rejects (G11) via an unescaped backtick（G11 3/8 列） | tests/lib/run/round2-writer-roundtrip.spec.ts :: research record round-trips a backtick and backslash URL through checkSources |
| BUG-882 | `--question '  ## Next'` | a leading-whitespace heading question passes bsim init but check structure fails G8 after H0 confirm（init 0，structure G8） | tests/lib/run/round2-question-roundtrip.spec.ts :: a leading-whitespace heading question is refused before the case is published |
| BUG-883 | v8 reviewed projection | projection.process.gates ignores run_schema_version and advertises the v9-only brief gate to v8 runs（gates 含 brief） | tests/lib/cockpit/round2-projection-truth.spec.ts :: v8 projection.process.gates uses the versioned phase-gate table |
| BUG-884 | ask option label `pending: x` | writeBrief accepts an ask option label pending: … that checkBrief then rejects as a placeholder（writeBrief true / checkBrief 红） | tests/lib/gates/round2-brief-roundtrip.spec.ts :: writeBrief refuses or escapes a pending: ask option label |
| BUG-885 | closed 后改 `- Gate:` 行 | at phase closed an edited - Gate: line passes checkStructure (only a missing line is caught)（checkStructure 通过） | tests/lib/gates/round2-gate-totality.spec.ts :: an edited Gate line at closed fails structure |
| BUG-886 | legacy + RUN_RECORD.md 目录 | runGates (plural) throws on a hostile artifact where runGate returns data（runGates 抛错） | tests/lib/gates/round2-gate-totality.spec.ts :: runGates returns data for a legacy run with a directory RUN_RECORD.md |
| BUG-887 | 20k 深 DECISION.json | deeply nested DECISION.json makes brief and final gate crash with a stack overflow（brief/final stack overflow） | tests/lib/gates/round2-gate-totality.spec.ts :: a deeply nested DECISION.json is contained gate data |
| BUG-888 | chmod 000 basis/ | an unreadable parent directory is reported as a missing artifact instead of unreadable（报 missing） | tests/lib/gates/hostile-artifact-matrix.spec.ts :: an unreadable basis directory is reported as unreadable, not missing |
| BUG-889 | `bsim bogus --help` | bsim <unknown> --help prints global help and exits 0 instead of refusing the command（exit 0 全局 help） | tests/cli/commands-errors.spec.ts :: an unknown command with --help still exits 2 |
| BUG-890 | agent_pack digest mismatch | bsim feedback and block write under a same-schema agent_pack mismatch while other writers refuse（feedback/block exit 0 写盘） | tests/cli/agent-pack-writers.e2e.ts :: feedback and block refuse an agent_pack mismatch without writing |
| BUG-891 | 反斜杠+换行 line continuation | bash backslash-newline line continuation hides a protected write target from every shell guard（guard ALLOW，真 bash 写 state.json） | tests/hitl/bash-differential.e2e.ts :: a backslash-newline line continuation cannot hide a protected write target |

## Context

- 一个 change 由用户明确要求（OpenSpec change 成本高）；33 张卡共享 case-truth 不变量
  （bounded / contained / single-owned / fail closed）的 8 个 owner 子族。
- deterministic software plane（无 model-visible prompt 变更）。
- Checked rejected: `openspec/rejected/run.md` R-019, R-020, R-021, R-022；另扫
  `openspec/rejected/repo.md` 的 R-049/R-052/R-053/R-057。没有重开被拒路线；所有修复都
  在现有 owner 内（单一写者、contained 读、fail-closed gate）。

## Goals / Non-Goals

- Goal: 33 张卡（28 P0/P1 + 5 P2）各自的永久回归在修复后通过，且 prove-red 逐卡
  RED→GREEN；全量 `pnpm verify:closeout` 绿。
- Non-Goal: 不改 `vendor/dsh`；不新增 spec 条款；不改变已声明的合同；不做无关重构。

## Decisions

- **read/containment**: `caseFiles.read` 统一用 `assertContainedPath().target`（canonical）
  读取；`finalFile` 的 EACCES 走 contained 错误分类（`isArtifactReadError` 文案）；`exists`
  用 `lstatOrNull` 区分 missing / unreadable。**Boundary**: 正常读、G17/G18 拒绝路径不变。
- **parsers**: zstd 解压统一聚合预算（帧数 × 单帧 ≤ 总预算）；PDF bfrange 用排序范围
  二分/索引查找；PDF object bounds 预计算 endstream/endobj 位置；OOXML 用线性扫描替代
  lazy 闭合标签 regex；tail 对超窗口的合法帧取末行（capped）；tar 碰撞用 full case-fold
  并在写盘前拒绝。**Boundary**: 合法输入文本无损、单帧炸弹仍拒。
- **gate totality**: 所有 gate 用统一 `gateData` 包裹（含 8 个未包 gate）；`basisDigest`
  失败不丢 ArtifactReadError 分类；`runGates` 默认参数错误走数据返回；深嵌套 JSON
  用深度/节点预算返回错误；legacy v9 `agent_pack` 非字符串先验证；closed 的 Gate 行用
  同一派生器比较。
- **state/evidence**: takeover 回滚把 journal 纳入快照；watermark 不匹配 session 时
  fail closed（不可当作无 watermark）；rerun 的 invalidation 进同一事务（或先验证可写）；
  H2 后 route/comparison set 重新推导（latest disposition 必须属于当前 route）。
- **projection**: `buildProcessDetail` 用 run-relative label + `fsFailureClauseOf`；
  research approved 直接调 `researchApprovalOf`；publish.verified 用
  `findPresentReceipt`/path+session 校验；`phaseGates` 传 `state.run_schema_version`。
- **roundtrip**: `escapeMdCell` 转义 backtick 与反斜杠；`startsAsBlockStructure` 前先
  trim 再判 heading；brief placeholder 谓词与 `checkBrief.isPlaceholderLine` 对齐；
  closed 的 Gate 行与 derived compass 比较。
- **CLI/tooling**: setup 回滚删新建 workspace；archive-change 先 resolveChange 再早退；
  pre-push 用 rename 的旧+新路径；`isHelpRequest` 在未知命令拒绝后；feedback/block 接
  `assertAgentPack`。
- **shell guard**: `shellStatements` 解码 ANSI-C quoting（`$'...'`）后再做 write-target /
  protected-path / role guard 判定；真实 bash 语义为 oracle。

## UI/UX Contract

本 change 只改 `src/cockpit/*.ts` 的投影数据（不碰 `src/client/**`、CSS、DOM 几何）：
`detail=process` 的 errors 变为 run-relative；v8 的 process.gates 与 `phaseGates` 对齐；
research/publish 投影与权威谓词一致。无新 UI 状态；无 390/1280 几何变化。
（无 client TSX 变更 → 390x820/1280x800 溢出、键盘焦点、双击 race 项 n/a。）

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| none: no new vendor seam; cockpit projection is pack-internal | n/a | n/a |

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| gate artifact read | missing → 命名 artifact 的 contained 失败 | 目录/symlink/chmod 000/坏 JSON → 数据错误（无 errno、无路径、无 throw） | v8/legacy 同一分类 | 新 case 同样 | 读与 session 无关 | 同结果、不改盘 |
| zstd / tail window | 合法帧正常读 | 损坏帧 → contained 失败 | 旧日志同受聚合预算 | — | — | 幂等 |
| PDF / OOXML parser | 预算内解析 | 超限/畸形 → 失败或截断 | — | — | — | 幂等 |
| tar collision | 不同名通过 | NFC/NFD/ß/ς 折叠同名 → 拒绝 | — | — | — | 幂等 |
| takeover watermark | 无 marker → 正常 | marker malformed → fail closed | 旧 session 不沿用旧 present | 新 session 不沿用 | 同 session 沿用 watermark；新 session fail closed | 同判 |
| rerun invalidation | 成功原子提交 | marker 不可写 → 回滚 | — | — | — | 可重试 |
| H2 / review_route | 无 H2 正常 | H2 后切 route → 拒 | reviewed H2 不验证 candidates | validated H2 → 接受 | — | 幂等 |
| research approved | 无审批 false | malformed false | 撤销/blocked/superseded false | approve true | — | — |
| publish verified | 无 receipt false | 任意 receipt 仍 false | 旧 session/seq false | FINAL receipt true | 当前 session match true | — |
| shell guard | 合法 bash 通过 | `$'...'` 解码与 `\`+换行 line continuation 后按真实路径判 | — | — | — | 幂等 |
| question init | 普通问题通过 | 前导空白 heading 拒 | — | — | — | 幂等 |
| brief placeholder | 普通 label 通过 | `pending:` label → 拒/转义 | — | — | — | 幂等 |
| closed Gate line | 派生值通过 | 篡改拒 | — | — | — | 幂等 |
| setup rollback | 成功 setup 保留 ws | 晚失败删新建 ws | — | — | — | 可重试 |
| archive-change | 存在 change 正常 | 不存在拒 | 已归档卡不短路 change 校验 | — | — | 幂等 |
| pre-push rename | add/modify 分类 | rename 旧+新路径 | — | — | — | — |
| feedback/block pack | 匹配写 | mismatch exit 2 不写 | — | — | — | — |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| gate artifact read | 逃逸 symlink → G18 / contained 数据 | chmod 000 → unreadable（不是 missing） |
| session-log / parser | 不读 symlink 以外路径 | 不可读 → contained 错误 |

## Alternatives

- Promote to openspec/rejected/: no (local repair of existing requirements; no rejected route revived)
- 拆成 8 个 change：更符合 bug-fix 的窄 cluster 偏好，但用户明确要求少 change；不采用。
- 新增 spec delta：不采用；33 张卡都在既有 requirement 覆盖内，用 x-conforms-to。

## Risks / Trade-offs

- 一个 change 携带 33 张卡，review 面积大；用 8 个 WP 的独立测试文件 + 逐卡 prove-red 降低风险。
- 聚合预算可能改变超大合法日志的行为：保留合法路径 boundary 测试。
- ANSI-C 解码新增解析面：用真实 `/bin/bash -c` 差分语料。
- 全部修复只改合同要求的行为，不改变 acceptance 边界。

## Migration Plan

none

## Open Questions

none
