# Tasks

## 1. Record and pin

- [x] 1.1 Record one real Lead turn over the Web RPC with the bizsim profile and `session-persistence-jsonl: compression: none`; answer `BIZSIM-LEAD-RECORD-OK`, session `session-8768c12e-de03-497b-9d30-e6e7018d0823`.
- [x] 1.2 Project the raw log to the `llm-replay` shape (header + payloads; no seq/time; `surfaceOp: append` on messages); the parser's first two rejections (`system/message`, then `user/message`) drove the projection.
- [x] 1.3 Replay keylessly: insert `llm-replay` with the fixture, move `.credentials.yaml` aside, unset `DEEPSEEK_API_KEY`; the same probe returned `BIZSIM-LEAD-RECORD-OK`.
- [x] 1.4 `snapshots/session/lead-short/README.md`: provenance, replay recipe, human-only refresh.
- [x] 1.5 `tests/evidence/recorded-turn.spec.mjs`: header/projection, persona/tools, exact answer, tamper red (answer, system, envelope, tool, secret).

## 2. Sighting

- [x] 2.1 Real entry: `node --test tests/evidence/recorded-turn.spec.mjs` — 3 pass; `pnpm test` — 1,147 pass.
- [x] 2.2 Falsifier: drop the answer → `answer changed`; drop the system message → `system prompt lost`; add `seq` → `seq/time envelope`; drop `panelist` → `tool face panelist is missing`; append `sk-…` → `credential-shaped`.

## Delivery Record

- 外部行为: a real BizSim Lead turn is recorded in `snapshots/session/lead-short/session.v4.jsonl` and pinned by a keyless test: v4 header/preset lead, projected shape, BizSim + Lead persona, 23 tools, `deepseek-official`, exact answer, no secret. The replay recipe (`llm-replay` insert + `lead-turn-probe`) was run with the credential store moved aside.
- 影响面: `snapshots/session/lead-short/session.v4.jsonl`, `snapshots/session/lead-short/README.md`, `tests/evidence/recorded-turn.spec.mjs`.
- 验收面: L1
- 证据等级: controlled observation
- 实际跑了什么: real turn via `probes/session/lead-turn-probe.mjs` on the bizsim Web profile (answer `BIZSIM-LEAD-RECORD-OK`); keyless replay via the vendored CLI + `llm-replay` (same answer, no credential, no `DEEPSEEK_API_KEY`); `node --test tests/evidence/recorded-turn.spec.mjs` 3 pass; `pnpm test` 1,147 pass; `pnpm verify:fast` 15 gates PASS.
- 证据坐标: `snapshots/session/lead-short/session.v4.jsonl`, `snapshots/session/lead-short/README.md`, `runtime/e2e/recording/` (local), `runtime/reports/test/junit.xml`.
- 先红检查: the five tamper cases; the replay parser's two real rejections during projection; the keyless run would have failed with `MISSING_CREDENTIAL` if replay had not intercepted.
- 未执行的检查: no CI job runs the full Web loop replay (needs a tarball home + server); the fixture test is keyless but transcript-level. The raw recording was not committed (projected fixture + provenance are). The absolute cwd/session id are kept as provenance.

## Deviation Register

- deviation: the card said blocked on a credential; the owner's credential store was available and inherited into the isolated home. Basis: the bizsim profile mounts `credentials-local`; the headless profile does not. Landing: the recorded turn + replay evidence; the blocker note is historical.
- deviation: the first fixture projection was the bare `{type,data}` shape; the replay parser required `surfaceOp: append` on message events (and rejected `seq`/`time`). Basis: `llm-replay`'s fixture catalog. Landing: the projection rule is in the README and the test.
