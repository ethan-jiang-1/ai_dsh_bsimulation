# Session probes

`preset-mount-probe.mjs` proves one narrow thing: a running Web profile accepts
`session/create` with the named `agentPreset` and returns a session id. It does
not prove persona behavior, skill loading, or tool-face correctness; those need
a model turn or a session-log inspection.

```sh
# start a dev profile (separate port; token is printed)
DSH_HOME="$PWD/runtime/harness-home" pnpm -s dsh --profile bizsim --port 3102 --no-open
# then, with the token from the banner:
node probes/session/preset-mount-probe.mjs --port 3102 --token <token> --preset lead
```

An `agent-preset/invalid` result means the preset declaration or its dependency
rows failed to mount; read the RPC error body first, then `--dump-config`.
