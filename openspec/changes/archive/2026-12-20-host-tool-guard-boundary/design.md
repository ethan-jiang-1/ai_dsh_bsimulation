# Design

## Context

- Checked rejected: R-001 (no vendor edits), R-006 (no custom session events), R-014 (no worker shell/gate bypass), R-019 (sole state writer), R-023 (human-owned HITL), R-029 (restricted egress fence).
- This change repairs the existing shell side of `ctx.tools.guard()`; role, checkpoint and retry guard fixes are separate contract-family changes.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-810 | `echo "\"" ; echo '{}' > state.json` | quote escape desync hides the protected write | `tests/hitl/round1-host-guard-boundary.spec.ts` :: a double-quoted escaped quote cannot desync the shell fence from real bash |
| BUG-811 | `sta\te.json`, `b\sim decide ... research_approve` | global backslash→slash normalization hides writes/approval | `tests/hitl/round1-host-guard-boundary.spec.ts` :: a backslash-obfuscated path cannot bypass the shell write fence |
| BUG-812 | `bash` with `workdir: deliverables` + relative FINAL write | guard resolves targets against the wrong base directory | `tests/hitl/round1-host-guard-boundary.spec.ts` :: a tool-bash workdir is resolved when deciding protected writes |
| BUG-814 | shell function, `$1`, `${p:1}`, glob, `python3 open(..., mode='w')`, `python3 -m zipfile -e`, symlink+tar, `export DSH_HOME` | expansion/archive/interpreter writes bypass the fence | `tests/hitl/round1-host-guard-boundary.spec.ts` :: shell expansion, archive, interpreter, and exported-home writes stay inside the shell fence |
| BUG-815 | `env -S`, awk write, git `-c diff.external`, sed `w`, xxd output | CLI write primitives bypass the fence | `tests/hitl/round1-host-guard-boundary.spec.ts` :: shell CLI write primitives cannot bypass the shell fence |
| BUG-816 | public bound case + restricted sibling case | `shellEgressDecision` lets shell egress through | `tests/hitl/round1-host-guard-boundary.spec.ts` :: a restricted sibling case fences shell egress from a public case |
| BUG-818 | sed -i multi-file, `sed --in-place=`, `>&`, `>|`, `&>`, bash here-string and `bash<<<…`, `sort -o`, `tar -czf`; runtime smell `str_replace_editor` | three shell target readers disagree on writes | `tests/hitl/round1-host-guard-boundary.spec.ts` :: shell target readers and runtime smells agree with the host fence |

## Goals / Non-Goals

- Goal: close every shell parse/egress/write target gap through one shared target model and keep legal work/read commands green.
- Non-Goal: role isolation, checkpoint ask option classification, retry ordering, or OS sandbox replacement (`T-032` deferred).

## Decisions

1. **Quote & redirection tokenizer (`BUG-810`, `BUG-818`)**: `shellStatements`/`shellPipelines` honour double-quote escapes and keep `>&`, `&>`, `>|`/attached `bash<<<` as shell operators instead of statement or word boundaries; here-strings feed their script back through the same target reader.
2. **No global backslash rewrite (`BUG-811`)**: `normalizeShellCommand` and `shellWriteTargets` stop turning command backslashes into slashes; path resolution stays in path helpers.
3. **Workdir resolution (`BUG-812`)**: both `answersWriteDecision` and `evaluateLeadBoundary` resolve tool-bash `workdir` against caller cwd before matching protected targets.
4. **One shell-target answer (`BUG-814`, `BUG-815`, `BUG-818`)**: `shellMutationOf` also consumes `shellWriteTargets`; that reader covers parameter expansion, globs, here-strings, sed in-place multi-file and `--in-place=`, sort `-o`, tar create, xxd output, `env -S`, and interpreter writes; `isProtectedBashWrite` and runtime smells route through the same functions.
5. **Restricted sibling scope (`BUG-816`)**: shell egress resolves a restricted source across all cases in scope, not only the bound run.

## Alternatives

- Promote to openspec/rejected/: no (this is a conformance repair to existing host-boundary and basis requirements; no new route is introduced)
- Alternative not chosen: replacing the shell parser with a POSIX AST library; deferred to avoid a contract-size change and preserve the tested read-allow corpus.

## Risks / Trade-offs

- Tightened parsing can refuse malformed script forms previously allowed; both directions of the existing write-fence corpus stay asserted.
- Files in this change overlap sibling role/H2/retry changes; those contract families are tracked and reviewed separately.

## Migration Plan

none
