## ADDED Requirements

### Requirement: The cockpit buckets a verdict through the gate vocabulary

The projection's verdict distribution and the process document's verdict counts SHALL classify a verdict through the gate's exported mapping, not a private list.

#### Scenario: A support verdict

- **WHEN** a seat's verdict is `strong_support`
- **THEN** both surfaces count it in the support bucket
