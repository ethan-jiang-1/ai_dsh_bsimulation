## ADDED Requirements

### Requirement: Profile Cordis config customizes the default BizSim workspace directory name

`packages/bizsim-pack/cordis.patch.yml` SHALL declare `config.defaultWorkspace.directoryName: default-bsim-workspace` on `bizsim-hitl-answerer`, and host bootstrap, `GET /bizsim/workspace`, and `POST /bizsim/workspace/default` SHALL resolve the leaf name from `config.defaultWorkspace.directoryName`, then `BSIM_DEFAULT_WORKSPACE_DIR`, then `default-bsim-workspace`. Invalid leaf names (`.`, `..`, path separators, NUL, or `default-workspace`) SHALL fail closed.

#### Scenario: Profile config overrides default workspace leaf name across bootstrap and routes

- **WHEN** `bizsim-hitl-answerer` receives `config.defaultWorkspace.directoryName: 'acme-bsim-workspace'`
- **THEN** fresh-home bootstrap registers `<Documents>/deepseek-harness/acme-bsim-workspace`, `GET /bizsim/workspace` returns `defaultWorkspaceName: 'acme-bsim-workspace'`, and `POST /bizsim/workspace/default` creates or reuses `acme-bsim-workspace`

#### Scenario: Invalid or reserved leaf directory name fails closed

- **WHEN** `directoryName` or `BSIM_DEFAULT_WORKSPACE_DIR` is `'../escape'`, `'a/b'`, or `'default-workspace'`
- **THEN** `resolveDefaultWorkspaceDirName` throws `invalid-default-workspace-name` and `POST /bizsim/workspace/default` answers `400` without creating any directory
