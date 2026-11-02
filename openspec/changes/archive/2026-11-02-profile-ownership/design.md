# Design

## Context

A DSH profile belongs to the user; `dsh plugin` and the in-app Plugin Manager
write it under a lock. `bsim` is a second writer that does not take that lock. In
0.3.x it wrote four rows: a workspace-controller document directory, a default
preset, a locale, and a disabled Trajectory tab. Two of those are user settings
that the Settings UI writes to the same file, and patch `config` is a whole
replacement, so the product and the user overwrite each other. Setup also wrote
the rows before it checked that the pack was installed, so a failed setup left a
half-configured profile. Finally, the only cleanup command was inside the package
that `dsh plugin remove` deletes.

## Goals / Non-Goals

- The profile has one writer for user settings: the user (Settings or editor).
- Setup is ordered: verify profile → verify pack layer → record. No write before
  both checks pass.
- Uninstall removes only the deployment record; a legacy cleanup is explicit.
- Non-goals: a settings page, automatic preset/locale, profile migration,
  session evidence, run state.

## Decisions

1. **Setup records, it does not configure.** The record holds where the
   deployment is (home, profile, workspace, port, pack identity, start command),
   not what the UI should prefer. Removing the four rows is the change; no
   replacement write is added.
2. **Lead preset is selected at session creation.** The client already sends
   `agentPreset: 'lead'` on both session-creating paths, so the preset no longer
   needs a profile default. A user who opens a session outside the cockpit
   chooses the preset in the UI.
3. **Locale and the Trajectory tab are user settings.** The product says in the
   docs how to set them; it does not write them. A user preference wins without
   a product WARN.
4. **Legacy cleanup is opt-in.** `--legacy-rows` removes the four 0.3.x rows
   only when their block text still equals what 0.3.x wrote; an edited row is
   named and kept. The default uninstall touches no profile file.
5. **Preflight before any write.** The pack must already be in
   `dsh.profile.bundles` and resolvable on disk; the record is the only write
   after that. A failed setup leaves no row and no record.

## Alternatives

- **Keep dedicated/shared but fix the WARN.** Rejected: the ownership evidence
  (profile name, empty patch) is still a guess, and the repair loop stays
  unfixable while the product writes a user-owned field.
- **Move the four rows into the bundle patch.** Rejected: a bundle patch applies
  to every profile that selects the bundle, so it would set a global default
  preset/locale on a shared `web` profile — the exact hijack D65 avoided.
- **A `Config.volatile()` settings page.** Rejected for this change: it adds a
  second settings surface and a client form; the host Settings UI already edits
  the profile patch. Revisit if the product needs typed settings.

## Risks / Trade-offs

- A dedicated profile no longer confines DSH's first-use workspace to
  `<home>/workspace-documents`; the first page may show the Host Documents
  workspace before the user picks a project. That is the documented DSH behavior;
  the page asks for the project explicitly.
- A user upgrading from 0.3.x keeps the four rows until they run
  `bsim uninstall --legacy-rows`. The manual and README name that command in the
  upgrade section.
- The Chinese UI default is gone; the docs tell the user to set it, and the
  product's own copy stays Chinese.

## Migration Plan

1. Change setup to preflight and record only; make the old flags fail with the
   host commands.
2. Change uninstall to record-only with `--legacy-rows`.
3. Drop the doctor checks that only made sense with product-written rows.
4. Update the release smoke to run uninstall + remove and assert the profile
   patch is unchanged; update the docs and the generated manual.
