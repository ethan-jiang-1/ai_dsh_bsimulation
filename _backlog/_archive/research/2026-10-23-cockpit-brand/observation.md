> Screenshots in this note are local-only and not committed; the
> measurements are the durable record.

# Cockpit brand live check — 2026-10-23

Non-authoritative evidence for change `2026-10-23-cockpit-brand`. The pack
occupies DSH's root-scoped `sidebar.brand.mark` and `sidebar.brand.name` slots;
the host fallback fish + "DSH Local Build" is replaced while the pack is active.

- Environment: dev Web GUI `127.0.0.1:3135`, `DSH_HOME=runtime/harness-home`,
  built Web client; Chrome CDP `127.0.0.1:9226`; session on `runs/sample-4`.
- Expanded: `brand-1280.png` — compass mark + `BizSim`.
- Collapsed rail: `brand-rail-1280.png` — the 24px
  compass mark; the name is hidden by the rail.
- Body text: `DSH Local Build` absent; `BizSim` present.
- `document.title` remains `Reply with exactly POSTFIX-OK. — DSH Local Build`:
  the browser tab is host-owned, as designed.
- Console errors: `[]`.
- No vendor edit, no shell fork, no `document.title` write.

The screenshots prove the in-app brand row only; they do not prove the host's
browser-tab title, which this change deliberately leaves alone.
