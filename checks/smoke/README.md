# Smoke checks (P1/P6)

Not implemented in P0. Planned:

- `preset-smoke.mjs` — real Web session, per-role mount, persona/skills/tools;
- `release-smoke.mjs` — `npm pack` → clean profile → `dsh plugin add` → session;
- `client-load-smoke.mjs` — P5 client bundle, no loader failures.

Presets mount only on the Web surface; headless bypasses composition. Do not
claim L1 from a headless run.
