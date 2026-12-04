---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
---

# BUG-493: bsim args parser rejects '--' prefixed flag values and --help in argv hijacks flag values

## 症状

通过 `bsim` CLI 传入以 `--` 开头的合法文本值（如 `bsim feedback <run> --text "--foo"`）直接失败退出（exit 2: `bsim: missing --text <value>`）；传入 `bsim feedback <run> --text "--help"` 则劫持命令直接打印帮助文本并退出 0，根本不写入反馈。

## 根因

1. `scripts/bsim/args.mjs` 判定 `!next.startsWith('--')` 才视为旗标参数值，无法区分未知长参数与恰好以 `--` 开头的合法文本/笔记值；
2. `scripts/bsim/cli.mjs` 使用全局扫描 `raw.includes('--help')`，把旗标值内的 `"--help"` 误判为命令行求帮助选项。

- Boundary：独立的 `bsim --help` / `bsim <cmd> --help` 求助行为和缺少 `--text` 后无值报错保持不变。
- Falsification：若 `bsim feedback <run> --text "--help"` 与 `--text "--foo"` 均能成功将完整文本写入 `FEEDBACK.md` 而不触发 help 或 missing 错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
const tmp = fs.mkdtempSync("/tmp/cli-args-");
const r = path.join(tmp, "ws/runs/case-c");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const cli = "./packages/bizsim-pack/scripts/bsim/cli.mjs";
console.log("--foo:", spawnSync("node", [cli, "feedback", r, "--text", "--foo"], { encoding: "utf8" }));
console.log("--help:", spawnSync("node", [cli, "feedback", r, "--text", "--help"], { encoding: "utf8" }).stdout.slice(0, 80));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测：`--foo` 退出码 2 (`missing --text <value>`)；`--help` 退出码 0 并打印 `bsim — BizSim run CLI Usage:`。

## 本该红的检查

`tests/cli/` 未测试以 `--` 开头或字面为 `--help` 的自由文本参数值。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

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
