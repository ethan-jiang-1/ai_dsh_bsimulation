---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-683: The release docs run bare pnpm pack and get the root package tarball


# BUG-683: The release docs run bare pnpm pack and get the root package tarball

## 症状

At the repo root, `pnpm pack --dry-run --json` prints `"name": "ai-dsh-bizsim"`, `"filename": "ai-dsh-bizsim-0.6.0.tgz"`, and a file list of `_backlog/`, `docs/`, `packages/`, ... — no icon/locale/preset/client/HITL surface. The pack tarball is only produced from packages/bizsim-pack.

契约：docs/distribution/release.md:13 — "| `dsh-bizsim-pack-<version>.tgz` | artifact | produced by `pnpm pack` from that commit |"; docs/distribution/pack-conformance.md:196 — "`pnpm pack --dry-run` contains icon/locale/preset patches/client/HITL."

影响：A release engineer following the carrier table or the publishing checklist produces (and may attach/upload) the wrong tarball, and the checklist item 'contains icon/locale/preset patches/client/HITL' cannot pass as written. The handoff artifact name in the manual then does not match what they cut.

## 根因

期望：`pnpm pack` yields dsh-bizsim-pack-0.6.0.tgz whose file list carries icon.svg, locale/*.json, presets/*/preset.patch.yml, client and the HITL row.

文档与实现分叉：`package.json (root name `ai-dsh-bizsim`, `private: true`) vs packages/bizsim-pack/package.json; the correct form appears later at docs/distribution/release.md:177 and packages/bizsim-pack/README.md:151 (`pnpm --dir packages/bizsim-pack pack`)`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
cd <repo> && pnpm pack --dry-run --json | head -4  ->  { "name": "ai-dsh-bizsim", "version": "0.6.0", "filename": "ai-dsh-bizsim-0.6.0.tgz", ... }.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the release docs pack from the pack directory`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the release docs pack from the pack directory`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`package.json (root name `ai-dsh-bizsim`, `private: true`) vs packages/bizsim-pack/package.json; the correct form appears later at docs/distribution/release.md:177 and packages/bizsim-pack/README.md:151 (`pnpm --dir packages/bizsim-pack pack`)`
