# Design

## Context

`dshHome()` in `paths.mjs` returns only the explicit `BSIM_HOME`/`DSH_HOME`
value, or `null`. `protectedCaseRoots` and `assertCaseRoot` therefore skip the
home when neither variable is set. `workspace.mjs` receives only the setup
command's resolved local home, so `assertWorkspace` cannot see the default
`~/.dsh` either. The spec's own home resolver, however, falls back to
`~/.dsh`, so the two commands disagree about which home is protected.

## Goals / Non-Goals

Goals: the resolved host home (including the `~/.dsh` fallback) is a protected
case and workspace root for init and setup. Non-goals: changing
`portableCaseText`/trace portability, treating the whole OS home as protected,
or changing the default-home warning in doctor.

## Decisions

1. **Add one home-root resolver.** `dshHomeRoots()` returns the explicit
   `BSIM_HOME`/`DSH_HOME` home when set, otherwise `~/.dsh`. It is the
   containment answer to the spec's home precedence; `portableCaseText` keeps
   using the explicit-only `dshHome()` so its output does not change.
2. **Use it in both guards.** `protectedCaseRoots`/`assertCaseRoot` iterate the
   resolved homes for the home itself and its `profiles`, `sessions`, `bizsim`,
   and `workspace-documents` subroots. `refuseProtected` checks the caller's
   `home` plus `dshHomeRoots()`, so setup's local `--home` cannot hide the
   default global home.
3. **Do not protect the whole OS home.** The home root is exactly the resolved
   DSH home; a sibling project under the same OS home remains a valid workspace.
4. **Keep explicit-home behavior.** When `DSH_HOME`/`BSIM_HOME` is set, it is
   the resolved root and is still refused; the default is not consulted instead
   of it.

## Alternatives

- **Make `dshHome()` return `~/.dsh`** (lost): `portableCaseText` would start
  rewriting `~/.dsh/...` as `$DSH_HOME/...` even when the environment never
  named that home, changing trace output.
- **Only patch `init`'s call site** (lost): setup and the cockpit route would
  still accept the default home, and the next caller would repeat the bug.
- **Protect `os.homedir()`** (lost): it would refuse every legitimate project
  under the user's home, contradicting the deployment scenario "A workspace
  outside the app home".

## Risks / Trade-offs

- A workspace at `~/.dsh` used intentionally as a project is now refused; the
  same path was already refused when passed as `DSH_HOME`, so the fix makes the
  two spellings agree.
- `os.homedir()` is read at call time, so tests can set `HOME` per child
  process; no module-load cache is introduced.

## Migration Plan

No data migration. A case mistakenly created under `~/.dsh` remains where it is;
`bsim adopt` is the explicit import path after moving it outside the home.
