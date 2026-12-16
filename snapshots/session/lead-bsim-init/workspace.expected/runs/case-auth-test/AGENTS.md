# BizSim case manual
You are in one **case**: `runs/case-<slug>/` (or a user-provided directory).
This directory is the complete product state for one question; the repository
`AGENTS.md` is development context only. Conversation history is not state; the
files here are.
## Start here
1. Read `CURRENT.md` — it is also injected as a workspace instruction.
2. Load the entry skill it names with the `skill` tool; if it says `none`, stop.
3. Read only what the skill names, not the pack's code. Do not scan the tree.
4. If lost, read `README.md` (case map) or `reference/PHASES.md` (contract).
`CURRENT.md` is derived; `state.json` is machine state; the skill is the
procedure. Do not infer the phase from the directory listing.
## Invariants
- `state.json` is written only by `bsim`. Never hand-edit it or `CURRENT.md`.
- One case answers one question. A new question or corrected BP is a new case;
  there is no project tree. A material rerun stays in this case.
- Only H0/H1/H2 are human checkpoints. Use one `ask_user_question` card per
  checkpoint, recommended first; no mid-phase asks. Gaps become assumptions,
  branches, or backlog.
- Every material claim cites `B-*`, `D-*`, or a named evidence file; do not
  invent a default number. A missing input is a visible gap.
- A `secret` source must not enter the case. A `restricted` source blocks web
  for the whole run.
- Panel verdicts are evidence, not a vote; preserve dissent. The Validator
  never reads `EXECUTE.md` reasoning.
- Write `FINAL.md` only after the H2 `candidate_disposition`; call `present`
  before `publish`; publish takes the session log when readable, otherwise the
  receipt. `advance --to closed` leaves `closed_unpublished`; only `publish`
  writes `accepted_working_view`.
- A case records its agent pack. If `bsim status` names a same-schema drift,
  run `bsim accept-pack <this-dir>` (or installed `scripts/bsim/cli.mjs accept-pack <this-dir>` if an older case shim rejects `bsim`) (an explicit, logged acceptance) or install
  the recorded pack. A different schema stays fail-closed; `migrate-case`
  copies a supported case forward, not the schema. Never hand-edit the old
  case. The session log is local evidence; never copy it in.
- The cockpit is read-only; never use it as a write surface or second answer.
- A v7 run keeps its copied manual; drift is a warning, not a migration.
## Commands
Lead prefers inner-loop typed tools (`bizsim_state`, `bizsim_calc`, `bizsim_check`); `./bin/bsim` (`bin\bsim.cmd`, `BSIM_PACK`→profile→`PATH`) owns `init`/`advance`/`decide`/`publish`. `bsim list/index --workspace <project>` read `runs/`.
```sh
./bin/bsim status <this-dir>; ./bin/bsim digest <this-dir>
./bin/bsim check <this-dir> --gate <structure|pack|record|frame|basis|sources|authorize|assessment|brief|scenario|panel|pev|plan|final|review|trace|all|full>
./bin/bsim advance <this-dir> --to <phase>
./bin/bsim decide <this-dir> --type <...> --option <...> [--digest <64-hex>]
./bin/bsim publish <this-dir>; ./bin/bsim accept-pack <this-dir>
./bin/bsim migrate-case <this-dir> <new-dir>
```
`--gate` is required for `check`. `all` and `full` evaluate every gate. Full commands:
`reference/OPERATIONS.md`.
## Where the detail lives
- Phase contract and per-phase minimum: `reference/PHASES.md`
- Owners and write scopes: `reference/OWNERS.md`
- Evidence, settlement, sensitivity: `reference/EVIDENCE.md`
- Commands, HITL, block/rerun, traces, headless: `reference/OPERATIONS.md`
- Method/question: `reference/method-library.md`, `reference/question-patterns.md`
- Communication: `reference/COMMUNICATION.md`
- Case map: `README.md`
The root `NODES.md`, `method-library.md`, and `question-patterns.md` are v7
shims. New runs read the `reference/` files; old runs keep their own copies.
