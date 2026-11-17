# Spec Delta

## ADDED Requirements

### Requirement: A fresh home inherits the user environment credentials

When the BizSim profile boots, the pack SHALL resolve each credential reference
the current home does not already resolve, from the user environment's
credentials document (`$BSIM_CREDENTIALS_HOME`, defaulting to the OS home's
`.dsh`). Each missing reference SHALL be read through the host's own credential
provider and written once into the current home through the credential seam
before the client renders its first screen. The source document SHALL NOT be
modified, and no credential value SHALL appear in a log, an error message, or a
return value. Sign-in records SHALL NOT be copied.

#### Scenario: A fresh home learns the user environment references

- **WHEN** the profile boots on a DSH home whose store resolves none of the
  source's references, and the source home stores `DEEPSEEK_API_KEY`
- **THEN** the reference resolves from the fresh home's managed store, and the
  Web client renders no "Add API key" onboarding step

#### Scenario: The user's own home

- **WHEN** the boot home is the source home (the same home shares credentials
  across profiles)
- **THEN** no copy happens and the store is unchanged

#### Scenario: An already resolved reference

- **WHEN** a reference already resolves from the managed store, the launch
  environment, or either `.env`
- **THEN** it is not overwritten, so an explicit `DEEPSEEK_API_KEY=… dsh` wins

#### Scenario: Sign-in records

- **WHEN** the source store also holds `records` (account grants, OAuth tokens)
- **THEN** no record is copied into the current home

#### Scenario: Boundaries that must not block a boot

- **WHEN** inheritance is switched off, the source document is absent or readable
  beyond its owner, the host provides no credential seam, or the seam refuses the
  write
- **THEN** the boot continues, the store is unchanged, and the condition is
  named once in the host log without a value
