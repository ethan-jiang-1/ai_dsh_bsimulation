---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-896-sync-stale-accept-pack-enabled RED then GREEN
---

# BUG-896: Under syncStale the compat accept-pack control stays enabled and POSTs a state write

## 症状

openspec/specs/cockpit/ui/spec.md — "retain prior projection data with `syncStale: true` and `lastSuccessAt` on transient fetch failures while freezing action eligibility"; scenario: "action controls disable when `!situation.canAct`".

Case is `compatible_drift` with `recoverable:true`; a projection refresh then fails (500) and the store keeps the old data with `syncStale:true` (`situation.fault=sync_stale`, `canAct=false`). The CompatAcceptControl is still `disabled=false` and clicking it really POSTs `bizsim/case/accept-pack` (observed `[POC-accept] after stale: disabled= false`; `accept-pack POSTs under syncStale = 1`), mutating `pack_accept` from stale compatibility data. Other actions are frozen.

## 根因

`CompatBreakerBanners` (`client/decision/dossier-sections.tsx` L332-349) only renders the stale banner; `canAcceptPack` (L296-324) never consults `syncStale`/`canAct` and `CompatAcceptControl` only disables while `busy`.

## 复现

`npx vitest run --config runtime/round3-hunt/client-contract/vitest.poc.config.ts runtime/round3-hunt/client-contract/accept-pack-stale.spec.ts --reporter=verbose`

## 本该红的检查

`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` "FullLifecycleDossier keeps a stale projection non-actionable" only asserts the stale banner and that brief.askInChat is hidden; no accept-pack negative under syncStale.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts :: under syncStale the accept-pack control is disabled and does not POST
- 必须保持：Healthy compatible_drift accept-pack stays enabled; stale banner copy stays.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "under syncStale the accept-pack control is disabled and does not POST" tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` -> the accept-pack control must be disabled under syncStale (false !== true)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-896` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/client/decision/dossier-sections.tsx a/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
index db5f628a..7ca94003 100644
--- b/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
+++ a/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
@@ -296,14 +296,13 @@ function BlockerAlertList(props: {
 function CompatAcceptControl(props: {
   t: Translator
   runPath: string
-  disabled?: boolean | undefined
 }): ReactElement {
-  const { t, runPath, disabled = false } = props
+  const { t, runPath } = props
   const [busy, setBusy] = useState(false)
   const busyRef = useRef(false)
   const [error, setError] = useState<string | null>(null)
   const onAccept = (): void => {
-    if (disabled || busyRef.current) return
+    if (busyRef.current) return
     busyRef.current = true
     setBusy(true)
     setError(null)
@@ -320,7 +319,7 @@ function CompatAcceptControl(props: {
   }
   return (
     <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
-      <DshButton variant="primary" size="sm" disabled={busy || disabled} onClick={onAccept}>
+      <DshButton variant="primary" size="sm" disabled={busy} onClick={onAccept}>
         {tr(t, busy ? 'dossier.compatAcceptPending' : 'dossier.compatAcceptAction')}
       </DshButton>
       {error
@@ -381,9 +380,7 @@ export function CompatBreakerBanners(props: {
                 </div>
               )
               : null}
-            {canAcceptPack && runPath
-              ? <CompatAcceptControl t={t} runPath={runPath} disabled={Boolean(syncStale)} />
-              : null}
+            {canAcceptPack && runPath ? <CompatAcceptControl t={t} runPath={runPath} /> : null}
           </div>
         )
         : null}
````

## 修复关联

- `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

