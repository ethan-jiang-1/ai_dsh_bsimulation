# Proposal: run-settings-containment-and-object

## Why

- `BUG-234`: `readRunSettingsResult` in `packages/bizsim-pack/src/lib/run-settings.mjs` read `runs/_run-settings.json` with raw `fs.readFileSync` (following symlinks outside the workspace) and passed `JSON.parse(text)` directly to `normalizeRunSettings`, which accepted `null`, arrays, and scalars as `{ ok: true, settings: defaultRunSettings() }`.

## 可观察断言

- 入口: `readRunSettingsResult(workspace)` / `GET /bizsim/run-settings`
- 看到: 当 `_run-settings.json` 为 `null`、`[]`、标量 JSON 或符号链接时，返回 `{ ok: false, absent: false, code: 'settings-unreadable' }`（路由返回 500 拒绝），而真正缺失时仍返回 `absent: true` + 默认值。
- 反例: 若回退为裸 `fs.readFileSync` + `normalizeRunSettings(JSON.parse(text))`，`reachability.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/run-settings.mjs`: check `lstatSync` (refusing symlinks and non-regular files as `settings-unreadable`, returning `absent: true` only on `ENOENT`/`ENOTDIR`) and parse JSON via `parseJsonObject` (rejecting `null`, arrays, and scalars).
- `tests/lib/cockpit/reachability.spec.mjs`: add `readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable`.
- 明确不做：不改变缺失 `_run-settings.json` 时的 `absent: true` 默认返回及显式保存覆盖损坏文件的已有行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: require `readRunSettingsResult` to reject symlinked, non-regular, and non-object JSON `_run-settings.json` files as `settings-unreadable`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/run-settings.mjs`, `tests/lib/cockpit/reachability.spec.mjs`
- Compatibility: valid settings objects and absent settings behave identically.
- Acceptance: `node --test tests/lib/cockpit/reachability.spec.mjs tests/lib/run/run-settings.spec.mjs`, `pnpm backlog:prove-red BUG-234-run-settings-accepts-null-and-symlink`.

## Decomposition

- source_issue: `BUG-234-run-settings-accepts-null-and-symlink`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on workspace `_run-settings.json` containment and JSON-object parsing.
- not_split_because: single owner (`run-settings.mjs#readRunSettingsResult`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/run-settings.mjs`
- seam: protocol
- bounded question: Does `readRunSettingsResult` reject symlinks and non-object JSON (`null`/`[]`/scalar) as `settings-unreadable`?
- adjacent contracts: `runSettingsRoute` (`cockpit/routes.mjs`), `parseJsonObject` (`read.mjs`).
- evidence seam: `tests/lib/cockpit/reachability.spec.mjs`, `tests/lib/run/run-settings.spec.mjs`.
- not in scope: `readOptionalJson` (`BUG-245`), `document-only.mjs` AST rules.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/run-settings.mjs`
- discovery entry: `tests/lib/cockpit/reachability.spec.mjs`
- earliest capture layer: `tests/lib/cockpit/reachability.spec.mjs` (`spec`)
