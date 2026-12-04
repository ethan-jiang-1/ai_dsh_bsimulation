---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-523: publishRun presentedFinal accepts any old-case file under migrated_from as FINAL.md evidence

## 症状

当案件经 `adopt` 迁移（存在 `logs/migration.json` 且记录了 `migrated_from`）后，只要原会话日志中同一 `seq` 的 `deliverables/presented` 事件呈现了原案件目录下的任意二级路径文件（例如 `work/scratch.txt`、`basis/BASIS.md`），即使从未呈现 `deliverables/FINAL.md`，`bsim publish`（`publishRun`）仍判定对账通过并将案件状态推进为 `accepted_working_view`。

## 根因

`presentedFinal`（`packages/bizsim-pack/src/lib/publish.mjs`）在 `source = migrationSource(runDir)` 分支中，仅用 `path.dirname(path.dirname(candidate))` 比较 `fs.realpathSync(candidateCase) === fs.realpathSync(source)`，完全未校验 `candidate` 在 `source` 下的相对路径是否为 `deliverables/FINAL.md`（或文件名是否为 `FINAL.md`）。

- Boundary：历史原案件中确实呈现了 `deliverables/FINAL.md`（且与 `logs/present.jsonl` 一致）的已迁移案件仍须允许发布；呈现原案件非 `deliverables/FINAL.md` 的文件必须拒绝。
- Falsification：若 `deliverables/presented` 仅包含 `<migrated_from>/work/scratch.txt` 时 `publishRun` 拒绝发布并写入 `publish | FAIL`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { publishRun } from "./packages/bizsim-pack/src/lib/publish.mjs";
const tmp = fs.mkdtempSync("/tmp/bug523-");
const oldCase = path.join(tmp, "old-ws/runs/case-old");
fs.mkdirSync(path.join(oldCase, "work"), { recursive: true });
const ws = path.join(tmp, "ws");
const r = path.join(ws, "runs/case-new");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.phase = "closed"; st.status = "closed_unpublished"; st.session_id = "session-pub-1";
fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st));
fs.writeFileSync(path.join(r, "deliverables/FINAL.md"), "# FINAL\n");
fs.writeFileSync(path.join(r, "logs/migration.json"), JSON.stringify({ schema: 1, migrated_from: oldCase }));
const fakeHome = path.join(tmp, "home");
const sDir = path.join(fakeHome, "sessions/grp/session-pub-1");
fs.mkdirSync(sDir, { recursive: true });
fs.writeFileSync(path.join(sDir, "session.v4.jsonl"), [
  JSON.stringify({ type: "session/start", data: { id: "session-pub-1", cwd: ws, agentPreset: "lead" } }),
  JSON.stringify({ type: "deliverables/presented", seq: 7, data: { files: [{ path: path.join(oldCase, "work/scratch.txt") }] } }),
].join("\n") + "\n");
fs.writeFileSync(path.join(r, "logs/present.jsonl"), JSON.stringify({
  schema: 1, session_id: "session-pub-1", seq: 7, path: "deliverables/FINAL.md"
}) + "\n");
process.env.DSH_HOME = fakeHome;
try {
  const out = publishRun(r);
  console.log("PUBLISHED WITHOUT PRESENTING FINAL.md:", out.status);
} finally {
  delete process.env.DSH_HOME;
  fs.rmSync(tmp, { recursive: true, force: true });
}
'
```

实测输出：`PUBLISHED WITHOUT PRESENTING FINAL.md: accepted_working_view`。

## 本该红的检查

`tests/` 仅测试了迁移案件正确呈现原 `deliverables/FINAL.md` 的正例，未测试同一迁移目录内其他两级文件（如 `work/scratch.txt`）被误判为 `FINAL.md` 的反例。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
