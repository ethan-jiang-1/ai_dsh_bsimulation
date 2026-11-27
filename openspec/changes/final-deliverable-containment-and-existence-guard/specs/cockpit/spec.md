## ADDED Requirements

### Requirement: FinalLink omits missing and symlink-blocked FINAL deliverables from native preview

`FinalLink` and `EvidenceFooter` SHALL render the `FINAL` link and dispatch `deliverables/FINAL.md` to `openDocument` only when `p.final.exists === true`; symlink-blocked or absent `FINAL.md` files SHALL NOT invoke host `openResource`.

#### Scenario: Symlinked deliverables never reach openResource

- **WHEN** `buildProjection` detects a symlinked `deliverables` directory or `deliverables/FINAL.md` escaping the case and sets `p.final.exists = false`
- **THEN** `briefDocument`, `decisionDocument`, `processDocument`, and `briefNotReady` render zero `FinalLink` anchors and never pass `deliverables/FINAL.md` to `openDocument` or `openResource`

#### Scenario: not_ready case without FINAL omits dead FINAL link

- **WHEN** a `not_ready` case has `p.final.exists = false`
- **THEN** `briefNotReady` and `ProcessTab` omit `FinalLink` instead of opening a missing-file error pane
