# Design

## Context

`checks/gates/document-only.mjs` previously used regex patterns over `src/lib` and `src/cockpit`, exempted 8 storage files wholesale via `STORAGE_CHANNEL_FILES`, and checked `raw case read` only on a 5-file manual allowlist. Auditing HEAD `2199c714` showed active raw `fs` reads/writes in `src/lib/research.mjs`, `scripts/bsim/commands/{calc,rerun,runs,check}.mjs`, and `src/cockpit/{new-case,routes}.mjs`, plus `appendContained` in `src/lib/write.mjs` lacking `O_NOFOLLOW` at open time.

## Goals / Non-Goals

- **Goals**:
  - Upgrade `checks/gates/document-only.mjs` to a zero-new-dependency TypeScript-AST domain linter using the already-installed `typescript` package.
  - Partition `packages/bizsim-pack/{src,scripts}` into three I/O domains (Case & Run-Set Domain default-deny vs DSH Home/Deployment Domain vs Pack Metadata Domain) plus a minimal set of pure Case I/O Kernel files (`paths`, `read`, `write`, `state`, `case-tar`, `workspace`).
  - Replace `STORAGE_CHANNEL_FILES` and the 5-file `raw case read` list with line-level reasoned exemptions (`// bizsim-lint-allow <rule>: <reason>`) that fail when unreasoned or stale.
  - Enforce six rules: `no-raw-case-fs`, `no-md-structure-rederive`, `no-exists-before-write-toctou`, `no-duplicate-exported-predicate`, `no-ambient-default-in-destructive-cli`, `no-hardcoded-dev-port-in-tests`.
  - Close immediate case-domain `fs` bypasses (`research`, `calc`, `rerun`, `runs`, `new-case`, `check`, `routes`) and harden `write.mjs#appendContained` with `O_NOFOLLOW` + `fstatSync(fd).isFile()`.
- **Non-Goals**:
  - Moving `setup`/`doctor`/`clean`/`uninstall`/`env`/`session-log` (DSH Home domain) into `caseFiles`.
  - Refactoring `archive`/`restore`/`adopt`/`migrate-case`/`import`/`pack`/`export` into shared high-order skeletons (owned by Change 2/3 `case-operation-skeletons`).
  - `ReadResult` / `no-silent-error-collapse` / `strictNullChecks` ratchet (owned by Issue 2).

## Decisions

1. **Extend `document-only.mjs` rather than adding a 22nd gate or ESLint**: `checks/gates/complexity.mjs` already parses product `.mjs` files via `ts.createSourceFile`. Keeping one gate preserves the 21-gate registry and runs in sub-second time with zero added dependencies.
2. **Three-domain split + minimal kernel list**: Only `paths.mjs`, `read.mjs`, `write.mjs`, `state.mjs`, `case-tar.mjs`, and `workspace.mjs` are Case I/O Kernels exempt from `no-raw-case-fs` (they still undergo `no-md-structure-rederive`, `no-exists-before-write-toctou`, and `no-duplicate-exported-predicate`). DSH-home/deployment files (`credentials.mjs`, `session-log.mjs`, `setup-record.mjs`, `cli.mjs`, `env.mjs`, `setup/doctor/clean/uninstall/start.mjs`) and pack metadata (`pack-id.mjs`) are exempt only from `no-raw-case-fs`.
3. **Line-level reasoned exemptions with zombie detection**: A comment `// bizsim-lint-allow <rule-id>: <reason>` on the preceding line (or inline) exempts only that specific rule on that line; missing/empty reasons and comments that match no violation on their target line are gate errors.
4. **Preserve sub-kind labels in formatted messages**: `no-md-structure-rederive` and `no-raw-case-fs` emit `[<rule-id>: <sub-kind>]` so both the canonical rule ID and the descriptive failure label (`table-row scan`, `raw file write`, etc.) remain clear.
5. **Harden `appendContained` via `O_NOFOLLOW` + `fstatSync(fd).isFile()`**: Matches `case-archive.mjs#appendAudit`: after `assertContainedPath(..., { rejectSymlinks: true })`, open with `O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0)`, verify `fstatSync(fd).isFile()`, map `ELOOP`/`EMLINK` to `GrammarError(RULE.SYMLINK, ...)`, and map other write failures to `GrammarError(RULE.ATOMIC, ...)`.
6. **Close live bypasses cleanly**:
   - `research.mjs`: read case JSON and `basis/BASIS.md` via `caseFiles(runDir)`.
   - `calc.mjs`: read `scenarios/model.json` and `basis/basis.json` via `caseFiles(runDir)`.
   - `rerun.mjs`: delegate history rotation + template reset to `write.mjs#rotateRunIterationDirs` (with `assertRealPath`).
   - `runs.mjs`: use `workspace.mjs#listRunSetDirs` + `caseFiles(runDir).exists('state.json')` inside `try` + `writeAtomic(runsRoot, 'INDEX.md', ...)`.
   - `new-case.mjs` + `case-create.mjs`: delegate atomic `wx` claim marker and staging dir management to `case-create.mjs` and read created state via `readState(runDir)`.
   - `commands/check.mjs`: check `state.json` via `caseFiles(runDir).exists('state.json')` inside `try`.
   - `cockpit/routes.mjs`: read `deliverables/FINAL.md` via `caseFiles(run).read('deliverables/FINAL.md')` and check run/workspace paths via helpers.

## Alternatives

- **Full-repo raw `fs` ban without domain split**: rejected — DSH-home/deployment commands (`setup`, `doctor`, `clean`, `uninstall`) operate on `$DSH_HOME` and host profiles, not inside a case root.
- **Keeping `STORAGE_CHANNEL_FILES` whole-file exemptions**: rejected — `BUG-203..225` repeatedly occurred inside whole-file-exempted modules.

## Risks / Trade-offs

- **Risk**: Over-eager `no-hardcoded-dev-port-in-tests` could false-positive on contract/doc tests or fixture JSON `{ port: 3132 }`. **Mitigation**: Restrict AST matching to actual socket/server/CLI port bindings (`listen`, `withPortBusy`, `probe`, `--port`, `localhost:` / `127.0.0.1:`) outside `tests/contracts/` and `tests/checks/release/`, and annotate the three intentional port-probe tests in `setup.e2e.mjs` and `fresh-start.test.mjs` with explicit `// bizsim-lint-allow` reasons.
- **Risk**: Remaining low-level primitives in `case-archive.mjs`, `case-export.mjs`, `case-adopt.mjs`, `init.mjs`, etc. need line-level allow comments until Change 2/3. **Mitigation**: Keep each comment scoped to one primitive line with a concrete reason and audit them in Change 2/3 when extracting `withCaseMove` and `withExternalCaseOutput`.

## Migration Plan

Land Change 1/3 first; Change 2/3 (`case-operation-skeletons`) then replaces the line-level `no-raw-case-fs` exemptions in `case-archive`, `case-export`, `case-adopt`, `adopt`, `migrate`, and `pack` with shared high-order skeletons.
