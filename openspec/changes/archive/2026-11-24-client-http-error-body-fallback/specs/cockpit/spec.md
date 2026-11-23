## ADDED Requirements

### Requirement: Client case actions fall back to HTTP status on non-JSON error responses

`openCase` and `createNewCase` SHALL catch `response.json()` rejections on non-OK HTTP responses and reject with `HTTP <status>` when no JSON `error` field is available, while preserving `body.error` when a JSON error object is returned.

#### Scenario: Non-JSON HTTP 502 error response yields HTTP 502 instead of SyntaxError

- **WHEN** `/bizsim/cases/new` or `/bizsim/session/enter` responds with `ok: false, status: 502` and `response.json()` rejects with a `SyntaxError`
- **THEN** `createNewCase` and `openCase` reject with an `Error` whose message matches `/HTTP 502/`
- **AND** JSON error bodies containing `{ error: "..." }` continue to reject with `body.error`
