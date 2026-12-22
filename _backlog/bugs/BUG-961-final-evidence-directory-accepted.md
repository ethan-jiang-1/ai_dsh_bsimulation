---
status: 修就绪
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
---

# BUG-961: Final gate accepts a directory named evidence.md as named evidence

## 症状

在真实 seeded quick_review case 的 `FINAL.md` Evidence map `evidence` 单元格写 `work/evidence.md`。路径完全缺失时 final gate 正确失败 `FINAL names evidence work/evidence.md, which does not exist in the case`；同名普通文件存在时通过。把普通文件替换成**同名目录**后，`fs.stat(...).isDirectory()` 为 true，但真实 `runGate(runDir,'final')` 仍返回 `ok:true, errors:[]`。目录不是可读的证据文件，用户却得到 named evidence 已存在的 PASS。

违反 [FINAL contract：每个被命名的 evidence file 必须在 case 内存在](../../openspec/specs/artifacts/decision-brief/spec.md#L36-L42) 以及 [required artifact 为目录时 gate 必须以 “is a directory, not a regular file” 失败](../../openspec/specs/run/gates/spec.md#L153-L160)。本卡仅证明 final gate 的文件种类判定错误，不声称目录内容被读入 FINAL 或造成任意文件访问。

## 根因

`gates/final.ts` 的 named-evidence 循环只调 `files.exists(path.join(runDir,file))`，而 `exists` 按 `statSync` 只证明路径可抵达，目录也为真。它没像其它 artifact 消费者一样用 `files.kind(path)==='file'` 或 `requireFile` 来验证常规文件、拒绝目录/特殊件。由此目录通过“每 named evidence file exists”。

边界：baseline 未命名证据文件仍通过；真正 missing 路径必须继续报不存在；普通可读文件必须通过；修复应只接受 case 内真正 regular file，并保留 containment/symlink 规则。不要误把 `exists` 改为对所有 `work/` 路径要求普通文件而破坏其它合法引用。路径 `work/evidence.md/` 是故意选择的合法文件名式样本为目录，不影响 root state。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(quick_review)`、helper 的 `ensureBrief`/`writeBasis`/`writeFinal`、真实 ledger `appendDecision(candidate_disposition adopt)`，对 Evidence map 的 evidence 单元格逐次改为 missing、regular file、同名 directory，并调用实际 `runGate(runDir,'final')`：

```sh
node --import tsx runtime/tmp/round4-hunt/readers2/probe-final-evidence-directory.ts
```

`runtime/tmp/round4-hunt/readers2/probe-final-evidence-directory.out.txt` 与 `runtime/tmp/round4-hunt/readers2/lead-final-evidence-directory.log` 一致：

```text
baseline (no named file)        ok=true
missing evidence path           ok=false "FINAL names evidence work/evidence.md, which does not exist in the case"
regular evidence file           ok=true
directory named evidence.md     isDirectory=true, ok=true, errors=[]
```

该探针在隔离临时 state 上只推进 phase 到 reviewed 以运行 final gate，并保留独立 missing/file/目录对照；没有真实用户数据或产品编辑，未声称 publish 成功。

## 本该红的检查

**缺失检查面：文件种类断言**。最终报告 gate 测试覆盖缺失的 named evidence，却只用普通文件作为存在的正控；未用同名目录／非普通件检验 `exists` 被误当“file exists”。回归应断言目录和特殊件不是证据文件并明确报类型，missing/file/目录三态分开断言；保留其它 final 引用规则。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归：后续在真实 final gate 测试同名目录 `work/evidence.md/`、缺失、regular file、合法 baseline，分别断言目录拒绝并命名 artifact、missing 原有诊断、regular 通过；若其它 `exists` evidence-kind 路径有同类消费者一并 sweep 但不另计。

## 红绿证据

调查中、未修；没有 red-green 或反向补丁。文件种类来自真实 fs.stat 和 gate 结果，lead 已重跑。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts` 的 named-evidence 检查，应使用 `packages/bizsim-pack/src/lib/read.ts` 的 `caseFiles.kind`/`requireFile` 语义；同域 final 读取已采用常规文件检查可作对照。尚无 fix change。
