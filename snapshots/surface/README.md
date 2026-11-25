# snapshots/surface — the assembled model-visible surface

`assembled.json` pins what the model receives from the pack: the preset roster,
each preset's patch text, every skill's `description`, the client inject list,
the resident-prompt byte ledger (`sizes`: patch, catalog, on-demand bodies), and
the clean-install composition (`dsh --profile bizsim --dump-config` row ids).

- **Record**: `node checks/release/profile-smoke.mjs --record-surface`. It packs
  the tree, installs the tarball into a temporary `DSH_HOME`, and reads the
  installed pack plus the real `--dump-config`; never the developer's home.
- **Check**: the same script without the flag (the `pack-install` gate runs it).
  A drift fails the gate with the part that moved (preset/skill/patch/client/
  composition), not a JSON wall.
- **Review**: every re-record is a human diff review. The surface is the
  assembled transcript analogue we can produce keylessly; a recorded model turn
  is `recorded-turn-baseline`, blocked on a signed-in model.
- **Never** edit this file by hand. `tests/contracts/surface.spec.mjs` compares
  the pack half with the repo source on every `pnpm test`; the composition half
  is checked by the clean install.
