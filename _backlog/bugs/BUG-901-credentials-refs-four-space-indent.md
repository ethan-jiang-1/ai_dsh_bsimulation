---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-901: The credential refs scanner only understands two-space indentation; a valid four-space .credentials.yaml is never inherited

## 症状

openspec/specs/platform/host-boundary/spec.md — "Fresh homes inherit model credentials within strict boundaries": at profile boot on a fresh home, the pack SHALL one-way copy unresolved credential `refs:` (bare or quoted YAML keys) from `$BSIM_CREDENTIALS_HOME` (default `~/.dsh`) into the current home's managed store ...

A valid four-space-indented `refs:` document: `LocalCredentialProvider` describes it as configured=true (source file, masked key), but `refsSectionNames` returns `[]` and `inheritCredentials` returns `{copied:[],reason:"empty-source"}`; after inheritance the current store is `configured:false`, so the Web client shows "Add API key" onboarding although the key is present. Observed.

## 根因

`refsSectionNames` (`host/credentials.ts` L104) builds candidate names with a fixed two-space indentation regex `^ {2}(?:"…"|'…'|[A-Za-z_][A-Za-z0-9_]*):` (L115). Four-space YAML is legal and DSH's own provider resolves it; the scanner sees none and the empty-source path is silent.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-credentials-refs-indent.ts`

## 本该红的检查

`tests/lib/host/host-credentials.spec.ts` "the candidate scan reads only the refs section" feeds only a two-space fixture; no differential against `LocalCredentialProvider` for another legal indentation.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/host-credentials.spec.ts :: a valid four-space refs document yields the candidate names
- 必须保持：Two-space fixtures and the refs-only boundary (no other top-level keys) stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/host/credentials.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

