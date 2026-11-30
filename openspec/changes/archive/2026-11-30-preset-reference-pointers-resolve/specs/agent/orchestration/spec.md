## ADDED Requirements

### Requirement: Prompt-named reference files resolve for the phase that reads them

Every `reference/...` file named by a shipped preset prompt, Lead skill, or scaffold manual SHALL exist in the shipped run templates `bsim init` copies into every case. The Lead persona, the only preset that runs before a case exists, SHALL pair every run-relative `reference/...` mention with an explicit post-case declaration and a pre-case fallback naming its in-skill source.

#### Scenario: The Lead's COMMUNICATION pointer resolves post-case and falls back at H0

- **WHEN** the Lead persona names a run-relative reference file such as `reference/COMMUNICATION.md`
- **THEN** the same sentence declares it as the run's file for after the case exists and names the pre-case fallback (the `start` skill's H0 card skeleton), and the named file exists in the shipped run templates

#### Scenario: Worker personas, Lead skills, and scaffold manuals name only run-shipped reference files

- **WHEN** the four worker personas, the Lead skills, and the scaffold manuals name a `reference/...` file
- **THEN** each named file exists in the shipped run templates the init command copies into every case
