---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
---

# BUG-935: diagnoseExportZip's 128-entry cap counts attachments a real DSH export carries

## 症状

openspec/specs/run/evidence/spec.md:65 — diagnoseRun / diagnoseExportZip SHALL analyze "a run's session tree read-only ... or a DSH export ZIP (`session.v4.jsonl` + `subagents/<id>/session.v4.jsonl`)".

A DSH export ZIP with 1 root log + 128 attachments (129 central-directory entries) throws `ZIP contains too many entries for trajectory diagnosis: 129` before reading any log; 128 entries is ok. Observed entries=128 -> ok sessions=1; entries=129 -> THREW. The real DSH export includes every referenced attachment under media/ and files/.

## 根因

`MAX_EXPORT_LOG_ENTRIES = 128` (trajectory-diagnose.ts:37) counts every central-directory entry (L248), but the DSH export archive carries every referenced attachment under media/ and files/. The cap should count only log entries (or skip non-log entries).

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-08-export-zip-attachment-cap.ts`

## 本该红的检查

The round-1 test only checks 129 log entries. Add an export-ZIP test with non-log (media/files) entries.

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/evidence/trajectory-diagnose.spec.ts :: a real export ZIP with attachments is diagnosed
- 必须保持：The 129-log-entry cap stays.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

