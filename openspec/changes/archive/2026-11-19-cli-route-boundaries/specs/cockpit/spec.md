## ADDED Requirements

### Requirement: The FINAL read route serves a regular file inside the case

The host SHALL serve `/bizsim/final?run=<run>` as a read-only GET. It SHALL answer 405 for
any other method, and it SHALL serve `deliverables/FINAL.md` only when it is a regular file
inside the case: a symlink, a directory, or a special file SHALL be refused with a readable
code rather than read or followed.

#### Scenario: A normal FINAL

- **WHEN** the case holds a regular `deliverables/FINAL.md` and a GET arrives
- **THEN** the route answers 200 with the markdown body

#### Scenario: A symlinked FINAL

- **WHEN** `deliverables/FINAL.md` is a symlink to a file outside the case
- **THEN** the route refuses without reading the target and the outside content is not served

#### Scenario: A non-GET method

- **WHEN** the route receives POST or HEAD
- **THEN** it answers 405 and serves no body
