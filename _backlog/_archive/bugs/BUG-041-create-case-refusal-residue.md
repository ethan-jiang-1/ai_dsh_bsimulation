---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-041: createCase 拒绝路径留下 run set 残留

## 症状

`POST /bizsim/cases/new` 的两条拒绝路径都会在空 workspace 留下 run-set 残留：

1. **非法 question**：`{workspace: W, question: "two\nlines", ...}` 返回 400，但 `W/runs/`
   已存在，里面有 `.gitignore`；空 workspace 不再“未变化”。
2. **重复 slug**：先成功建 `case-dup`，再用同 slug POST 一次；返回 400 后
   `W/runs/.new-dup.claim` 仍然存在，且内容是当前 host 进程 pid。之后即使把
   `case-dup` 归档/删除，同一个 host 进程里再次创建同 slug 仍会被这个 claim 拒绝。

## 根因

`packages/bizsim-pack/src/cockpit/new-case.mjs` 的 `createCase`：

- 先 `ensureRunsDir(resolved)`（创建 `runs/` 与 `.gitignore`），再把 question 交给
  `initRun` 校验；`initRun` 拒绝时 `finally` 只删空的 run dir 与 claim，**不会**
  删刚刚创建的 `runs/`。
- `fs.mkdirSync(runDir)` 抛 `EEXIST` 且 residue 非空时直接 `throw`，这个 `throw`
  在 `staging`/`finally` 之前，刚刚 `wx` 创建的 `.new-<slug>.claim` 没有清理。

CLI 的 `bsim init` 在 `init-question-prestage` 里已把 question 校验移到
`ensureRunsDir` 之前；这条 host 路由没有跟着改。

## 复现

```sh
node - <<'EOF'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Readable } from 'node:stream';
import { registerCockpitRoutes } from './packages/bizsim-pack/src/cockpit/routes.mjs';
const routes = new Map();
registerCockpitRoutes({ webServer: { register: (r) => { routes.set(r.path, r.handler); return () => {}; } } });
const handler = routes.get('/bizsim/cases/new');
const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-newcase-residue-'));
const bp = fs.readFileSync('tests/fixtures/bp/sample.md', 'utf8');
const body = JSON.stringify({ workspace: ws, question: 'two\nlines', bpText: bp, runType: 'quick_review', slug: 'badq' });
const req = Object.assign(Readable.from([body]), { method: 'POST', url: '/bizsim/cases/new' });
const out = { status: 0, body: '' };
await handler(req, { writeHead: (s) => { out.status = s; }, end: (b) => { out.body = b; } });
console.log(out.status, fs.readdirSync(ws), fs.readdirSync(path.join(ws, 'runs')));
EOF
# 400 [ 'runs' ] [ '.gitignore' ]
```

重复 slug 的 claim 残留：

```sh
node - <<'EOF'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createCase } from './packages/bizsim-pack/src/cockpit/new-case.mjs';
const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-claim-'));
const bpText = fs.readFileSync('tests/fixtures/bp/sample.md', 'utf8');
createCase({ workspace: ws, question: 'Q?', bpText, runType: 'quick_review', slug: 'dup' });
try { createCase({ workspace: ws, question: 'Q?', bpText, runType: 'quick_review', slug: 'dup' }); } catch {}
console.log(fs.readdirSync(path.join(ws, 'runs')).filter((n) => n.endsWith('.claim')));
EOF
# [ '.new-dup.claim' ]
```

## 本该红的检查

`tests/lib/cockpit/new-case.e2e.mjs` 与 `tests/lib/cockpit/cockpit-cases.e2e.mjs` 只测成功创建、
occupied target、非 run source；没有“空 workspace + 非法 question”与“同 slug 第二次
create 后的 claim”。CLI 的同类残留由 `tests/cli/case-creation.e2e.mjs` 覆盖，但那是
`bsim init`，不是这条 host 路由。

## 修好判据

- 永久回归: `tests/lib/cockpit/new-case.e2e.mjs` :: `a refused create leaves a fresh workspace without runs`
  与 `a refused duplicate leaves no claim marker`（两条都要先红后绿）。
- `createCase` 在 `ensureRunsDir` 前校验 question（单行）与非空；或在拒绝路径里
  只清理由本次调用创建且仍为空的 `runs/`。
- claim marker 的创建/清理放进同一个 `try/finally`，覆盖 EEXIST residue 与 staging
  创建失败。
- `pnpm test` / `pnpm verify:fast` 仍绿。

## 修复关联

- 期望 `fix: direct`（host 路由的校验顺序与 cleanup；不改 route 契约）。
- oracle：`openspec/specs/deployment/spec.md` 的
  `A rejected init leaves the workspace unchanged`（CLI 已落地）与
  `The new-case route writes only under the workspace's run set`；host 路由是同一个
  rejection boundary 的第二条消费者。
- 证据（2026-11-14，direct）: `tests/lib/cockpit/new-case.e2e.mjs` :: a refused create leaves a fresh workspace without runs; a refused duplicate leaves no claim marker 先红后绿；`pnpm test` 全lane通过。
