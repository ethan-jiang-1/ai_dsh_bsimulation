## ADDED Requirements

### Requirement: Doctor reports a profile without a Web surface

`bsim doctor` SHALL verify that the selected profile's `dsh.profile.bundles`
contains `@deepseek-ai/dsh-web-app`, and SHALL report a named `web-surface`
failure when it does not. A profile that carries the pack but no Web bundle
cannot show the product: the host starts headless and the BizSim panel never
mounts. The check SHALL be read-only, like every other doctor check.

#### Scenario: A base-only profile fails

- **WHEN** the profile selects `dsh-bizsim-pack` and `@deepseek-ai/dsh-base` but
  not `@deepseek-ai/dsh-web-app`
- **THEN** doctor exits non-zero and names `web-surface`, saying `bsim start`
  cannot open the Web surface

#### Scenario: A web profile passes

- **WHEN** the profile selects `@deepseek-ai/dsh-web-app`
- **THEN** the `web-surface` check passes and doctor's other checks are unchanged

### Requirement: Setup refuses to replace a directory that is not a profile

`bsim setup` SHALL NOT create a profile over an existing non-empty directory that
has no `package.json`. The host's `--from-default-profile` replaces the target
directory, so creating over a user's directory would delete files the product
does not own. `bsim setup` SHALL refuse before calling the host, naming the
directory and the two remedies (move it, or choose another `--profile`), and
SHALL leave every file in place. An absent or empty directory still creates a
profile.

#### Scenario: A non-profile directory is refused

- **WHEN** `profiles/<name>/` exists with files but no `package.json`
- **THEN** `bsim setup` exits non-zero, names the directory, and the files are
  unchanged

#### Scenario: An empty directory is created into

- **WHEN** `profiles/<name>/` exists and is empty
- **THEN** setup creates the web profile there instead of refusing
