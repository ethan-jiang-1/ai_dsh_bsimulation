# Design: pack-zero-choice-lead-preset

## Context

- Checked rejected: `R-001`, `R-003`, `R-004`, `R-005`, `R-013`, `R-038`, `R-049`
- Supersedes: `R-005`

Touched plane: deterministic software composition plane (`packages/bizsim-pack/cordis.patch.yml` + `package.json` peers). Zero edits to `vendor/dsh/` (`R-001`) and zero client UI reimplementation (`R-038`).

Real upstream `vendor/dsh` seams verified:
- `vendor/dsh/packages/bundle/web-app/cordis.patch.yml:591-594` defines `- id: agent-preset-registry` (`name: '@deepseek-ai/dsh-agent-preset-registry'`, `config: { default: standard }`).
- `vendor/dsh/packages/bundle/web-app/cordis.patch.yml:423-424` defines `- id: ui-agent-preset` (`name: '@deepseek-ai/dsh-client-ui-agent-preset'`).
- `vendor/dsh/packages/preset/agent-preset-registry/src/index.ts:54-76` defines `AgentPresetRegistry.Config` with `default` (required) and `selectedDefault` (volatile), where `defaultId` resolves `this.config.selectedDefault.get() ?? this.config.default`.
- Patch composition merges entries in order: `base -> web-app -> bizsim-pack -> user profile cordis.patch.yml`, while Settings UI writes `selectedDefault` above `default`.

## Goals / Non-Goals

- Goals:
  - Set `agent-preset-registry` `config.default: lead` at the bundle composition base so new `bizsim` sessions launch directly in `BizSim Lead`.
  - Disable `ui-agent-preset` (`disabled: true`) in `cordis.patch.yml` so ordinary business users never see 9 mixed host/subagent presets.
  - Narrow `R-005` via `R-059` (`Supersedes: R-005`) while preserving all host-home/port/profile-patch protections.
- Non-Goals:
  - No custom client preset dropdown (`R-038`).
  - No `QuickstartDock` non-`lead` banner (preserves 4-guard isolation and pure platform scope).
  - No removal of internal subagent presets or host coding presets.

## Decisions

1. **Mount `agent-preset-registry` & `ui-agent-preset` in `packages/bizsim-pack/cordis.patch.yml`**:
   - Follows the exact `- id:` wholesale replacement pattern established by `- id: locale` (`preference: zh`) and `- id: ui-chat` (`transcriptView: compact`).
   - Mirrors `@deepseek-ai/dsh-agent-preset-registry` (`>=0.2.1-rc.5`) in `packages/bizsim-pack/package.json#peerDependencies` and root `package.json#devDependencies` to satisfy `checks/gates/pack.mjs`.
   - `ui-agent-preset` needs no peer import because BizSim only declares `{ id: ui-agent-preset, disabled: true }` (no `name:` field on `- id:` chrome suppressions).
2. **Swap sentinel in `tests/checks/gates/framework.test.mjs`**:
   - Line 35 currently uses `@deepseek-ai/dsh-agent-preset-registry` as a negative "unmounted peer" fixture; once mounted in `cordis.patch.yml`, switch that test fixture to `@deepseek-ai/dsh-tool-terminal` (verified unmounted across `cordis.patch.yml` and `presets/`).

## Alternatives

- **Custom 2-choice client preset selector** (`lead` / `standard`): Rejected under `R-038` (adds ~200 lines of client shadow chrome when BizSim only has 1 user role).
- **Hiding `ui-agent-preset` without setting `default: lead`**: Rejected because new users would be stranded in `standard` coding assistant with no way to switch.
- Promote to openspec/rejected/: yes (platform: replace R-005 with R-059 keeping polite-guest invariants while permitting overridable bundle `agent-preset-registry.config.default: lead`)

## Risks / Trade-offs

- If upstream `@deepseek-ai/dsh-agent-preset-registry` renames `default` or adds a required field in `AgentPresetRegistry.Config`, the wholesale `- id: agent-preset-registry` patch could drop fields silently. Mitigation: new contract test in `tests/contracts/` (`agent-preset-default`) imports real upstream `AgentPresetRegistry.Config` and asserts exact `['default', 'selectedDefault']` keys (`R-007`).

## Migration Plan

- Existing user profiles that wrote their own `agent-preset-registry` or `ui-agent-preset` patch rows or Settings `selectedDefault` continue to override the bundle base cleanly.
- `bsim uninstall --legacy-rows` only clears legacy pre-0.4 rows and keeps `cordis.patch.yml` overrides intact; `profile-smoke` / `setup-doctor-boundaries` continue verifying zero `default: lead` in user profile patches.
