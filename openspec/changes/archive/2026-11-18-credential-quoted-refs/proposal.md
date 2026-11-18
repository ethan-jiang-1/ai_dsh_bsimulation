# Proposal: credential-quoted-refs

## Why

The inheritance scan proposes candidate names from the source document's `refs:` section,
and the host provider is then asked to resolve each one. The scan reads only bare keys
(`^ {2}[A-Za-z_][A-Za-z0-9_]*:`), so a YAML-legal quoted key — `"DEEPSEEK_API_KEY":`,
`'OPENROUTER_API_KEY':` — is invisible: the provider resolves both, but the boot copies
neither and the Web client keeps showing "Add API key" in an empty home. A quoted `refs:`
key is missed the same way.

Card: [`BUG-148`](../../../_backlog/bugs/BUG-148-credential-inherit-quoted-refs.md).

## 可观察断言

- 入口: `inheritCredentials`/`installCredentialInheritance` on a home pair with the real
  `credentials-local` provider, and `pnpm test:spec`.
- 看到: quoted keys under `refs:` (and a quoted `refs:` key) are inherited; a fresh home
  resolves them from its own store.
- 反例: restore the bare-key pattern; the named regression goes red.

## What Changes

- `packages/bizsim-pack/src/host/credentials.mjs`: `refsSectionNames` accepts quoted keys
  and a quoted `refs:` key, unquoting the captured name.
- One regression in `tests/lib/host/host-credentials.spec.mjs`.
- 明确不做：changing the host parser (the source is still read by DSH's provider), the
  missing-only rule, the records boundary, or the one-way copy.

## Capabilities

### New Capabilities

- none: it widens a name scan.

### Modified Capabilities

- `deployment`: "A fresh home inherits the user environment references" now says a quoted
  YAML key resolves like a bare one.

## Impact

- Owner files: `packages/bizsim-pack/src/host/credentials.mjs`,
  `tests/lib/host/host-credentials.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (a re-cut).
- Compatibility: bare keys, quoted values, block scalars, `records`, the missing-only rule,
  and the one-way copy are unchanged; only the candidate scan widens.
- Acceptance: the regression red before the change and green after; `pnpm test:spec`,
  `pnpm verify:fast`, `prove-red` for the card.

## Decomposition

- source_issue: `BUG-148-credential-inherit-quoted-refs`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one name pattern in one scanner.
- not_split_because: the quoted-key and quoted-section cases are one YAML-key rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `refsSectionNames`
- seam: protocol
- bounded question: Which keys in a YAML `refs:` section name a credential?
- adjacent contracts: the host provider's read, the missing-only rule, the records boundary.
- evidence seam: the real-provider home pair with quoted keys.
- not in scope: the parser, the copy direction, or the boundary rules.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `refsSectionNames` in `packages/bizsim-pack/src/host/credentials.mjs`
- discovery entry: a fresh-home boot and `pnpm test:spec`
- earliest capture layer: the candidate scan
