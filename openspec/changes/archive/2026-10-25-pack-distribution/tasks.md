# Tasks

## 1. Manifest and compatibility

- [x] 1.1 Add `engines.dsh`, `license`, `repository`, and `publishConfig`; remove `dsh.compatibility`; verify `node -e "require('./packages/bizsim-pack/package.json')"` still parses.
- [x] 1.2 Extend `checks/gates/pack.mjs` to require the metadata and assert the `engines.dsh` range includes the pinned `dsh-v0.2.1-rc.2`; verify a negative fixture fails.
- [x] 1.3 Update `docs/guides/65-release.md`, `docs/guides/62-plugin-authoring.md`, and `packages/bizsim-pack/README.md`; verify the commands and the no-client-bundle claim are current.

## 2. Release artifact

- [x] 2.1 Add a release artifact checker under `checks/release/` that packs the current tree to a temporary file and asserts the declared files, client/cockpit/HITL presence, and absence of runs/runtime/tarballs; verify it rejects a missing client.
- [x] 2.2 Wire the artifact checker into `pnpm verify`; verify `pnpm verify` passes and a mutated fixture fails.
- [x] 2.3 Delete the stale `packages/bizsim-pack/dsh-bizsim-pack-0.1.0.tgz`; verify `git status` does not track it.

## 3. Clean-profile install

- [x] 3.1 Add a keyless clean-profile smoke that creates a temporary `DSH_HOME`, initializes a `web` profile, installs the tarball, and asserts `--dump-config` contains `preset-lead`, `agent-team`, `tool-agent-team`, and `bizsim-hitl-answerer`; verify it passes without a model.
- [x] 3.2 Add a test for the smoke's failure path (missing row or non-zero install); verify the test asserts the named failure.
- [x] 3.3 Record the install shape in `docs/evaluation.md` and the pack README, including the exact commands and the fact that a model turn is a separate controlled observation.

## 4. Doctor and coexistence

- [x] 4.1 Add `bsim doctor --profile <p>` reading `$DSH_HOME/profiles/<p>/package.json` and the installed pack manifest; report one-of-two, missing rows, and version; verify clean and conflicting fixtures.
- [x] 4.2 Document install/upgrade/uninstall and the one-of-two preflight; verify the documented commands match `bsim doctor` output.
- [x] 4.3 Add the delivery record and deviation register after the narrowest checks run.

## Delivery Record

- 外部行为: The pack has a tarball artifact contract, a `pack-artifact` gate, a keyless clean-profile smoke, and `bsim doctor --profile`; the stale tarball is gone.
- 影响面: `packages/bizsim-pack/package.json`, `LICENSE`, `checks/gates/pack.mjs`, `checks/release/*`, `checks/gates/index.mjs`, release/authoring docs, and the release tests.
- 实际跑了什么: `pnpm verify` (12 gates PASS), `pnpm test` (431 pass), `pnpm openspec:check` PASS, `pnpm run release:smoke` PASS, `pnpm test:coverage` (95.10 lines / 80.07 branches / 95.99 functions).
- 未执行的检查: a real model/Web turn from the installed tarball; npm publish (intentionally deferred).

## Deviation Register

- `npm pack --dry-run` was unusable in this environment (root-owned npm cache, EPERM); the artifact checker uses `pnpm pack --dry-run --json` instead. Basis: same dry-run file list, no tarball write; landing: `checks/release/artifact.mjs`.
