## ADDED Requirements

### Requirement: Archive restore refuses symlinked or non-object sidecar metadata

`readOptionalJson` and `restoreCase` SHALL treat only a missing sidecar (`ENOENT`/`ENOTDIR`) as absent (`null`), SHALL refuse symlinked or non-regular sidecar files, and SHALL reject `null`, array, or scalar JSON sidecars as `invalid archive sidecar` before moving any directory.

#### Scenario: Symlinked or non-object archive sidecar fails closed

- **WHEN** `<archived>.json` is a symlink or contains `null`, `[]`, or a JSON scalar during `bsim restore`
- **THEN** `restoreCase` throws an error matching `/invalid archive sidecar/` and leaves the archived case and sidecar untouched
