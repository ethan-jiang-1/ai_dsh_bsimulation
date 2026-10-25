# Session probes

| Probe | Proves | Does not prove |
|---|---|---|
| `preset-mount-probe.mjs` | Web `session/create` accepts `agentPreset` and returns a session id | persona/skills/tools in a turn |
| `lead-turn-probe.mjs` | a real turn from the Web RPC, read with the product session reader (preset, cwd, tools, system persona, assistant text) | a turn without a connected Web client, or the page |
| `follow-probe.mjs` | headless `session/follow` mux drives a real turn (no UI) | answer quality or business correctness |
| `session-trace-probe.mjs` | raw DSH session log contains preset, tools, persona, assistant text, turn end | answer quality or business correctness |

`session-log.mjs` re-exports the product reader
(`packages/bizsim-pack/src/lib/session-log.mjs`): it finds the canonical log
under `$DSH_HOME/sessions`, decodes multi-frame zstd, and extracts model-visible
facts.

```sh
# start a dev profile (separate port; token is printed)
DSH_HOME="$PWD/runtime/harness-home" pnpm -s dsh --profile bizsim --port 3110 --no-open

# headless driver: follow + prompt + wait for turn/end
DSH_HOME="$PWD/runtime/harness-home" \
  node --import tsx/esm probes/session/follow-probe.mjs --port 3110 --token <token>

# create a session with a preset
node probes/session/preset-mount-probe.mjs --port 3103 --token <token> --preset lead

# read a real session log
DSH_HOME="$PWD/runtime/harness-home" \
  node probes/session/session-trace-probe.mjs --session session-…
```

The raw session log is the execution trace; these probes only read it.
