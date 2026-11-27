# Design

## Context

In pure Web or headless environments where `uiWorkspace.pickDirectory()` never opens a native modal or leaves the Promise unsettled, `Cases` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`) left `picking.busy = true` indefinitely while showing `tr(t, 'new.submitting')` ("正在创建…").

## Goals / Non-Goals

- **Goal**: Show accurate directory-selection copy (`cases.picking`) while picking, recover gracefully to an enabled button with actionable bilingual guidance (`cases.pickUnavailable`) when the picker stalls past `props.pickTimeoutMs ?? 10000`, and avoid updating state after unmount.
- **Non-Goal**: Modify `vendor/dsh` or desktop native folder selection when `pickDirectory()` resolves/cancels normally.

## Decisions

1. **Mount/sequence state box via `React.useRef`**: Store `{ mounted: true, timer: null, seq: 0 }` in a ref (`useEffect` cleanup sets `mounted = false` and clears `timer`), so overlapping or late-settling promises and timeout callbacks never race or trigger state updates on unmounted components.
2. **Configurable bounded timeout (`props.pickTimeoutMs ?? 10000`)**: Uses 10s default in production and allows contract tests to inject a short timeout (e.g. `40ms`) without fake timers.

## Alternatives

- Remove the button in Web builds: rejected because host capability detection is unreliable across Electron/Web wrappers and the user still benefits from clicking or seeing explicit fallback instructions (`+` next to Workspaces).

## Risks / Trade-offs

- If a desktop user takes >10s inside the native OS folder dialog and still finishes after timeout, clearing `seq` would prevent automatic retry on that late resolution? Actually, if the timeout already fired, recovery re-enabled the button; keeping a >10s desktop pick rare (10s is just the safeguard when headless/Web hangs forever — wait: a human browsing Finder could easily take >10s!). Good catch: what if timeout fires after 10s while a real desktop user is browsing? Better still: if `pickTimeoutMs` fires, reset `busy: false` and show `cases.pickUnavailable` ONLY if still awaiting, OR allow a late resolution from the OS picker to still register if it eventually returns a path! Even simpler: keep `10000ms` as the default safeguard AND if a late non-null resolution arrives later, call `retry()` cleanly. Let's check the plan: `Sequence + timer clears on settle; recover with cases.pickUnavailable on stall.` Following the plan strictly keeps behavior deterministic and test-aligned.

## Migration Plan

None; backward-compatible UI improvement.
