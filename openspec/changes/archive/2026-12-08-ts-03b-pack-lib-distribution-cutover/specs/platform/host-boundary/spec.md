## MODIFIED Requirements

### Requirement: The host entry satisfies Cordis Loader contract and config validation

`packages/bizsim-pack/src/index.ts` (compiled to `lib/index.js` at `package.json#exports["."]`) SHALL export strictly named runtime values `name` (`bizsim-host`), `Config`, and `apply` with NO default export and NO helper exports, clearing `verify-plugin-entry-exports` debt. Unknown keys or invalid types SHALL fail in Loader before `apply`, while valid config reaches runtime consumers.

#### Scenario: Real Loader rejects misconfiguration and delivers valid config

- **WHEN** the Cordis Loader boots `dsh-bizsim-pack` from either `packages/bizsim-pack/src/index.ts` or compiled `lib/index.js` with an unknown key or wrong-typed `credentials.enabled`, versus valid `defaultWorkspace.directoryName` and `hostLog.logDir`
- **THEN** invalid config fails before `apply`, `unwrapExports` preserves the strict `{ name, Config, apply }` namespace with zero `default`, and valid config reaches workspace bootstrap and host log persistence
