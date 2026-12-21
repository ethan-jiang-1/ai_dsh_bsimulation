---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-904: bsim doctor --data setup-record delete hint omits --profile and following it deletes every profile's record

## 症状

docs/architecture/data-and-storage.md data card "deployment record": delete path `bsim clean --home <dir> --profile <p> --yes`; openspec/specs/platform/deployment/spec.md: "`bsim setup` and `bsim clean --profile` SHALL mutate only the selected profile ..."; "`doctor --data` SHALL print complete inventory rows."

With two setup records (`bizsim`, `analyst`), `bsim doctor --profile analyst --data --json` prints the setup-record delete hint as `bsim clean --home <home> --yes` (no `--profile`). Following the hint deletes the whole `setup.json` for both profiles. Observed `hint names --profile: false`; after following it `setup.json-exists=false` (profiles before: ["bizsim","analyst"]).

## 根因

`buildDoctorDataRows` (`commands/doctor.ts` L504) builds the setup-record row as `bsim clean --home ${home} --yes` without `--profile ${profile}`, unlike the profile/pack rows in the same inventory. `clean` without `--profile` calls `removeSetup(home, undefined)` → `fs.rmSync(setupPath(home))`.

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-03-doctor-data-hint.mjs`

## 本该红的检查

`tests/cli/setup-data.e2e.ts:333` is named "doctor --data delete hints include --profile <name> for default and custom profiles" but only asserts the profile and pack rows; no test takes the setup-record hint verbatim.

## 修复编组

- 编组: solo
- 不并组: none

## 修好判据

- 永久回归: tests/cli/setup-data.e2e.ts :: the doctor --data setup-record delete hint is profile-scoped
- 必须保持：clean --profile only mutates that profile; other inventory rows unchanged.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`
- `packages/bizsim-pack/scripts/bsim/commands/clean.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

