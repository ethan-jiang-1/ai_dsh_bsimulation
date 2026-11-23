## ADDED Requirements

### Requirement: Formula calculation accepts only finite numbers and non-empty numeric strings

`computeMetric` SHALL reject non-object `values` and any parameter whose value is not a finite number or non-empty finite numeric string, throwing `not numeric` for `null`, empty/whitespace strings, booleans, arrays, and objects instead of coercing them.

#### Scenario: Null, blank, boolean, and array parameters throw not numeric

- **WHEN** `computeMetric` receives `null`, `""`, `"   "`, `true`, `false`, `[]`, or `{}` as a parameter value
- **THEN** it throws an error matching `/not numeric/` rather than computing with coerced `0` or `1`
- **AND** valid numbers including `0` and numeric strings such as `"10"` and `"0"` continue to compute accurately
