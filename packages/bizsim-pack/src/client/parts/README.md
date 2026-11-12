# client parts — source for the generated bundle

Read one part; do not edit `../client.js` (it is generated). After a part edit,
run `pnpm build:client`; `tests/contracts/client-parts.test.mjs` fails when the
generated file is stale.

| Part | Owns |
|---|---|
| `00-head.js` | loader wrapper, constants, section map |
| `10-dictionaries-zh.js` | Chinese dictionary |
| `11-dictionaries-en.js` | English dictionary |
| `20-style.js` | style tokens and markdown/format helpers |
| `30-store.js` | one projection store, fetch/poll/subscription hooks |
| `31-cases.js` | cases list normalization and readiness rows |
| `31-settings-store.js` | run-settings cache, save/subscribe hooks, locale patch and handoff |
| `32-primitives.js` | Tag/Meter/Section/Row/StateBox/AskOptions |
| `33-shell.js` | shell tokens/CSS, `CockpitShell`, surface style injection |
| `40-helpers.js` | time, ask fold, tone, brand marks |
| `50-surfaces-brief.js` | Brief + Decision documents |
| `51-surfaces-cases.js` | Cases list + case card |
| `52-surfaces-actions.js` | open/choose/create case actions |
| `53-surfaces-process.js` | Process tab + process document |
| `54-surfaces-settings.js` | Run settings page + composer entry |
| `60-registration.js` | slot registration and public exports |
