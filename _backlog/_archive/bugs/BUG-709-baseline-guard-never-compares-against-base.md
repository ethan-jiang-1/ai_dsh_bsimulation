---
status: 已修
opened: 2026-12-09
severity: P1
fix: gate-ledger-self-proof
family: none
review: agent
reviewed: 2026-12-09
reviewer: subagent:gate-reviewer
review_note: 独立复核 subagent:gate-reviewer 判 PASS-WITH-NOTES，四条发现已修；backlog:prove-red RED -> GREEN（反向补丁令注册入口红测失败，干净树通过）
---

# BUG-709: baseline-guard gate never compares against a base, so every protected baseline is self-signable

## 症状

成文契约（`docs/engineering/testing.md` 的 "Baseline anti-relaxation guard"）说：`checks/quality/baseline-guard.ts` 的 CLI（`pnpm check:baseline-guard -- --base <ref>`）**与注册在 `pnpm verify` 里的 `baseline-guard` 门一起**，防 `coverage-baseline.json`、`suite-census.json`、`mutants/baseline.json`、`complexity-budget.json` 被静默放松。

实测（2026-12-09，基线 `e32557dd`）：把 `checks/quality/coverage-baseline.json` 里
`packages/bizsim-pack/scripts/bsim/args.ts` 的 `maxUncovered` 由 4 改成 44，`pnpm verify` 输出
`PASS baseline-guard`、整体 `PASS`。契约要求的输出是**退出码 1，并指名文件与 `4 -> 44`**。

被违反的三条：

- CHARTER §3 —— 门禁必须能在它声称的形状上变红，且"一个从未抓住过违规的门是装饰品"；
- `openspec/rejected/repo.md` R-053 的 Instead —— 覆盖率与复杂度债务"**down only**（`baseline-guard`）"；
- `docs/engineering/testing.md` 的上述成文契约。

## 根因

- **触发**：改动任一受保护账本（七个：覆盖率、census、变异、复杂度、mjs 豁免、unknown-casts、domain-graph）。
- **机制**：`checkBaselineGuard` 把增量比对挂在
  `effectiveBase = baseRef ?? process.env.BSIM_BASELINE_BASE ?? null` 上；`if (effectiveBase)` 为假时，函数只执行
  `staticBaselineProblems`（JSON 形状、`killed === total` 这类**绝对值**判定），唯一能做增量比对的
  `baselineRelaxationProblems` **不可达**。注册入口 `checks/gates/index.ts` 的 `GATE_LIST` 写的是
  `checkBaselineGuard(root)`，不传 opts；全仓 `grep -rn BSIM_BASELINE_BASE` 只命中实现处一处——没有 CI、hook
  或脚本导出它。于是"默认路径永不比较 base，判定只在有人记得加 `--base` 时存在"。
- **证伪**：若任何 CI / hook / 包装脚本导出 `BSIM_BASELINE_BASE`，本条不成立。
- **边界（必须不受影响）**：`staticBaselineProblems` 的全部形状判定、`coverage-gate.ts` 的逐文件绝对上限、
  `censusErrors` 的实时用例数、变异的 `killed === total`、`--strict-warnings` 的现有语义，以及
  `pnpm check:baseline-guard -- --base <ref>` 的 CLI 行为。本修只让**注册入口默认也做增量比对**。
- **base 怎么取**（本地 `HEAD` / CI 的 PR base / merge-base）不在本卡定案，由 change 的 `design.md` 决定；
  本卡只要求入口存在默认比对，且缺 base 时降级为 warning 而不是静默跳过。

## 复现

真实入口是 `pnpm verify`，两步即可：

```sh
node -e "const fs=require('fs'),p='checks/quality/coverage-baseline.json';const b=JSON.parse(fs.readFileSync(p,'utf8'));b.files['packages/bizsim-pack/scripts/bsim/args.ts'].maxUncovered=44;fs.writeFileSync(p,JSON.stringify(b,null,2))"
pnpm verify            # 期望 FAIL baseline-guard；实际 PASS
git checkout -- checks/quality/coverage-baseline.json
```

不改工作树的等价现场（同一条判定路径，用 `--root` 复刻）：对一份 `maxUncovered = 44` 的离线账本树执行
`npx tsx checks/quality/baseline-guard.ts --root <tmp>` 得到 `PASS`；把同一份输入喂给
`baselineRelaxationProblems` 得到 1 条 error（`maxUncovered raised 4 -> 44`）。判定正确、入口没接。

## 本该红的检查

面：**入口**。现有证明停在库函数与命令行——`tests/checks/gates/baseline-guard.test.ts` 里
`checkBaselineGuard compares against git baseRef and supports explicit allowRelax warning` 与
`baseline-guard CLI exits 0 on pass/--help, 1 on diff relaxation, and 2 on invalid options` 都**显式**传
`baseRef`/`--base`。没有任何测试断言"注册入口在不传参数时也会比对 base"，所以接线缺失长期不可见。
这正是 CHARTER §4 要求 proof 落在 public seam 上的原因：这里被证明的是函数和 CLI，不是 gate 入口。

## 修复编组

- 编组: solo
- 共同契约: 一个受门禁保护的账本，不得由被它裁决的一方单独放宽；判定必须在注册入口默认生效。
- 不并组: 本卡只修接线。同 change 携带的三条硬化（规则集指纹、抑制族补齐、门禁准入红证）是各自独立的
  新增面，不与此卡并成 cluster。

## 修好判据

- 永久回归: `tests/checks/gates/baseline-guard.test.ts` :: `the registered baseline-guard gate fails a relaxed baseline without an explicit --base`
- 必须保持绿：`pnpm check:baseline-guard -- --base HEAD`（CLI 语义不变）；`BSIM_ALLOW_BASELINE_RELAX` 仍把
  放松降级为 warning（CI 的 `--strict-warnings` 下仍红）；未放宽的树上 `pnpm verify` 仍 PASS 且该门耗时增量
  不超过 100ms；`pnpm test:checks` 与 `pnpm test:mutants` 不受影响。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "the registered baseline-guard gate fails a relaxed baseline without an explicit --base" tests/checks/gates/baseline-guard.test.ts` -> `true !== false`：注册入口在 `maxUncovered 4 -> 44` 的树上仍返回 `ok: true`（接线缺失）
- 后绿: 同一命令 -> pass（`ok: false`，错误含 `maxUncovered raised 4 -> 44`；`BSIM_ALLOW_BASELINE_RELAX` 下转为 warning；无 git 目录下给出 `no git base` warning）
- 变异: `pnpm backlog:prove-red BUG-709-baseline-guard-never-compares-against-base`（把 fix 反做回去，红测必红；恢复后必绿）

```diff
--- a/checks/quality/baseline-guard.ts
+++ b/checks/quality/baseline-guard.ts
@@ -579,12 +579,7 @@
   }
   errors.push(...staticBaselineProblems(current))
 
-  const resolution = resolveBaselineBase(
-    root,
-    baseRef ?? ((process.env.BSIM_BASELINE_BASE ?? '').trim() || null),
-    { autodetect },
-  )
-  const effectiveBase = resolution.ref
+  const effectiveBase = baseRef ?? ((process.env.BSIM_BASELINE_BASE ?? '').trim() || null)
   const relaxReason = (allowRelax ?? process.env.BSIM_ALLOW_BASELINE_RELAX ?? '').trim() || null
 
   if (effectiveBase) {
@@ -607,25 +602,9 @@
         }
       }
     }
-  } else if (resolution.source === 'pull-request-missing') {
-    warnings.push(
-      `the pull-request base "${(process.env.GITHUB_BASE_REF ?? '').trim()}" is not in this checkout, so the delta `
-      + 'comparison would compare the merged commit with itself; fetch it (git fetch origin $GITHUB_BASE_REF)',
-    )
-  } else {
-    warnings.push(
-      'no git base resolved; the delta comparison did not run (set BSIM_BASELINE_BASE or run inside a git checkout)',
-    )
-  }
-
-  return {
-    ok: errors.length === 0,
-    errors,
-    warnings,
-    // The report says what was compared, so a green run cannot hide "nothing".
-    base: resolution.ref,
-    baseSource: resolution.source,
-  }
+  }
+
+  return { ok: errors.length === 0, errors, warnings }
 }
 
 interface ParsedGuardCli {
```

## 修复关联

- 代码：`checks/quality/baseline-guard.ts`、`checks/gates/index.ts`（注册入口传 base 或默认解析）、
  `checks/verify/verify.ts`（把 base 写进 verify 报告，供事后复核）。
- 文档：`docs/engineering/testing.md`（若默认行为变化，改这一行的措辞）。
- 测试：`tests/checks/gates/baseline-guard.test.ts`。
- fix change：`gate-ledger-self-proof`（同一 change 携带
  [2026-12-09-lint-rule-set-fingerprint](../issues/2026-12-09-lint-rule-set-fingerprint.md)、
  [2026-12-09-suppression-family-floor](../issues/2026-12-09-suppression-family-floor.md)、
  [2026-12-09-gate-admission-red-proof](../issues/2026-12-09-gate-admission-red-proof.md)）。
- 同类已扫位置：`coverage-gate.ts`（绝对上限，不是增量）、`censusErrors`（实时计数，不是基线差分）、
  `checks/mutants/run.ts`（`killed === total` 绝对值）——三者都不受影响，且都不是本卡要修的那个洞。
