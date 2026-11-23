## ADDED Requirements

### Requirement: Publish failure audit covers receipt containment and read errors

`publishRun` SHALL evaluate `findReceiptContainmentError` before reading receipts via `findPresentReceipt`, and SHALL route receipt containment or read failures through `fail` so `logs/checks.md` records a `publish | FAIL` row.

#### Scenario: present.jsonl is EISDIR or an escaping symlink during publishRun

- **WHEN** `publishRun` runs on a closed unpublished run whose `logs/present.jsonl` is a directory or symlink escaping the case root
- **THEN** `publishRun` throws a refusal naming the receipt error and appends a `publish | FAIL` row to `logs/checks.md`
