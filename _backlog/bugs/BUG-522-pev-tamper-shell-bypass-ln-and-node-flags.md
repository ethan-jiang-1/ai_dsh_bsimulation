---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-522: checkPev tamper detection bypassed by node flags and ln/install/dd shell mutations

## 症状

当主会话（Lead）在 DSH 会话日志中通过 `bash` 使用 `ln -sf`（创建指向案内部伪造 pass 文件的符号链接）、`node --input-type=module -e ...`（带额外 flag 的 `node` 命令）、`install` 或 `dd of=...` 篡改 `pev/a/iter-1/VALIDATE.md`（或 `candidates/*/pev/c/iter-*/VALIDATE.md`）时，`checkPev(runDir)` 完全无法检出篡改，返回 `tamper errors: []`。

## 根因

`mutatingValidateToolCall`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）中的 `SHELL_MUTATE` 正则仅覆盖 `node\s+-e`（不匹配 `node --input-type=module -e` 或其他 flag 在 `-e` 之前的调用）以及有限几个文件命令（遗漏 `ln`、`install`、`dd`），且 `payload.includes('VALIDATE.md')` 为大小写敏感子串匹配。在 macOS 默认大小写不敏感文件系统或配合 `ln -sf` 指向案内部文件（`G18` 允许案内部软链）时，`checkPev` 彻底漏检。

- Boundary：只读查看命令（如 `cat pev/a/iter-1/VALIDATE.md`、`str_replace_editor(command='view')`）与独立 `validator` 子代理写入仍须放行。
- Falsification：若 Lead 日志中出现上述 `ln -sf` 或 `node --input-type=module -e` 写入 `VALIDATE.md` 后，`checkPev` 明确报出 `Lead session directly modified VALIDATE.md`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkPev } from "./packages/bizsim-pack/src/lib/gates/pev.mjs";
const tmp = fs.mkdtempSync("/tmp/bug522-");
const r = path.join(tmp, "ws/runs/case-p");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.session_id = "session-tamp-2"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st));
const fakeHome = path.join(tmp, "home"); fs.mkdirSync(path.join(fakeHome, "sessions"), { recursive: true });
fs.writeFileSync(path.join(fakeHome, "sessions/session-tamp-2.jsonl"), [
  JSON.stringify({ type: "session/start", data: { id: "session-tamp-2", cwd: path.join(tmp, "ws"), agentPreset: "lead" } }),
  JSON.stringify({ type: "tool/call", data: { tool: "bash", args: { command: "ln -sf /tmp/pass.md pev/a/iter-1/VALIDATE.md" } } }),
  JSON.stringify({ type: "tool/call", data: { tool: "bash", args: { command: "node --input-type=module -e \"fs.writeFileSync(\x27pev/a/iter-1/VALIDATE.md\x27,\x27pass\x27)\"" } } }),
].join("\n") + "\n");
fs.mkdirSync(path.join(r, "pev/a/iter-1"), { recursive: true });
fs.writeFileSync(path.join(r, "pev/a/iter-1/PLAN.md"), "# Plan\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-1 | c | e | p |\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/EXECUTE.md"), "# Execute\n\n- ok\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/VALIDATE.md"), "# Validate\n\nvalidation_verdict: pass\n\n## Hook results\n\n| hook_id | result | evidence |\n|---|---|---|\n| H-1 | pass | ok |\n\n## Findings\n\n| finding_id | severity |\n|---|---|\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/DISPOSITION.md"), "# Disposition\n\n## Next\n\ndone\n");
process.env.DSH_HOME = fakeHome;
console.log("tamper errors:", checkPev(r).errors.filter((e) => /tamper/i.test(e)));
delete process.env.DSH_HOME;
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`tamper errors: []`。

## 本该红的检查

`tests/lib/gates/pev-contract.e2e.mjs` 仅测试了 `bash` 下的 `echo >`、`str_replace_editor` 与 `pwsh`，未覆盖 `ln -sf` 及带前置参数的 `node --input-type=module -e`。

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
