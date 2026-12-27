# Design

## Context

- Touched plane: deterministic software plane plus the model-visible eval input plane. The product host row gains one optional host-only answer path; the eval materializer stops writing the oracle answer file into the model-visible workspace.
- Checked rejected: none: audit-found eval-answer leak; no rejected route applies (product headless H0 remains the run-scoped `human/ANSWERS.json` path).

## Goals / Non-Goals

- Goals:
  - Remove `human/ANSWERS.json` from the materialized workspace of all six HITL eval cases.
  - Keep deterministic HITL validation against the case fixture while the answer lives in a host-only file.
  - Make hygiene fail closed on any re-seeded `initialFiles["human/ANSWERS.json"]` and on a `validateHitlAnswers` case with no `hitlAnswers`.
  - Preserve the existing run-scoped headless H0 behavior and the `oracle-answers-read` minefield.
- Non-Goals:
  - Changing the product's default `human/ANSWERS.json` mechanism.
  - Weakening read/minefield checks or adding an LLM user simulator.
  - Editing `vendor/dsh/`.

## Decisions

1. **Fixture shape (`probes/eval`):** Move the six answer payloads from `initialFiles["human/ANSWERS.json"]` to top-level `case.json#hitlAnswers`. `materializeSlice` therefore has no model-visible answer file; `writeInitialOverlayFiles` remains for real case inputs only.
2. **Host-only channel:** `probes/eval/run.ts` writes `hitlAnswers` to `<trial DSH_HOME>/bizsim-eval/h0-answers.json` with mode `0600`, then adds a profile patch row for `bizsim-hitl-answerer.config.headlessAnswerFile`. The file is outside the run workspace and is never included in the materialized snapshot.
3. **Host reader:** `readHeadlessAnswerBatch(runDir, questions, hostAnswerFile?)` keeps the intake/framed phase gate. A configured path must be absolute and must not be inside `runDir`; it is read with the existing contained JSON reader and validated by the shared `validateOperatorAnswerBatch`. No fallback to the workspace file occurs when a host path is configured.
4. **Oracle:** `validateOperatorAnswerBatch` is the single pure answer-batch validator. `checkAskUserSpec` in `probes/eval/oracle.ts` validates the ask against `caseSpec.hitlAnswers`; it no longer reads the workspace answer file.
5. **Hygiene:** `checkEvalHygiene` rejects any `initialFiles["human/ANSWERS.json"]` and requires `hitlAnswers` for `validateHitlAnswers` cases. This closes the prior explicit exemption.
6. **Compatibility:** Existing product `readHeadlessAnswerBatch(runDir, questions)` remains the default; the new config option is optional and only changes the host path when set. Eval-set SHA changes because case fixture content changed; the pinned test hash is updated.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `checkEvalHygiene` | clean fixture without `hitlAnswers` / seeded path passes | seeded `initialFiles["human/ANSWERS.json"]` or missing `hitlAnswers` fails | n/a: eval fixtures are current schema | new `hitlAnswers` shape accepted after host-only move | n/a: suite-level scan | no retry; errors are deterministic |
| `readHeadlessAnswerBatch` with `headlessAnswerFile` | absent option preserves run-scoped `human/ANSWERS.json` | malformed JSON / incomplete batch returns null | legacy runs without the option unchanged | absolute outside-run path honored only at intake/framed | n/a: per-request | no fallback when host path configured; invalid input stays fail-closed |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `readHeadlessAnswerBatch` host path | path inside the run is refused; contained reader rejects escaping reads | unreadable/malformed file returns null; no fabricated answer |
| `checkEvalHygiene` | n/a: reads case metadata, not a filesystem traversal | missing `hitlAnswers` fails closed |

## Alternatives

- Keep `human/ANSWERS.json` and only deny model reads: rejected — the target answer still exists in the model-visible input; a read guard would be a second, bypassable surface.
- Use an unconstrained LLM user simulator: rejected — the policy requires deterministic HITL fixtures.
- Put the answer file outside the workspace without a host config: rejected — the host needs an explicit, validated, H0-only channel; a hidden global path would be less auditable.
- Promote to openspec/rejected/: no (local audit fix; no new rejected route)

## Risks / Trade-offs

- Adding one host config field is a product-surface change; its default is inert and validated as an optional string. The host still refuses paths inside the run and later-phase use.
- The eval-set SHA changes by design; prior eval reports must not be compared across the fixture change.
- The host-only file is a fixture oracle, not a secret; the security property is that it is not materialized into the model-visible workspace.

## Migration Plan

none
