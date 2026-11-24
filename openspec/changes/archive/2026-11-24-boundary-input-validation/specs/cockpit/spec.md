## ADDED Requirements

### Requirement: A settings POST is validated before it is normalized

`POST /bizsim/run-settings` SHALL refuse an unknown `pace`/`evidence`/`output` value or an unsupported settings version with a named field, and SHALL leave the stored file unchanged. Legal values SHALL keep their previous behavior.

#### Scenario: An unknown pace

- **WHEN** the body carries `pace: "warp"`
- **THEN** the route answers 400 naming `pace` and the file is unchanged
