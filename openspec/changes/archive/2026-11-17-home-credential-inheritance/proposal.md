# Proposal: home-credential-inheritance

## Why

A DSH home is the credential boundary. `@deepseek-ai/dsh-credentials-local`
resolves only inside the current home — its managed document, the launch
environment, the project `.env`, the home `.env` — and the parent environment's
managed document is never materialized into `process.env`. A new environment
(an isolated dev home, a validation/evaluation home, a probe home) therefore
starts with an empty store while the same machine already holds a working model
credential in `~/.dsh`, and DSH's Web client renders its "Add API key" onboarding
step for a business user who has no provider key to type.

Reproduced on 2026-11-17: a fresh home booted `bizsim` with a 161-byte
`.credentials.yaml` carrying only the browser-session record, and the page showed
「开始使用 / Add API Key」. The only previous repair was a hand copy —
`runtime/harness-home/.credentials.yaml` is byte-identical to
`~/.dsh/.credentials.yaml` (same mtime, 853 B) — so every new home regressed.

The contract already claimed the behavior:
[63-dev-environment](../../../docs/guides/63-dev-environment.md) allows "bootstrap
reads of a credential … a one-way copy into the dev home, never a write back",
and [README#install](../../../README.md#install-in-five-minutes) says the
credential comes from DSH Settings or the environment. Neither had a mechanism.
Card: `_backlog/bugs/BUG-095-fresh-home-credential-inheritance.md`.

## 可观察断言

- 入口: `dsh --profile bizsim` on a brand-new `DSH_HOME` — the page a person
  opens, reached by the documented launch order (and by `bsim start`, which execs
  the same command).
- 看到: before the client loads, the fresh home resolves the model credential the
  user's default home already had, and the client renders no "Add API key" step.
- 反例: break the deferred install (`ctx.inject(['credentials'], …)`) or the
  `seam.set` write in `packages/bizsim-pack/src/host/credentials.mjs`;
  `tests/lib/host/host-credentials.spec.mjs :: a fresh home inherits the default
  home model credential` must go red.

## What Changes

- The pack's host half inherits, once per boot, the credential **references** the
  current home does not resolve, read from the user environment's store
  (`$BSIM_CREDENTIALS_HOME`, default `~/.dsh/.credentials.yaml`) and written
  through `ctx.credentials.set`. Missing only, references only, one-way; values
  never reach a log line, an error, or a return value.
- The host log names the inherited references and a symbolic source label
  (`~/.dsh` or `$BSIM_CREDENTIALS_HOME`). `BSIM_INHERIT_CREDENTIALS=0` (or the
  profile-patch config `credentials.inherit: false`) opts out;
  `BSIM_CREDENTIALS_HOME` / `credentials.sourceHome` names another source.
- Documentation: guide 63's allowance gains its mechanism, and README plus the
  generated install manual stop presenting the key prompt as normal first run.
- 明确不做：no sign-in `records` (account grants, OAuth tokens) copying; no
  cross-machine or cross-user inheritance; no `vendor/dsh` edit; no new runtime
  dependency; no profile or settings write; no Models-page change.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `deployment`: a fresh home inherits the user environment's missing credential
  references at boot, before the client can ask.

## Impact

- Owner files: `packages/bizsim-pack/src/host/credentials.mjs` (new),
  `packages/bizsim-pack/src/index.js`, `tests/lib/host/host-credentials.spec.mjs`,
  `docs/guides/63-dev-environment.md`, `README.md`, `packages/bizsim-pack/README.md`,
  `packages/bizsim-pack/CHANGELOG.md`, generated `_dist/安装手册.md`.
- Compatibility: public host surface only (`ctx.inject`, `ctx.get('credentials')`
  inside the deferred fiber, the seam's `describe`/`resolve`/`set`, and the live
  provider's class for the source read). No new dependency. A composition with
  no seam (headless) leaves the deferred fiber waiting — the pattern the optional
  cockpit route already uses.
- Acceptance: the permanent regression and a real fresh-home boot (store
  references plus a page check showing no onboarding step).

## Decomposition

- source_issue: `BUG-095-fresh-home-credential-inheritance`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract family — a fresh environment inherits the user
  environment's credentials — with one owner, the pack's host half
- not_split_because: the module, its test and the doc sentence are one behavior;
  a split would leave the documented allowance without a mechanism
- landing_order: none

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/credentials.mjs`
- seam: distribution
- bounded question: may a boot fill an empty credential store from the user's own
  home, and which boundaries must that copy never cross?
- adjacent contracts: 63 (isolation, no write back); 68 (one home shares
  credentials across profiles, which must stay a no-op); the headless bundle
  (no seam)
- evidence seam: the real `credentials-local` provider with the real host entry,
  then a real fresh-home boot with a page observation
- not in scope: sign-in records, remote homes, the Models page, the account plugin
- triggered policies: none — not a protected surface

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/credentials.mjs`, installed by
  `packages/bizsim-pack/src/index.js`
- discovery entry: `AGENTS.md` → `docs/guides/63-dev-environment.md`; users meet
  it on the Web client's first screen
- earliest capture layer: deterministic test
  (`tests/lib/host/host-credentials.spec.mjs`)
