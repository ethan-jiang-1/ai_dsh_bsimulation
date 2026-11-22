# Spec Delta — host-boundary

## ADDED Requirements

### Requirement: A present event serves every readable case

For one `deliverables/presented` event, the host half SHALL append one receipt per
case it can write, and a case that refuses the append SHALL NOT cost the other
cases their receipt. The refusal SHALL be reported (a log line naming the path and
the error) and SHALL NOT be thrown into the session.

#### Scenario: One read-only case among several

- **WHEN** a present event names files in a read-only case and a writable case
- **THEN** the writable case gains its receipt and the refusal is reported

#### Scenario: Every case readable

- **WHEN** every presented file belongs to a writable case
- **THEN** each case gains exactly one receipt
