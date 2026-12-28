## REMOVED Requirements

### Requirement: v8 runs keep phase-aware structure without brief artifacts

**Reason**: `SUPPORTED_SCHEMA_MIN` advances from `7` to `11` under `T-028` Pre-MVP sliding-window retirement; `v8` is retired below the supported window.
**Migration**: Runs below `v11` fail closed on compatibility gates and mutators and remain read-only `incompatible`; active historical cases sit on `v11..v14`.

### Requirement: v8 runs keep their frame and on-demand artifact boundaries

**Reason**: `SUPPORTED_SCHEMA_MIN` advances from `7` to `11` under `T-028` Pre-MVP sliding-window retirement; `v8` is retired below the supported window.
**Migration**: Runs below `v11` fail closed on compatibility gates and mutators and remain read-only `incompatible`; start a fresh run from the original BP when upgrading past the window.

### Requirement: v7 runs keep their 19-file structure gate and root shims

**Reason**: `SUPPORTED_SCHEMA_MIN` advances from `7` to `11` under `T-028` Pre-MVP sliding-window retirement; `v7` is retired below the supported window.
**Migration**: Frozen `v7` bundles remain read-only `incompatible` without in-place mutation (`R-028`); active runs use `v11..v14`.

### Requirement: v8 runs keep the twelve-section FINAL contract

**Reason**: `SUPPORTED_SCHEMA_MIN` advances from `7` to `11` under `T-028` Pre-MVP sliding-window retirement; `v8` is retired below the supported window.
**Migration**: Retired `v8` bundles stay read-only `incompatible` with readable `FINAL.md` and zero disk mutation.
