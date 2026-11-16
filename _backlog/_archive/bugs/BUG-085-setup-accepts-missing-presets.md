---
status: 已修
opened: 2026-11-16
severity: P2
fix: setup-preflight-completeness
review: agent
reviewed: 2026-11-16
reviewer: agent:deepseek-harness
review_note: backlog:prove-red BUG-085-setup-accepts-missing-presets RED then GREEN; agent self-review, distribution seam (not guarded)
---

# BUG-085: `bsim setup` accepts a pack layer with no preset skills

## 症状

A profile can select `dsh-bizsim-pack`, contain the installed `package.json`,
and have a regular `scripts/bsim/cli.mjs` while the installed pack has no
`presets/lead/skills/**`. `bsim setup` exits 0 and writes the record; `bsim
doctor` immediately fails:

```text
FAIL skill-root: no preset role under node_modules/dsh-bizsim-pack/presets/ in the installed pack; the preset mounts with no procedures
```

The setup's own success message points the user at a deployment that doctor
rejects, and the Lead preset would mount with no procedures.

Contract: `openspec/specs/deployment/spec.md` “Setup records an installed
deployment” says setup verifies the pack on disk before writing the record;
`doctor` owns the post-condition that the preset skill root is non-empty.

## 根因

The setup preflight (`packages/bizsim-pack/scripts/bsim/commands/setup.mjs`)
checks the installed manifest, pack identity, profile bundle list, and (after
BUG-077) the CLI file. It does not check the preset skill root; doctor's
`skill-root` check is a separate read-only check. The two commands disagree on
what “installed” means.

Boundary to keep green: a normal pack with a preset skill; the CLI preflight
from BUG-077; doctor's `skill-root` false for a broken layer.

## 复现

`runtime/tmp/explore/setup-hunt/setup-preflight-gaps.mjs` creates a profile with
the pack, a CLI, and no `presets/`; then runs the real CLI:

```sh
node runtime/tmp/explore/setup-hunt/setup-preflight-gaps.mjs
# missing-presets: setupStatus 0, doctorStatus 1, FAIL skill-root
```

Evidence: `runtime/tmp/explore/hunt10/setup-preflight-gaps.log`.

## 本该红的检查

`none: P2.` `tests/cli/setup.e2e.mjs` always creates
`presets/lead/skills/intake/SKILL.md` in its fixture; no setup test covers a
selected pack layer with no preset skills. The CLI preflight test added for
BUG-077 only covers a missing CLI.

## 修复编组

- 编组: cluster
- 共同契约: setup records only a deployment doctor accepts; the preflight verifies the profile dependency and the preset skill root
- 同组: BUG-086-setup-accepts-missing-dependency
- 不并组: none: no other open card shares the setup/doctor agreement
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack layer with no preset skills`
- Setup exits non-zero before writing; the message names the empty preset root.
- Boundary: normal install still writes; doctor keeps `FAIL skill-root` for an
  already-recorded broken deployment.

## 红绿证据

- 先红: `node --test --test-name-pattern "setup refuses a pack layer with no preset skills" tests/cli/setup.e2e.mjs` → `not ok 1` with `expected: 2, actual: 0`; setup exited 0 and wrote the record for both `presets/missing` and `presets/empty-role`. With the reverse patch (skill-root preflight removed) the same test fails at the same assertion.
- 后绿: the same command → `ok 1`; the missing tree and the empty role both refuse with `/presets/`, no record is written, and a post-setup broken layer still makes doctor print `FAIL skill-root`. The setup/doctor batch passes 69/69; `pnpm test:spec` (66), `pnpm test:checks` (54), `pnpm test:e2e` (48), and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-085-setup-accepts-missing-presets` → RED, then GREEN.
- diff:

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
index 94ee67e..836cd40 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
@@ -180,10 +180,6 @@ export const setup = {
     if (!cliStat?.isFile()) {
       throw new Error(`installed pack has no scripts/bsim/cli.mjs at ${cli}; reinstall dsh-bizsim-pack in the profile`);
     }
-    const skillRoot = skillRootCheck(profileDir(home, profile));
-    if (!skillRoot.ok) {
-      throw new Error(`installed pack has no preset skills: ${skillRoot.detail}; reinstall ${PACK_NAME} in the profile`);
-    }
 
     const record = {
       home,
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` (preflight)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (`skill-root`)
- `packages/bizsim-pack/scripts/bsim/env.mjs` (`skillRootCheck`)
- `tests/cli/setup.e2e.mjs`
