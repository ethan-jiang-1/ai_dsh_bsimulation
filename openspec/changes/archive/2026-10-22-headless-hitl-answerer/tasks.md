# Tasks

## 1. Red tests

- [x] 1.1 Valid `human/ANSWERS.json` returns a complete answer batch
- [x] 1.2 Missing file / `operatorSupplied: false` / missing id / unknown option
  returns `null` (fail closed)

## 2. Minimal answerer

- [x] 2.1 Add `src/hitl/answers.mjs` and the pack plugin listener
- [x] 2.2 Add the `bizsim-hitl-answerer` row to `cordis.patch.yml`
- [x] 2.3 Add `human/ANSWERS.example.json` and a run-manual note

## 3. Verify and close

- [x] 3.1 `pnpm verify`, `pnpm test`, `openspec validate --strict`
- [x] 3.2 `dsh --profile bizsim --dump-config` shows the row
- [x] 3.3 Archive this change and update the issue

## Delivery Record

- 外部行为: a headless root agent can answer `ask_user_question` from a complete
  run-scoped operator answer file; absence falls through.
- 影响面: run-protocol, pack host row, run templates/manual.
- 实际跑了什么: `pnpm verify`, `pnpm test`, `openspec validate
  headless-hitl-answerer --strict`, `openspec archive --yes`, dev-profile
  `--dump-config`.
- 未执行的检查: full UI/session integration; no real H1/H2.

## Deviation Register

- none: no state file is written by the answerer; the file is read-only input.
