# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-892 | settings 保存在途时发起读（含 250ms retry） | 旧读落地把已保存的 host truth 回退为旧值 | `tests/contracts/cockpit-settings-client.spec.ts` :: a read started during an in-flight save does not revert the saved settings |
| BUG-893 | 点 "Continue in new session" | 真 DSH ctx 无 `inputActions` 服务，草稿永远插不进 composer | `tests/contracts/dsh-whole-client-decision.vitest.ts` :: resume pending HITL inserts the localized draft into the real composer |
| BUG-894 | 写 `panel/verdicts/*.json` | fingerprint 不含 `process.steps`，useProcess/useStudio 不重取 detail | `tests/contracts/situation-engine.spec.ts` :: a panel verdict write changes the fingerprint and refetches process detail |
| BUG-895 | `block_disposition supersede` | superseded 终局 run 被推导为 need=running / active stage | `tests/contracts/stage-spine.spec.ts` :: a superseded run is not derived as running and has no active stage |
| BUG-896 | `compatible_drift` + 投影刷新 500（syncStale） | accept-pack 仍可点并真的 POST 写 state | `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: under syncStale the accept-pack control is disabled and does not POST |
| BUG-897 | 会话 auto-link 一次后再 session/enter 绑另一 case | linked Set 不清，新 case 的 state.session_id 保持 null | `tests/lib/host/host-session-link.spec.ts` :: a session auto-linked once relinks after a valid bind to another case |
| BUG-898 | stale owner（无 log）→ 活会话 bind | enterSession 成功，但 session-link listener 仍拒，state.session_id 保持死 owner | `tests/lib/host/host-session-link.spec.ts` :: a verified session relinks a stale owner through session/enter |
| BUG-899 | 3 次同码拒绝触发 breaker | 只读 `bizsim_check` / `bizsim_calc write:false` 也被拒 | `tests/lib/host/host-reanchor-and-breaker.spec.ts` :: read-only bizsim_check and bizsim_calc preview stay exempt while the breaker is tripped |
| BUG-900 | `defaultWorkspace.env` 值为数字 | Config validate 接受；bootstrap `.trim()` TypeError 后静默跳过 | `tests/lib/host/host-apply.spec.ts` :: Loader config rejects a non-string defaultWorkspace.env value |
| BUG-901 | 4 空格缩进的 `.credentials.yaml` refs | refs scanner 返回 []，fresh home 不继承（provider 可读） | `tests/lib/host/host-credentials.spec.ts` :: a valid four-space refs document yields the candidate names |
| BUG-902 | `BSIM_CASES` 下 `bsim init/setup/ingest/adopt` | 不拒绝、照写；`list` 同 env 拒绝 | `tests/cli/init-workspace.e2e.ts` :: BSIM_CASES is refused before bsim init writes |
| BUG-903 | setup record 带 legacy `casesRoot` | doctor 放行（exit 0 ok），list 拒绝同 record | `tests/cli/setup-data.e2e.ts` :: doctor fails a setup record that still carries casesRoot |
| BUG-904 | 两个 profile，doctor --data 的 setup-record hint | hint 缺 `--profile`；照做会删掉所有 profile 的 record | `tests/cli/setup-data.e2e.ts` :: the doctor --data setup-record delete hint is profile-scoped |
| BUG-905 | live `.bsim.lock` 时 `adopt --move` | exit 0，源目录 + 锁被删（archive 会拒） | `tests/cli/concurrency.e2e.ts` :: adopt --move waits for or refuses a live writer lock |
| BUG-906 | uninstall --legacy-rows，setup record 删除失败 | patch 已改、record 还在（部分 uninstall） | `tests/cli/uninstall.e2e.ts` :: a failed setup-record removal leaves the profile patch byte-identical |
| BUG-907 | 同 schema agent_pack 漂移 | `trace --write` / failing `check` 仍写盘（feedback 拒） | `tests/cli/agent-pack-writers.e2e.ts` :: trace --write and a failing check refuse an agent-pack mismatch without writing |
| BUG-908 | rerun 时 session log 不可读（DSH_HOME 空） | marker max_seq:null；恢复后旧 present 发布新 FINAL | `tests/lib/run/state-sequence-invariants.spec.ts` :: a null rerun watermark still refuses evidence that predates invalidated_at |
| BUG-909 | human `review_route stop` 后 agent `bsim rerun` | stop 行被 rotate，run 回到 basis/iter 1 | `tests/lib/run/review-route.spec.ts` :: rerun does not erase a human review_route stop |
| BUG-917 | research record URL 带 `<!--` / CR / LF | writer exit 0 写出 checkSources 自己拒的 Sources 行（G21 / locator 不一致） | `tests/lib/run/round2-writer-roundtrip.spec.ts` :: research record round-trips a comment delimiter or CRLF URL through checkSources |
| BUG-918 | FINAL `## Key judgments` 引未知 B/DEC/SRC 或缺失文件 | checkFinal 只在 Evidence map 解析引用；.pdf 文件存在性漏 | `tests/lib/gates/did-settlement.e2e.ts` :: every B-*/DEC-*/SRC-* and named evidence file in FINAL sections resolves |
| BUG-919 | Evidence map claim 为 待定 / ... / <claim> | final 与 brief 都 ok；多行占位 Open gaps 也过 final | `tests/lib/gates/bilingual-gates.spec.ts` :: a placeholder in the Evidence map claim cell fails final and brief |
| BUG-920 | 单位 `EUR/USD`、`EUR m`、`EUR millions`、`EUR/1000` | formulaUnitError null，scenario gate 接受 | `tests/lib/method/round1-numeric-truth.spec.ts` :: a unit naming two currencies or an unparsed scale token is rejected by the scenario gate |
| BUG-921 | validated 单 candidate 后删 `candidates/C1/pev/c` | checkPev ok（structure 仍红） | `tests/lib/run/run.spec.ts` :: a validated candidate route still needs its candidate PEV-C lane |
| BUG-922 | 新 H2 后未重渲染 brief | brief gate 拒，但 renderDecisionPack degraded:false | `tests/lib/run/run.spec.ts` :: renderDecisionPack degrades when the brief gate rejects a stale digest |
| BUG-923 | `openspec:archive change-b --issue <archived BUG-001>`（无 `--close`） | exit 0 改写归档卡 `fix:` change-a → change-b | `tests/checks/openspec/archive-change.test.ts` :: a link-only --issue refuses an archived card |
| BUG-924 | `run-silent.sh --timeout 1 sh -c 'sleep 20 & … wait'` | exit 124 但 grandchild 仍活着 | `tests/checks/dev/run-silent.test.ts` :: run-silent --timeout stops the whole process group |
| BUG-925 | `git mv` 被变异文件后 `mutants --changed-since` | git diff 只报目的路径 → 0 mutant selected，exit 0 | `tests/checks/quality/mutants.test.ts` :: mutants --changed-since selects a renamed mutated file from its old path |
| BUG-926 | `coverage:gate --update` + 1 文件 lcov | ledger 121→1，exit 0；baseline-guard 不报删条目 | `tests/checks/quality/coverage-gate.test.ts` :: coverage --update refuses a partial lcov and leaves the ledger intact |
| BUG-927 | `checks/test/run.ts --lane spec --lane checks` | 过滤失效，4 lane 全跑（e2e/entry 也跑） | `tests/checks/test/suite-discovery.test.ts` :: multiple --lane flags run only the selected lanes |

## Context

- deterministic software plane；无 model-visible prompt 变更。
- Owner: client contract/store/settings/situation/stage-spine/viewer-lock、host session-link/retry-breaker/credentials/workspace、scripts/bsim 生命周期命令、lib/publish/present-receipt/decisions/research/gates/pack、shared/what-if、tools/openspec、tools/backlog、tools/dev、checks/mutants、checks/verify、checks/quality、checks/test。
- Checked rejected: `openspec/rejected/run.md` R-019/R-020/R-021/R-022/R-023/R-024/R-026/R-029/R-031, `platform.md` R-001/R-009/R-013, `cockpit.md` — 无一条被复活（修复只让派生/判定与既有合同一致）。
- 与 Round 2 同一 shape：一个 change 携带多个 owner 子族，逐卡独立回归 + 逐卡 prove-red。

## Goals / Non-Goals

- Goal: 24 条永久回归在修复后通过；派生视图/判定 = 权威状态；陈旧证据失效；失败无残留。
- Goal: 修复在既有 owner 内，不新增 spec 条款。
- Non-Goal: 不改 vendor/dsh；不修其他 cluster；不做 drive-by 重构。

## Decisions

- **client**：`loadSettings` 读 epoch 守卫（保存开始即让旧读失效）；`resumePendingCaseInChat` 用真实 DSH composer 机制（slot prop / requestDraftInitialization）而非假 `ctx.get('inputActions')`；fingerprint 加 `process.steps`；stage-spine/situation 读 `run.status`（superseded 不 active）；syncStale 时 accept-pack 禁用。
- **host**：`installSessionLink` 在 bind/takeover 后清 `linked`；listener 复用 stale-owner 例外；breaker 豁免 read-only typed tools；Config 校验 `defaultWorkspace.env` 值类型；credentials 扫描按 YAML 结构而非固定两空格。
- **CLI**：`BSIM_CASES` 在 init/setup/ingest/adopt 都拒绝；doctor 检查 `casesRoot`；doctor --data hint 加 `--profile`；adopt --move `lockSource: true`；uninstall 先校验/回滚；trace/check 接 `assertAgentPack`。
- **state**：`publishRun` 在 `max_seq:null` 时用 `invalidated_at` fail closed；`rerun` 读 latest `review_route`，`stop` 不被 agent rerun 抹掉。
- **gates**：research escape/refuse comment 与 CRLF；checkFinal 全节解析引用；Evidence map placeholder 用共享谓词；单位闭词表（未知 scale 拒、多币拒）；PEV candidate lane 在 validated/closed 也检查；pack 与 brief gate 同谓词。
- **dev tooling（923–927）**：archive link-only 先拒 archived card；run-silent timeout 用独立 process group 杀整个组；mutants changed-since 禁 rename 检测；coverage --update 对部分 lcov fail closed + baseline-guard 报删条目；runner 多 lane 只跑所选 lane。
- 全 29 卡：先写红测试，再改代码；不弱化现有测试。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| settings read epoch | 正常读覆盖 | 读/存交错 → 旧读不覆盖 | n/a | n/a | n/a | 幂等 |
| session-link | 首次 auto-link 成功 | 无 log 的 stale owner → 活会话可重链 | 旧 session 不沿用到新 case | 新 session 正常 link | 同 session 沿用；新 session fail closed | 幂等 |
| rerun watermark | 可读 log 记 max_seq | 不可读 log → max_seq null → 按 invalidated_at fail closed | 旧 session 不沿用水位 | 新 session 正常 | 同 session 新证据才可发布 | 幂等 |
| review_route stop | 无 stop 正常 | stop 后 rerun 被拒 | n/a | n/a | n/a | 幂等 |
| agent-pack writer | 匹配写 | mismatch → exit 2 不写 | 旧 pack 不写 | accept-pack 后写 | n/a | 幂等 |
| unit predicate | 正常单位 | 多币/未知 scale → 拒 | n/a | n/a | n/a | 幂等 |
| archive archived-card guard | live card link 正常 | archived card + --issue → 拒，不改历史 | 归档 change 的 issue 也拒 | 新 change 正常 | n/a | 幂等 |
| coverage --update guard | 完整 lcov 正常更新 | 部分/空 lcov → 拒、ledger 不变 | 旧 ledger 同判 | 新 ledger 同判 | n/a | 幂等 |
| runner lane filter | 单 lane 正常 | 多 lane 只选所选 lane | n/a | n/a | n/a | 幂等 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| CLI 写入口 / parser gate | 不跟随 case 外 symlink（既有 containment） | 不可读 → contained 错误，不 throw 原始 errno |

## Alternatives

- 拆成 6 个 change（client / host / CLI / state / gates / tooling）：更符合窄 cluster 偏好，但用户明确要求少 change，且 29 卡共享 case-truth 不变量；不采用。
- 只修 P0/P1、P2 留待以后：用户要求 46 张全修；不采用。
- Promote to openspec/rejected/: no (local repair of existing requirements; no rejected route revived)

## Risks / Trade-offs

- 29 卡一个大 change：review 面积大；用 6 个子族的独立测试文件 + 逐卡 prove-red 降低风险。
- client 侧（893）需要真实 whole-client harness：沿用既有 `dsh-whole-client-decision.vitest.ts`，不引入新 fake ctx。
- 不新增 spec 条款：全部 x-conforms-to 既有 requirement。
- 修改可能引入新的 stale/边界：保留既有 boundary 测试。

## Migration Plan

none

## Open Questions

none
