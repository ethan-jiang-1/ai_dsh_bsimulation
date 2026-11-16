# Design

## Context

BUG-078 added `dshHomeRoots()` as `[configured ?? default]`, which protects one
home at a time. A configured `DSH_HOME` therefore removes `~/.dsh` from the
boundary. Separately, `isGlobalHome` uses canonical equality, so a descendant of
`~/.dsh` reads as "not global" and setup writes a second home inside it.

## Goals / Non-Goals

Goals: every DSH-owned home is in the boundary, and a descendant of `~/.dsh` is
global. Non-goals: changing home precedence, `portableCaseText` (explicit home
only), the pack guard, or setup's installed-pack checks.

## Decisions

1. **Return the configured home and the default, deduplicated.** The configured
   home comes from `BSIM_HOME`/`DSH_HOME`; the default is `~/.dsh`. Both are
   roots for `protectedCaseRoots`, `assertCaseRoot`, and `refuseProtected`.
2. **Use containment for the global check.** `isGlobalHome(home)` is
   `insidePath(~/.dsh, home)` after canonicalization; the exact home and any
   descendant are global. `--allow-global` remains the explicit override.
3. **Keep `dshHome()` explicit-only.** `portableCaseText` must not rewrite paths
   under the default home when the environment did not name it; the root-set
   function is a boundary answer, not a portability answer.
4. **Share the root set.** `workspace.mjs` receives the caller's home plus
   `dshHomeRoots()`; setup's local `--home` cannot hide the default global home.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-084 | `DSH_HOME` set, workspace `~/.dsh` | init/setup write into the default global home | `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global home even when another DSH_HOME is configured` |
| BUG-093 | `--home ~/.dsh/nested` | setup writes a nested global home without `--allow-global` | `tests/cli/setup.e2e.mjs` :: `setup refuses a home nested inside the global DSH home` |

## Alternatives

- **Default only when unset** (lost): that is the current either/or and the
  reported BUG-084.
- **Equality plus a prefix string** (lost): a sibling `~/.dsh2` passes or fails
  by spelling; canonical containment is the existing primitive.
- **Make `dshHome()` return the default** (lost): it changes `portableCaseText`
  output, which the task boundary protects.

## Risks / Trade-offs

- A user who intentionally configures a home under `~/.dsh` now needs
  `--allow-global`; that is the global-root rule, and the probe already shows
  the nested home mixes profile/setup trees.
- `dshHomeRoots` may return two roots; a target inside both reports the first
  matching root, which is enough to refuse.

## Migration Plan

No data migration. A home already nested under `~/.dsh` remains; setup refuses
to extend it, and `bsim doctor`/`clean` read the existing record.
