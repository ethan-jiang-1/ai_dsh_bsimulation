---
status: 已修
opened: 2026-11-14
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-054: doctor --json 报告 setup 端口而不是实际检查端口

## 症状

`bsim doctor --json` 的 `port` 字段总是 `setup?.port ?? DEFAULT_PORT`，不反映这次
实际检查的端口：

```text
status 1
json port 3132
port check { id: 'port', ok: true, detail: '59999 is free' }
```

`--no-port` 时 JSON 仍报告 3132。脚本消费者会把“被检查的端口”读错。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs:306`：

```js
const payload = { home, profile, pack: installedVersion, casesRoot,
  port: setup?.port ?? DEFAULT_PORT, checks, ok: errors.length === 0 };
```

`port` 检查在 :290-300 使用 `flags.port`/`setup.port` 并可能跳过，但 JSON 不读这个
effective 值。

## 复现

```sh
node packages/bizsim-pack/scripts/bsim/cli.mjs doctor \
  --home <tmp>/home --profile bizsim --workspace <tmp>/ws --port 59999 --json
# port: 3132; checks.port.detail: "59999 is free"
```

## 本该红的检查

doctor 测试断言 checks 行，没有断言 JSON `port` 与 `--port`/`--no-port` 一致。

## 修好判据

- 永久回归: `tests/cli/doctor.e2e.mjs` ::
  `doctor --json reports the port it checked`（`--port 59999` → 59999；
  `--no-port` → null/`skipped`，与 checks 一致）。
- JSON payload 使用 effective port（或 `null`/`'skipped'`），不要在 reporting 时
  回退到 setup 默认值。

## 修复关联

- 期望 `fix: direct`（doctor payload）。
- oracle：`--json` 应报告实际检查对象；与 `doctor` 的 check row 一致。
- 证据（2026-11-14，direct）: `tests/cli/doctor.e2e.mjs` :: doctor --json reports the port it checked 先红后绿；`pnpm test` 全lane通过。
