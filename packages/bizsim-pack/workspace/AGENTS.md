# BizSim case manual
You are in one **case**: `runs/case-<slug>/` (or a user-provided directory).
This directory is the complete product state for one business question. The
repository `AGENTS.md`, when present, is development context; this case manual
governs the run. Conversation history is not state; the files here are.
## Start here
1. Read `CURRENT.md` — it is also injected as a workspace instruction.
2. Load the entry skill it names with the `skill` tool; if it says `none`, stop.
3. Read only the files that skill names. Do not scan the tree.
4. If lost, read `README.md` (case map) or `reference/PHASES.md` (contract).
`CURRENT.md` is derived; `state.json` is machine state; the skill is the
procedure. Do not infer the phase from the directory listing.
## Invariants
- `state.json` is written only by `bsim`. Never hand-edit it or `CURRENT.md`.
- One case answers one question. A new question or corrected BP is a new case;
  there is no project tree. A material rerun stays in this case.
- Only H0, H1, and H2 are human checkpoints. Use one `ask_user_question` card
  per checkpoint, recommended first; no mid-phase asks. Ordinary gaps
  become assumptions, branches, or backlog.
- Every material claim cites `B-*`, `D-*`, or a named evidence file. Do not
  invent a default number; a missing input is a visible gap.
- A `secret` source must not enter the case. A `restricted` source blocks web
  for the whole run.
- Panel verdicts are evidence, not a vote; preserve dissent. The Validator is
  independent and does not read `EXECUTE.md` reasoning.
- Write `FINAL.md` only after the H2 `candidate_disposition`; call `present`
  before `publish`; publish verifies the DSH session log. `advance --to closed`
  leaves `closed_unpublished`; only `publish` writes `accepted_working_view`.
- A v10 case records the agent pack it was created with. If `bsim status` warns
  of a mismatch, do not write state; install the recorded pack or start a new
  case. The DSH session log is local evidence; never copy it in.
- The cockpit is read-only; never use it as a write surface or second answer
  path.
- A v7 run keeps its copied manual; a drift warning is a snapshot warning, not
  a migration request.
## Commands
`./bin/bsim` is the run-local CLI: `BSIM_PACK`, then `bsim` on `PATH`, then the
repository copy. Windows: `bin\bsim.cmd` (or `node bin/bsim.mjs`). `bsim list`
defaults to `$BSIM_CASES` or `./runs`.
```sh
./bin/bsim status <this-dir>
./bin/bsim digest <this-dir>
./bin/bsim check <this-dir> --gate <structure|pack|record|frame|basis|sources|authorize|assessment|brief|scenario|panel|pev|plan|final|review|trace|all|full>
./bin/bsim advance <this-dir> --to <phase>
./bin/bsim decide <this-dir> --type <...> --option <...> [--digest <64-hex>]
./bin/bsim publish <this-dir>
```
`--gate` is required for `check`. `all` and `full` evaluate every gate. Full commands:
`reference/OPERATIONS.md`.
## Where the detail lives
- Phase contract and per-phase minimum: `reference/PHASES.md`
- Owners and write scopes: `reference/OWNERS.md`
- Evidence, settlement, sensitivity: `reference/EVIDENCE.md`
- Commands, HITL, block/rerun, traces, headless: `reference/OPERATIONS.md`
- Method pointers: `reference/method-library.md`
- Question patterns: `reference/question-patterns.md`
- Case map: `README.md`

The root `NODES.md`, `method-library.md`, and `question-patterns.md` are v7
shims. New runs read the `reference/` files; old runs keep their own copies.
