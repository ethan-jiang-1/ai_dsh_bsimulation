# Case export / archive / retention — design notes

- date: 2026-10-27
- status: design only; no OpenSpec change, no implementation
- linked card: `_backlog/issues/2026-10-27-case-export-and-archive.md`
- basis: D32 (case is the directory), D59/D67/D68/D69 (portability, placement, receipt, compatibility), FAQ 26 “deletion/retention is part of the data design”

## 1. Why

A case is already one self-contained directory, but the only “take it away” is a
manual `cp` and the only delete is `rm`. That is honest but not a product
lifecycle. The FAQ 26 lesson is that export, soft delete, retention, and purge
are data-model decisions, not cleanup afterthoughts.

## 2. Constraints

- Do not copy the DSH session log into the case or the export; it is local
  execution evidence. `logs/present.jsonl` is a case-relative declaration and
  may travel; `session_id` remains a pointer.
- No secrets in the export; provider credentials are DSH’s.
- No absolute creating-machine path in the export; use case-relative paths.
- Export is read-only; archive moves; purge is destructive and explicit.
- Old case stays readable; no in-place rewrite; `run_schema_version` and
  `agent_pack` travel in the manifest.
- `bin/bsim` is a resolver, not a code copy; the export must not promise a
  runnable case without a compatible pack (same as a copied directory).

## 3. Export

### Shape

```text
bsim export <case> [--out <file>] [--no-history] [--with-logs] [--json]
```

- Default output `<case>.tar` (or `<case>-<utc>.tar`); `--out` may be a file.
- A minimal POSIX tar writer (or system `tar` on macOS/Linux) avoids a zip
  dependency; Windows can use `tar.exe` (present on Windows 10+). If neither,
  fail with the supported formats.
- Include:
  - `state.json`, `RUN_RECORD.md`, `RUN.md`, `CURRENT.md`, `README.md`,
    `AGENTS.md`, `input/`, `frame/`, `basis/`, `scenarios/`, `assessment/`,
    `candidates/`, `pev/`, `panel/`, `work/`, `deliverables/`, `decisions/`,
    `human/`, `logs/checks.md`, `logs/present.jsonl`, `journal.md`, `bin/`.
  - `history/` by default; `--no-history` excludes it.
  - `logs/` only the two named files; never the session log.
- Exclude: `.bsim.lock`, `*.tmp`, `*.tar`/`*.tgz`, `node_modules`.
- Manifest (`manifest.json` at archive root):
  ```json
  {
    "schema": 1,
    "kind": "bizsim-case",
    "created_at": "...",
    "tool": "dsh-bizsim-pack@0.1.6",
    "case": { "run_id": "...", "run_schema_version": 10, "run_type": "..." },
    "pack": { "name": "...", "version": "...", "digest": "...", "behaviorDigest": "...", "assetsDigest": "..." },
    "files": [{ "path": "state.json", "bytes": 123, "sha256": "..." }],
    "excluded": ["session-log"]
  }
  ```
- Deterministic ordering and no mtimes in the manifest; tar mtimes may be
  normalized if reproducible output is a goal.
- Import (later): verify every hash, reject `..`/absolute paths, require an
  empty target, and write to a new case; never overwrite an existing one.

### Decisions to make

- tar vs zip; zip is friendlier on Windows but needs a dependency or `zip`
  binary. Recommendation: tar first, since the case is a developer artifact and
  macOS/Linux are the primary release targets; Windows can use `tar.exe`.
- Include `history/` by default? Recommendation: yes (evidence), with
  `--no-history` for a lean handoff.
- Include `logs/present.jsonl`? Recommendation: yes; it is the portable closure
  declaration and small.
- Include `logs/checks.md`? Recommendation: yes; it is the gate audit.

## 4. Archive

### Shape

```text
bsim archive <case> [--yes]
bsim restore <archived> [--to <root>]
bsim purge <archived> --id <run_id> --yes
```

- Archive moves the case to `<root>/.archive/<case>-<utc>/` (same filesystem;
  rename, never copy). `list` skips dot directories; `INDEX.md` stays derived.
- The archive keeps `state.json`/`RUN_RECORD.md`; it is not a delete.
- `restore` moves it back to `<root>/<run_id>` (or `--to`); refuse if the target
  exists.
- `purge` only on an archived case; requires `--id <run_id>` to match and
  `--yes`; never touches DSH session logs. A confirm token or grace period can
  be added later; start with explicit id + `--yes`.
- A short archive audit row in `logs/checks.md` (append-only) and the card’s data
  card.

### Why a dot directory

- `bsim list` already skips dot dirs; no new state.
- The case stays under the same root; relative `bin/bsim` and case-relative
  receipt paths survive.
- A case-local `.archived` marker would pollute the case and make `status`
  ambiguous; a hidden sibling directory keeps the case itself intact.

## 5. Retention

- `history/iter-*`: keep by default; `bsim prune --history <n>` later.
- `logs/checks.md`: append-only gate audit; no rotation in this slice.
- `logs/present.jsonl`: one row per present; no GC.
- Session logs: never deleted by BizSim. A user who needs retention uses DSH’s
  own tools/OS; the data card says so.
- No automatic deletion on uninstall; `bsim clean` remains deployment-only.

## 6. Test plan

- Export: file list, manifest hashes, no absolute path, no `.bsim.lock`/tmp, no
  session log, `--no-history`, deterministic ordering, fail on non-case.
- Import: roundtrip, hash mismatch, path traversal, existing target, pack
  mismatch (readable but pack gate warns).
- Archive: list hides, status by path still works, restore, collision, purge
  confirmation, no session log deletion.
- Retention: `--no-history` excludes history; archive preserves `history/`;
  `prune` later.

## 7. Open questions

1. Do we ship export in 0.1.x as the first post-release change, or wait for a
   second consumer (portable handoff) to justify it? Recommendation: ship
   export first; it is the lowest-risk “take it away” feature.
2. Is a tar-only format acceptable on Windows? If not, add a zip dependency or
   a tiny ZIP writer; do not shell out to arbitrary tools.
3. Should archive be a directory move or a `state.status = archived`? The latter
   would make `state.json` the index; avoid a second status axis. Directory move
   is the recommendation.
4. Do we need a manifest signature? No; hashes and pack identity are audit, not
   attestation. Say so.

## 8. Non-goals

- Copying the session log.
- Deleting attachments/spill (not used by BizSim).
- Cross-machine sync or a server.
- Encrypting the export.
- Changing `state.json` on archive.
