# Design

## Context

- Deterministic software plane + model-visible agent plane (Lead tool surface); DSH native seams are `ctx.tools.guard()` for the pre-execute denial, the Lead preset for tool membership, and the existing typed-tool seam for everything `bsim` needs.
- Checked rejected: R-019 (single state writer), R-023 (human-owned decisions), R-054 (no uncredentialed live-model claim), R-060 (closed shell/write fence). `T-032` remains the upstream read-only-subpath gap; `T-037` remains the retirement gate for the Lead shell path.
- Audit evidence is structural: `pydoc` ran through the module allowlist, and a local module shadow/PYTHONPATH could run before `json.tool`.
- **Withdrawn finding:** `RunState` `closed + draft_by_agent` is not an illegal state here. The round-9 design records it as an intentional legacy repair state; `bsim advance --to closed` normalizes it, and `phaseSkill` no longer offers it as deliverable. This change keeps that path and does not add a stricter validator.

## Goals / Non-Goals

- Goal: no direct or named-common-carrier Python `-m` module loading on a bound case.
- Goal: reduce the recurring shell-grammar surface by completing T-037 only after its existing credentialed live-eval gate.
- Non-goal: preserve `python3 -m json.tool` as a convenience. The read tool and typed tools cover it.
- Non-goal: invent a second state writer, change vendor/dsh, reject the legacy repair path, or force a full parser rework before the T-037 evidence.

## Decisions

1. **Delete the Python module-name allowlist.** `pydoc` imports a path, `json.tool` can be shadowed by a workspace `json.py`, and `PYTHONPATH` can make `sitecustomize.py` execute at startup. A denylist or a longer allowlist cannot prove a module is inert. `shellMutationOf` runs before file-target matching so direct module loading and the named common carriers return `BIZSIM_SHELL_INTERPRETER_DENIED` with the replacement path. This is defense-in-depth, not a proof over arbitrary shell syntax; T-037 is the structural closure.
2. **T-037 stays conditional on its recorded trigger.** The live comparison is the only allowed proof for removing Lead `tool-bash`. If the run is unavailable, the tasks record `BLOCKED` and the trigger remains active; do not claim parity and do not re-open the static parser.
3. **Preserve the legacy repair path.** The audit's `closed + draft_by_agent` observation is withdrawn after reading the round-9 design; do not "fix" a documented repair contract into an unreadable state. The migration's real security owner is the Lead tool surface, not an enum change.
4. **Docs are consequences.** Update the pack README's Python paragraph and the single hidden-row count with the same change; do not create a second policy page.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| Python `-m` code-loading denial | bound case: deny `python3 -m …` | deny malformed/attached `-m` form | every supported state schema: same rule | worker has no bash; Lead deny is parameter-independent | no session-scoped cache: both deny | repeat same args denies again; no side effect |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| Python `-m` code-loading denial | N/A: no filesystem access is used to decide the class | deny/command not executed; no read of module target |

## Alternatives

- Add `pydoc` to a denylist (or keep `json.tool`): loses because module loading remains code execution and a new name reintroduces the same hole.
- Add a Python sandbox argument (`-I -S`) to the allowlist: loses because the replacement rule still cannot cover module import/disable startup paths uniformly; the common shape is simpler and fail closed.
- Reject `closed + draft_by_agent` in `validateState`: loses because round-9 established it as a documented legacy repair state; it breaks the repair path without reducing the actual default attack surface.
- Delete Lead `tool-bash` before live parity: loses because T-037/R-054 require a credentialed repeat ≥3 comparison; the deterministic zero-bash lifecycle proves capability, not live regression parity.
- Promote to openspec/rejected/: no (R-019, R-023, R-054, R-060 already own these routes; this change enforces them)

## Risks / Trade-offs

- Python one-liners and `json.tool` disappear from the Lead shell; the read tool/typed tools remain and the denial names them. This narrows convenience while removing an unbounded code path.
- Removing `tool-bash` is a tool-surface change; it must wait for the T-037 evidence and the existing surface/carrier checks.
- Keeping the legacy state compatibility means some defensive code stays until a future migration; accepted as the documented contract.

## Migration Plan

- No schema/enum version bump and no state rewrite, including the legacy repair path.
- Python `-m` users switch to the `read` tool or `bizsim_*` typed tools. No new dependency or launcher.
- T-037, if its credential/live-eval gate passes, updates the Lead preset and the catalog/surface snapshot in one landing and deletes no user data.

## Open Questions

- none; the credential check for T-037 is an execution prerequisite, not an unresolved design decision.
