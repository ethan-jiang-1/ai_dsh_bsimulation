# Design

## Context

- Checked rejected: `openspec/rejected/run.md` (`R-003`..`R-046`): none prohibit tightening shell redirect target matching in `pev.mjs` while keeping anti-tamper enforcement on actual writes to `VALIDATE.md`.
- Touched plane: deterministic software plane (`run/gates` PEV gate).

## Goals / Non-Goals

- Goal: Allow read-only shell commands inspecting `VALIDATE.md` with stderr/fd/unrelated redirections (`2>/dev/null`, `2>&1`, `> /tmp/read.txt`) while rejecting shell redirects targeting `*validate.md` (`>`, `>>`, `1>`, `&>`) and all mutating commands/tools.
- Non-Goal: Whitelisting arbitrary shell commands unconditionally when a command simultaneously writes/redirects into `validate.md`.

## Decisions

- Extract `shellCommandText(rawInput, fallbackPayload)` in `packages/bizsim-pack/src/lib/gates/pev.mjs` so JSON-encoded shell arguments inspect `command` / `CommandLine` with normalized slashes before pattern checks.
- Replace bare `>` inside `SHELL_MUTATE` with dedicated `SHELL_REDIRECT_VALIDATE`:
  `/(?:^|[\s;|&(])(?:\d+|&)?>>?\s*(?!\/dev\/null\b)(?!&\d)["']?[^\s;|&"'`<>()]*?validate\.md\b/i`.
- Sibling check `packages/bizsim-pack/src/host/trace-log.mjs` (`SHELL_REDIRECT_PROTECTED_RE`) already excludes `/dev/null` and `>&` redirects, so no change needed there.

## Alternatives

- Whitelist command prefixes (`cat`, `sed -n`, `head`): rejected because compound pipelines (`cat x | tee VALIDATE.md` or `cat a > pev/.../VALIDATE.md`) would either bypass tamper detection or need fragile command parsing. Checking redirect targets directly handles compound commands uniformly.
- Promote to openspec/rejected/: no (local regex refinement matching target path rather than bare redirect)

## Risks / Trade-offs

- Risk: Shell variable expansion aliasing `VALIDATE.md` (e.g. `OUT=.../VALIDATE.md; echo x > "$OUT"`). Mitigated in practice because real tool mutations (`write`/`edit`/`tee`/`sed -i`/`cp`/`mv`/`node -e`) and direct path redirects remain caught; same trade-off applies to `SHELL_REDIRECT_VALIDATE` matching literals.

## Migration Plan

- none
