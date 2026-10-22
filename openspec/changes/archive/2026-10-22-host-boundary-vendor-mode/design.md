# Design

## Context

`docs/decisions.md` D1 pins DSH as a git submodule. `vendor/MANIFEST.json`
records the tag, URL, commit, and init command; `checkVendor` enforces that the
gitlink commit equals the manifest commit. The P0 blueprint contained two
unresolved vendor strategies, and the scaffold copied the losing one into the
`host-boundary` spec, the OpenSpec project context, the package description, and
the tools README. The code, the manifest, and D1 agree; the prose does not.

## Goals / Non-Goals

- Goal: one authority statement for the vendor mode, matching the gate and D1.
- Goal: a cheap tripwire so the rejected wording cannot silently return.
- Non-goal: changing the vendor gate, the pin, or the submodule.
- Non-goal: implementing `tools/sync-vendor.mjs` or a vendor upgrade.

## Decisions

1. **The submodule is authoritative.** D1 and `checkVendor` already implement it;
   the spec is the outlier. Correct the text, not the code.
2. **`vendor/MANIFEST.json` is the single pin record.** The spec cites the
   manifest instead of repeating a commit hash, so a vendor upgrade touches one
   home.
3. **The tripwire is a contract test, not a new L0 gate.** It checks document
   invariants, not repository structure; `pnpm test` already runs the contract
   suite and `checks/README.md` warns against decorative gates.

## Alternatives

- **Revert to a tracked copy** (the blueprint's other branch): rejected. D1 chose
  the submodule, the gate enforces it, and a tracked copy is 127–147 MB.
- **Edit the spec without a change**: rejected. `openspec/specs/` is authority;
  a silent edit loses the why.
- **Parse specs semantically**: rejected. Exact stale phrases in four named
  carriers are enough and stay readable.

## Risks / Trade-offs

- A phrase tripwire can false-positive if legitimate prose quotes the rejected
  design. Mitigation: only the four authority carriers are scanned, and the
  rejected design is discussed in `_backlog`, not in authority.
- The spec no longer promises offline files. It promises the real developer
  experience: a gitlink plus an init command.

## Migration Plan

None. `openspec archive` merges the delta into the current spec; no run data or
runtime state is touched.
