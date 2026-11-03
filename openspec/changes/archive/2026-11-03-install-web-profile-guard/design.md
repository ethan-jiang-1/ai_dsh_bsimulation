# Design

## Context

Two commands make the same judgement and disagree about it.

`bsim setup` creates the profile when `profiles/<p>/package.json` is missing, by
calling `dsh --from-default-profile web`, and the host **replaces** the target
directory. If the directory exists without that file, the call deletes whatever
is in it. `bsim setup`'s own guard (`@deepseek-ai/dsh-web-app` present) runs
afterwards, so it only protects the profile it just created.

`bsim doctor` reads the same profile manifest and reports `profile`,
`profile-bundles`, `pack-selected` and `pack-dependency`. A profile initialised
by `dsh plugin add` before it existed is created with `@deepseek-ai/dsh-base`
only; every one of those checks passes, and `bsim start` launches a host with no
Web surface.

The pack's contract already says the profile must be a Web profile
(`68-distribution`, the App surface row) and the honest failure is visible in
`bsim start`. Neither command enforces it.

## Goals / Non-Goals

- Goal: one judgement, checked in both commands, with a named failure.
- Goal: the refusal happens before the host call, so no file is replaced.
- Non-goal: repairing a base-only profile automatically. The bundle roster is the
  user's composition; doctor's job is to name the defect, not to edit it.
- Non-goal: changing the host's `dsh plugin add` auto-init behaviour.

## Decisions

- **Refuse a non-empty directory, allow an empty one.** An empty directory has
  nothing to lose and the host's replace is harmless; refusing it would break a
  legitimate `mkdir -p profiles/<p>` workflow. The condition is "exists and has
  entries and no package.json".
- **`web-surface` is a doctor error, not a warning.** A warning would leave exit
  code 0, and the user's next step (`bsim start`) fails invisibly. Doctor already
  distinguishes error from warning; this one is an error.
- **Two requirements, one change.** They are the same judgement at the two
  boundaries that apply it; splitting them would let the pair drift again, which
  is the defect.

## Alternatives

- *Make `bsim start` refuse a non-web profile instead of doctor.* Rejected as the
  primary guard: start is the last moment, and doctor is the command a user runs
  when something looks wrong. `start` may add the same check later; it does not
  replace this one.
- *Create the profile only through the in-app installer.* Rejected: `bsim setup`
  must keep working for a user who already has the pack in a profile.
- *Refuse any existing directory, including an empty one.* Rejected: it breaks
  `mkdir -p` habits for no safety gain.

## Risks / Trade-offs

- A user who deliberately keeps a base-only profile now sees doctor fail. That is
  the intended signal: the product cannot show a page in that profile.
- The directory check uses `readdirSync` and tolerates an unreadable directory by
  treating it as empty; an unreadable profile dir then falls through to the host
  call, which fails loudly on its own. Acceptable because the alternative
  (throwing on EACCES) would report the wrong cause.

## Migration Plan

No data migration. An existing profile with `package.json` takes the unchanged
path; a clean home creates as before. The only behaviour change is the two
refusals.
