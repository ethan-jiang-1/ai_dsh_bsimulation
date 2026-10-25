# Tasks

## 1. Setup

- [ ] 1.1 Add `bsim setup --home <dir> --profile <p> --data <dir> [--dsh <path>] [--port N]`; create the home, initialize a `web` profile if absent, install the pack with `file:`, write `setup.json`, and print the start/export commands; verify with a fake `dsh` that records the calls.
- [ ] 1.2 Refuse a home resolving to `~/.dsh` without `--allow-global` and a data root inside the pack; verify both refusals name the reason.
- [ ] 1.3 Verify setup never writes the pack tree or starts a process that binds a port.

## 2. Doctor and data root

- [ ] 2.1 Add `bsim doctor [--home <dir>] [--profile <p>] [--json]`; check dsh, setup.json, profile, installed pack, one-of-two, `BSIM_CASES`, and port; verify clean, missing-pack, and conflict fixtures.
- [ ] 2.2 Resolve `BSIM_CASES` in `bsim list/index` and `bsim doctor`; verify the setup default is `<home>/cases` and a case is not created inside the pack.
- [ ] 2.3 Document `docs/guides/66-standalone.md`, update `docs/00-index.md` and the pack README; verify every documented command runs as written.

## 3. Clean-room smoke

- [ ] 3.1 Add a smoke that copies the pack to a temp dir, sets a temp `DSH_HOME`, runs setup, doctor, and `dsh --profile <p> --dump-config`; verify the configured rows are present and the pack copy is unchanged.
- [ ] 3.2 Add a negative smoke for a missing `dsh` and a data root inside the pack; verify the named errors.
- [ ] 3.3 Record the observed result and the unrun model turn in the delivery record.

## Delivery Record

- 外部行为: not run yet
- 影响面: not run yet
- 实际跑了什么: not run yet
- 未执行的检查: not run yet

## Deviation Register

- none: no deviation recorded yet; fill after implementation.
