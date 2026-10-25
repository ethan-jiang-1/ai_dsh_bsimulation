# Tasks

## 1. Setup

- [x] 1.1 Add `bsim setup --home <dir> --profile <p> --data <dir> [--dsh <path>] [--port N]`; create the home, initialize a `web` profile if absent, install the pack with `file:`, write `setup.json`, and print the start/export commands; verify with a fake `dsh` that records the calls.
- [x] 1.2 Refuse a home resolving to `~/.dsh` without `--allow-global` and a data root inside the pack; verify both refusals name the reason.
- [x] 1.3 Verify setup never writes the pack tree or starts a process that binds a port.

## 2. Doctor and data root

- [x] 2.1 Add `bsim doctor [--home <dir>] [--profile <p>] [--json]`; check dsh, setup.json, profile, installed pack, one-of-two, `BSIM_CASES`, and port; verify clean, missing-pack, and conflict fixtures.
- [x] 2.2 Resolve `BSIM_CASES` in `bsim list/index` and `bsim doctor`; verify the setup default is `<home>/cases` and a case is not created inside the pack.
- [x] 2.3 Document `docs/guides/66-standalone.md`, update `docs/00-index.md` and the pack README; verify every documented command runs as written.

## 3. Clean-room smoke

- [x] 3.1 Add a smoke that copies the pack to a temp dir, sets a temp `DSH_HOME`, runs setup, doctor, and `dsh --profile <p> --dump-config`; verify the configured rows are present and the pack copy is unchanged.
- [x] 3.2 Add a negative smoke for a missing `dsh` and a data root inside the pack; verify the named errors.
- [x] 3.3 Record the observed result and the unrun model turn in the delivery record.

## Delivery Record

- 外部行为: A copied pack can create an isolated DSH home/web profile, install itself, choose a case root outside the pack, write `setup.json`, and verify the result with `bsim doctor`.
- 影响面: `scripts/bsim/env.mjs`, `setup.mjs`, `doctor.mjs`, `cli.mjs`, the standalone guide, pack README, and the setup/doctor tests.
- 实际跑了什么: `pnpm verify` (12 gates PASS), `pnpm test` (431 pass), `pnpm openspec:check` PASS, `pnpm run release:smoke` PASS, `pnpm test:coverage` (95.10 / 80.07 / 95.99); a real `bsim setup` + `doctor` + `--dump-config` run in a temporary home.
- 未执行的检查: a real Web model turn from the standalone profile; provider credentials configuration.

## Deviation Register

- The clean-room smoke proves composition, not a model turn; the model turn is named unrun. `bsim setup` uses `file:` (profile-owned copy) by default, with `--link` for development.
