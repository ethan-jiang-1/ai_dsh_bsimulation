## MODIFIED Requirements

### Requirement: A fresh home inherits the user environment references

When the BizSim profile boots, the pack SHALL resolve each credential reference the
current home does not already resolve, from the user environment's credentials document
(`$BSIM_CREDENTIALS_HOME`, defaulting to the OS home's `.dsh`), and write it once into the
current home through the credential seam before the first screen. The copy SHALL be
one-way: the source document is read, never modified. A reference whose name the source
writes as a quoted YAML key SHALL resolve like a bare one.

#### Scenario: A fresh home learns the user environment references

- **WHEN** the profile boots on a DSH home whose store resolves none of the
  source's references, and the source home stores `DEEPSEEK_API_KEY`
- **THEN** the reference resolves from the fresh home's managed store, and the
  Web client renders no "Add API key" onboarding step

#### Scenario: Quoted keys in the source

- **WHEN** the source document writes `"DEEPSEEK_API_KEY"` or `'OPENROUTER_API_KEY'`
  as a quoted key under `refs:`
- **THEN** the reference is inherited like a bare key

#### Scenario: The user's own home

- **WHEN** the boot home is the source home (one home shares credentials across
  profiles)
- **THEN** no copy happens and the store is unchanged
