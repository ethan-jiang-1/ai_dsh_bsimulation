---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: setup-registry-identity
---

# BUG-076: Profile named `__proto__` writes no setup record and doctor still PASS

## 症状

`bsim setup --profile __proto__ --home H --workspace W --dsh <fake> --json` exits 0 and
prints a complete record, but `H/bizsim/setup.json` is:

```json
{ "schema": 2, "profiles": {} }
```

The record is gone. `bsim doctor --home H --profile __proto__ ...` then exits 0 with
`doctor: PASS`, so the failed write is also reported as a healthy deployment.

Contract: `openspec/specs/deployment/spec.md` “Setup records an installed deployment”
says setup writes the record only after verification; a record that is not an own
property of the registry is not written. `doctor` is the read-only validator for that
record; it must not pass an empty registry.

## 根因

`writeSetup` (`packages/bizsim-pack/scripts/bsim/env.mjs`) builds
`profiles[record.profile] = { ...clean, profile: record.profile }` on a plain `{}`.
For the key `__proto__`, this invokes the prototype setter instead of creating an own
property; `JSON.stringify` serialises only own keys, so the record disappears.
`readSetup` / `readSetupRegistry` then return the inherited `Object.prototype` for
`__proto__`; it is truthy and has no `profile` field, but doctor’s record check only
tests truthiness, so it prints PASS.

Boundary to keep green: ordinary profile names, schema-1 upgrade, “another profile
record survives a rerun”, and a missing record (doctor must FAIL). A fix that rejects
`__proto__` must also reject other inherited keys (`constructor`, `toString`) or use a
null-prototype registry; it must not change `readSetup` for normal names.

## 复现

`runtime/tmp/explore/setup-hunt/proto-profile-probe.mjs` builds a profile whose
`package.json` selects `dsh-bizsim-pack`, installs a minimal pack, and runs the real
`bsim setup` / `bsim doctor` commands with a fake `dsh`.

```sh
node runtime/tmp/explore/setup-hunt/proto-profile-probe.mjs
# setupStatus: 0
# registry: { "schema": 2, "profiles": {} }
# doctorStatus: 0, doctor: PASS
```

The same defect is visible at the writer level:

```sh
node --input-type=module -e "import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { writeSetup, readSetup } from './packages/bizsim-pack/scripts/bsim/env.mjs'; const h = fs.mkdtempSync(path.join(os.tmpdir(), 'proto-')); writeSetup(h, { profile: '__proto__', port: 3132 }); console.log(fs.readFileSync(path.join(h, 'bizsim/setup.json'), 'utf8')); console.log(readSetup(h, '__proto__'));"
```

## 本该红的检查

`none: P2.` No setup/doctor test uses a prototype-key profile name; `tests/cli/env.spec.mjs`
and `tests/cli/setup.e2e.mjs` use `bizsim` / `acme`. A roundtrip test for the writer plus
a doctor assertion on an empty registry is the missing check.

## 修复编组

- 编组: solo
- 不并组: BUG-077 and BUG-078 are different contracts (preflight file, default home).

## 修好判据

- 永久回归: `tests/cli/env.spec.mjs` :: `a setup registry keeps a record for a prototype-key profile name`
- Doctor boundary: an empty registry must FAIL the setup-record check instead of PASS.
- Boundary: schema 1 and 2, ordinary names, another profile surviving a rerun.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/env.mjs` (`writeSetup`, `writeSetupRegistry`)
- `packages/bizsim-pack/src/lib/setup-record.mjs` (`readSetup`, `readSetupRegistry`)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (setup-record PASS/FALSE)
- `openspec/specs/deployment/spec.md` “Setup records an installed deployment”
