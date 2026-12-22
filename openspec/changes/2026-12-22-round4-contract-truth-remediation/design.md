# Design

## Context

16 independent contract mismatches share a fail-closed truth rule across gates, read-only projections, ingestion, CLI options and client derivation. No new API or schema is introduced.

- Checked rejected: `openspec/rejected/run.md`, `openspec/rejected/cockpit.md`, `openspec/rejected/artifacts.md` (R-024 shared parsers, R-060 bounded shell), `openspec/rejected/cockpit.md` (R-037 read-only host projection), `openspec/rejected/artifacts.md`; no rejected route revived.

## Goals / Non-Goals

- Goal: reject invalid/stale/truncated facts and preserve all valid boundary controls.
- Non-goal: new product contracts, vendor edits, broad refactors, styling changes.

## Decisions

- Reuse shared placeholder/table/gate helpers; fix owners at the lowest authoritative seam.
- Keep errors portable and coded; preserve read vs content error separation.
- Bound PEV for-loop detection to explicit literal iterations and variable redirection; do not build an open-ended shell emulator.
- Parse numeric recommendation once on each human surface, preserving zero.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-942 | settings GET leaks an absolute workspace path | false acceptance/loss of authoritative value | `tests/lib/cockpit/routes-adversarial.spec.ts` :: `GET /bizsim/run-settings refuses a missing workspace portably` |
| BUG-945 | panel rejects ordinary unanimous wording | false acceptance/loss of authoritative value | `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate accepts ordinary unanimous approval and rejection wording` |
| BUG-949 | cashflow header accepts annual-qualified currency | false acceptance/loss of authoritative value | `tests/lib/method/multi-period-cashflow.spec.ts` :: `multi-period-cashflow rejects a period-qualified model currency` |
| BUG-950 | PEV log tamper check misses a bounded for-loop write | false acceptance/loss of authoritative value | `tests/lib/gates/artifact-gates.spec.ts` :: `PEV anti-tamper rejects a bounded for-loop write to VALIDATE` |
| BUG-953 | sources reads D evidence by fixed column | false acceptance/loss of authoritative value | `tests/lib/gates/round4-field-semantics.spec.ts` :: `sources gate reads D-* evidence_refs by header after column reorder` |
| BUG-954 | CSV/XLSX silently drop columns past 64 | false acceptance/loss of authoritative value | `tests/lib/run/ingest.spec.ts` :: `CSV and XLSX folder ingestion preserves columns past 64` |
| BUG-955 | numeric recommended renders raw/loses cockpit tag | false acceptance/loss of authoritative value | `tests/lib/gates/round4-field-semantics.spec.ts` :: `numeric recommended option resolves to its label in brief and cockpit` |
| BUG-957 | coverage route accepts prefix and empty revisit | false acceptance/loss of authoritative value | `tests/lib/gates/sources.spec.ts` :: `coverage route values require an exact closed value and dated revisit` |
| BUG-959 | stale brief projection omits gate errors | false acceptance/loss of authoritative value | `tests/lib/gates/round4-field-semantics.spec.ts` :: `projection reports brief gate errors when the rendered brief is stale` |
| BUG-960 | FINAL ignores D-IDs outside judgment column | false acceptance/loss of authoritative value | `tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL checks D-IDs in every Evidence map column` |
| BUG-961 | FINAL accepts a directory as named evidence | false acceptance/loss of authoritative value | `tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL rejects a directory named as evidence` |
| BUG-963 | short text-layer PDF classified as scanned | false acceptance/loss of authoritative value | `tests/lib/run/ingest.spec.ts` :: `short text-layer PDF is not misclassified as an image-only scan` |
| BUG-964 | trace omits catalogued child with unreadable log | false acceptance/loss of authoritative value | `tests/lib/evidence/round4-unreadable-child.spec.ts` :: `PEV anti-tamper rejects a bounded for-loop write to VALIDATE` |
| BUG-965 | pack reports clean when brief gate rejects FINAL placeholder | false acceptance/loss of authoritative value | `tests/lib/gates/round4-field-semantics.spec.ts` :: `decision pack degrades when brief gate rejects a FINAL placeholder` |
| BUG-966 | pack --json ignores out and in-case refusal | false acceptance/loss of authoritative value | `tests/cli/commands.spec.ts` :: `pack --json with --out honors the output and refuses an in-case target` |
| BUG-967 | answered blocked review route shown on Review | false acceptance/loss of authoritative value | `tests/contracts/stage-spine.spec.ts` :: `an answered review route is blocked on Decide rather than Review` |

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| gates and consumers | valid values pass | invalid/placeholder/stale rejected | no schema change | same | read-only/session-independent | deterministic, no partial writes |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| existing read containment unchanged | preserved | reported, not hidden |

## Alternatives

- Loosen contracts to accept invalid values: rejected.
- Vendor-level workaround: prohibited.
- Promote to openspec/rejected/: no (existing contracts already cover all fixes)

## Risks / Trade-offs

Broader gate errors may expose previously hidden stale state; valid inputs and existing suite controls must remain green. PEV detection remains bounded and does not claim host guard bypass. No migration.

## Migration Plan

none

## Open Questions

none
