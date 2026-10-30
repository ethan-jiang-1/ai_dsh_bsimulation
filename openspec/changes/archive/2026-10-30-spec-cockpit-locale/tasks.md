# Tasks

## 1. Align the cockpit surface and locale title

- [x] 1.1 Edit the cockpit `Purpose` to name the four tabs and the Decision view.
- [x] 1.2 MODIFIED `The client tab is read-only and session-local`; each tab registers its own type/body/title.
- [x] 1.3 MODIFIED `The cockpit tab is discoverable and names the next HITL`; list all four chip labels.
- [x] 1.4 REMOVE + ADD the host-boundary locale requirement under `A dedicated bsim setup defaults the GUI to Chinese`.

## 2. Verify and record

- [x] 2.1 Move the host-boundary trace row to the new title and keep the proof.
- [x] 2.2 Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; record the result.
- [x] 2.3 Archive with the reconciliation issue linked; record the archive in the issue.

## Delivery Record

- 外部行为: No runtime behavior; the cockpit purpose and tabs, and the locale owner, now match the four-tab surface.
- 影响面: `openspec/specs/cockpit/spec.md` (including Purpose) and `openspec/specs/host-boundary/spec.md`; one trace row rename; no client or locale code.
- 实际跑了什么: `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- none: the delta only aligns the text with the registered tabs and D65; no behavior or proof changed.
