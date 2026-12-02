---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-351: an escaping decisions/DECISIONS.md symlink turns the whole /bizsim/projection into 400

## 症状

把 run bundle 的 `decisions/DECISIONS.md` 换成指向仓库外的 symlink 后：

- `buildProjection(run)` 直接抛 `GrammarError G18`（`symlink …/decisions/DECISIONS.md -> /etc/hosts`），路由 `catch → send(400)`，**整条投影不可用**；
- 同一个 run 的 `buildProcessDetail` / `buildStudioDetail` 仍 200。

对照：dangling symlink、目录、EISDIR 都能按 `errors[]` 降级；只有"转义到 bundle 外"这一格让整个投影失败。而 `safeComparisonSet`/`safeLatestDecision` 对同一个 `isArtifactReadError` 是降级处理的。

契约出处：`docs/architecture/cockpit.md`「A missing input degrades its own segment (`unknown`/`missing`/`na`), not the whole projection.」；`openspec/specs/cockpit/projection/spec.md`「without throwing on unreadable artifacts」。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

## 复现

```sh
R=$(mktemp -d)/case-sym; cp -R <任一 run bundle> "$R"
ln -sfn /etc/hosts "$R/decisions/DECISIONS.md"
node -e "import('./packages/bizsim-pack/src/cockpit/projection.mjs').then(m=>{try{m.buildProjection(process.argv[1]);console.log('OK')}catch(e){console.log('THROW',e.rule,'|',e.message.slice(0,90))}})" "$R"
#   THROW G18 | G18: symlink …/decisions/DECISIONS.md -> /etc/hosts
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:<port>/bizsim/projection?run=$R"                    # 400
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:<port>/bizsim/projection?run=$R&detail=process"    # 200
```

我的独立复跑（in-process）：`projection THROW: GrammarError G18`；`process detail: OK`。
证据：`runtime/explore/c2-2026-12-02/evidence/49-51-*`（400）、`52-54-*`（dangling/目录/EISDIR 的 200 降级）。

## 本该红的检查

- **降级矩阵**：投影的"不可读 artifact 只坏自己那一段"没有覆盖 escaping symlink；`caseFiles().exists()` 位于 try 之外，异常直接冒泡。
- **路由负例**：`probes/e2e/consistency.mjs` 只读正常 bundle，不构造转义 symlink。

## 修复编组

- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

- 永久回归: <file> :: <test title>

## 红绿证据

- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。 -->
