# OPERATIONS-STATE — state transitions, decisions, pack identity, publish

> Index: `reference/OPERATIONS.md`.

## State and decisions

- Advance only with `./bin/bsim advance <this-dir> --to <phase>`.
- Record a human decision with `./bin/bsim decide ...` (`--owner human`, the
  default); an operator-supplied answer uses `--owner operator`. H2
  (`candidate_disposition`) is recorded at `reviewed` or `validated`; a closed
  run rejects new decisions.
- `frame_run`, `basis_authorize`, and `review_route` have finite options and
  fixed phases. `basis_authorize approve` needs the digest printed by
  `./bin/bsim digest <run>`. An unknown option or a wrong phase writes no row.
- `candidate_selection` is `select|build_alternatives|revise` at `reviewed` and at
  `candidates` (the retry reconfirmation);
  `select` needs a `candidates/<id>/` directory. `candidate_disposition` is
  `adopt|revise|alternative|reject`; a `decision_review` disposition applies to
  `active_candidate`, and a non-candidate run records `none`.
- A blocker: run `./bin/bsim block <this-dir> --reason ...` to request a block;
  it does not change status. A human records `block_disposition block|resume|supersede`.
  While blocked, advance and other decisions fail.
- A rerun: `./bin/bsim rerun <this-dir> --reason ...` at
  `simulated|reviewed|validated`; it archives evidence under `history/iter-<old>/`,
  increments the iteration, and returns to `basis`. A changed question/context
  is a new case, not a rerun.
- The BP digest is frozen at `framed`; the Basis digest is frozen before
  `simulated`.
- A case records its agent pack identity. `bsim status` names a same-schema
  drift; `advance`, `decide`, `publish`, `rerun`, `brief --write`, and `calc`
  refuse to write until `bsim accept-pack <case>` records the current identity (if an older case's `./bin/bsim` exits 127, invoke the installed profile CLI `node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" accept-pack <case>`).
  A different schema fails closed; `bsim migrate-case <old> <new>` copies a supported case forward but does not transform an unsupported schema.
- `advance --to closed` writes `closed_unpublished`; only `publish` writes
  `accepted_working_view`. A closed-unpublished run still needs `present` plus
  `publish`.
- One case answers one question. A new decision question or corrected BP is a
  new `runs/<slug>`; there is no project tree. A material rerun keeps the same
  question. D89/D90 record this; T-006 was re-scoped and is not a re-open condition.
- Write `FINAL.md` after H2 and before `advance --to closed`; call `present`
  before `publish`; publish accepts a case-relative `logs/present.jsonl`
  receipt or the session log and writes `accepted_working_view`. A case moved
  with a receipt can publish; without one, the log is local execution evidence
  and publish cannot be re-proven on another home.
