# OPERATIONS-COMMANDS — CLI commands, export/archive, feedback, traces, logs

> Index: `reference/OPERATIONS.md`.

## Commands

`./bin/bsim` is the run-local CLI; it resolves `BSIM_PACK`, then the pack
installed in a profile under `DSH_HOME`, then `bsim` on `PATH`. `bsim` in prose
means it. `bsim list --workspace <project>`
reads the project's `runs/`; the legacy `BSIM_CASES` path was removed in 0.3.0.

```sh
./bin/bsim status <this-dir>
./bin/bsim digest <this-dir>
./bin/bsim calc <this-dir>
./bin/bsim research plan|approve|record|accept <this-dir> ...
./bin/bsim list --workspace <project> [--json]
./bin/bsim index --workspace <project>
./bin/bsim check <this-dir> --gate <structure|pack|record|frame|basis|sources|authorize|assessment|brief|scenario|panel|pev|plan|final|review|trace|all|full>
./bin/bsim brief <this-dir> [--write] [--json]
./bin/bsim pack <this-dir> [--out <file>] [--json]   # one-page decision pack
./bin/bsim advance <this-dir> --to <phase>
./bin/bsim block <this-dir> --reason <text>
./bin/bsim rerun <this-dir> --reason <text>
./bin/bsim decide <this-dir> --type <...> --option <...> [--candidate <id>] [--digest <64-hex>] [--owner human|operator] [--note <text>]
./bin/bsim session <this-dir> --id <sessionId>
./bin/bsim feedback <this-dir> --text <text> [--source human|system] [--disposition <state>] [--route <route>] [--evidence <ref>]
./bin/bsim journal <this-dir> --text <text> [--actor <actor>]
./bin/bsim trace <this-dir> [--write] [--json] [--events] [--orphans] [--tail <n>]
./bin/bsim publish <this-dir>
./bin/bsim export <this-dir> [--out <file>] [--no-history] [--force] [--json]
./bin/bsim import <archive.tar> <new-dir>
./bin/bsim archive <this-dir> --yes
./bin/bsim restore <archived-dir> [--to <dir>]
./bin/bsim purge <archived-dir> --id <run_id> --yes
```

`--gate` is required; `all` and `full` evaluate every gate, not the phase set.

## Export and archive

- `bsim export` is a portable copy: USTAR tar + `manifest.json` (pack identity,
  case identity, file hashes). It never includes a DSH session log, `.git/`,
  `node_modules/`, `manifest.json`, `*.tmp`, `*.tar`, or `*.tgz`. `--no-history`
  leaves `history/` out; `--force` replaces an existing output.
- `bsim import` verifies the manifest and every hash, refuses absolute/`..`
  paths, and creates a new directory with the same `run_id`; the directory name
  may differ, so `bsim status` warns as for any renamed case.
- `bsim archive` moves the case to `<root>/.archive/`; `restore` returns it;
  `purge --id <run_id> --yes` removes only an archived case and appends an audit
  row. There is no automatic retention/prune; `history/` and `logs/` are
  user-controlled.

## Feedback, traces, logs

- The **DSH session log** is the raw execution trace. Do not copy it into the
  case, and do not invent a parallel event stream.
- `state.json#session_id` links this case to its DSH session. Set it once with
  `./bin/bsim session <this-dir> --id <sessionId>`.
- `human/FEEDBACK.md` is the curated feedback ledger. Append with
  `./bin/bsim feedback <this-dir> --text "..." --source human|system`.
- `logs/checks.md` is the product gate audit. `bsim init`, `advance`, and
  `publish` write it; a failing `bsim check` appends one FAIL row, a pass adds
  nothing.
- `journal.md` is the human-readable diary; keep it short.
- `TRACE.md` is derived: `./bin/bsim trace <this-dir> --write`.
- A feedback item that changes behavior is recorded in `human/FEEDBACK.md` (and
  the journal) so the next iteration or the operator can act on it; this run has
  no repository card or test suite.
