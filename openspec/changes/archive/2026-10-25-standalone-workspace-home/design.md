# Design

## Context

DSH's `workspace-controller` resolves its first-use directory from
`config.documentsDirectory` (or the OS Documents directory) plus the fixed
`deepseek-harness/default-workspace` suffix. A profile can override the row by
id in its `cordis.patch.yml`; the row is inserted by the `web-app` bundle.

`bsim setup` already creates the home, the web profile, the case root, and the
installed pack. It currently leaves `documentsDirectory` unset.

## Goals / Non-Goals

- Goal: the first-use workspace path is under the standalone home.
- Goal: the doctor names a misconfigured or unwritable documents directory.
- Non-goal: registering a case automatically, changing DSH's default for
  profiles created outside setup, or moving an existing workspace.
- Non-goal: a second workspace registry or a copied host service.

## Decisions

- **Patch by row id.** Append a `workspace-controller` row with
  `documentsDirectory: "<home>/workspace-documents"` to the profile's
  `cordis.patch.yml`. Quote the path so spaces and non-ASCII characters work.
- **Do not override a user row.** If the profile patch already names
  `workspace-controller`, setup leaves it alone and reports the existing row;
  doctor validates the configured path only when setup recorded it.
- **Create only the documents root.** Setup creates
  `<home>/workspace-documents`; DSH creates the `deepseek-harness/
  default-workspace` child on first use. Setup does not create a fake
  workspace.
- **Record it.** `setup.json#workspaceDocuments` is the one place doctor and
  later commands read the chosen root. It is config, not case state.
- **Doctor is read-only.** It checks the recorded path (or the default) for
  writability; it does not create or rewrite.
- **Case selection remains explicit.** The first page turn still opens DSH's
  default workspace; the user opens `BSIM_CASES` with the workspace control.
  Setup does not pretend to register a case it has not seen.

## Alternatives

- **Do nothing and document the OS default.** Loses because the standalone home
  would not own the page's first writes; a user would find data outside it.
- **Override an existing user row.** Loses because it silently changes a
  deliberate preference; a doctor warning is honest.
- **Register a case workspace in setup.** Loses because setup has no running
  host and the workspace registry is host state; writing it directly would be a
  second authority.

## Risks / Trade-offs

- [Appending YAML to a profile patch] → Remove the empty `[]` marker first and
  quote the path; if the file has a user row, skip.
- [User already set a different documents directory] → Leave it and report the
  existing value; doctor only checks the recorded setup value.
- [A moved home] → `setup.json` paths become stale; doctor reports the missing
  directory. Re-run setup against the intended home.
- [First-use default is still not the case] → Documented; the case is opened
  with the workspace control, not guessed from the root.

## Migration Plan

No migration. Existing profiles keep their `documentsDirectory`. Re-running
`bsim setup` on an existing profile adds the row only if absent.
