// Client module: style.js.

    // --- Style tokens and small markup primitives ---
    export var TOKENS = {
      text: { color: 'var(--dsw-alias-label-primary)' },
      muted: { opacity: 0.65 },
      border: { border: '0.5px solid var(--dsw-alias-border-l2)' },
      accent: { color: 'var(--dsw-alias-link)' },
      error: { color: 'var(--dsw-alias-state-error-primary)' },
      card: {
        border: '0.5px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-md)',
        padding: '10px 12px',
        marginBottom: 10,
        background: 'var(--dsw-alias-bg-module-platform)',
      },
      button: {
        fontSize: 12,
        fontFamily: 'inherit',
        cursor: 'pointer',
        color: 'var(--dsw-alias-link)',
        background: 'transparent',
        border: '0.5px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-sm)',
        padding: '2px 8px',
      },
    };

    export function text(value, fallback) {
      return value === null || value === undefined || value === '' ? fallback : String(value);
    }

    export function tr(t, key, fallback) {
      var value = t ? t(key) : null;
      return value && value !== key ? value : text(fallback, key);
    }

    export function fill(template, params) {
      var out = template;
      for (var key in (params || {})) {
        if (Object.prototype.hasOwnProperty.call(params, key)) out = out.split('{' + key + '}').join(String(params[key]));
      }
      return out;
    }

    export function trParams(t, key, params, fallback) {
      return fill(tr(t, key, fallback), params);
    }

    export function reliabilityText(t, reliability) {
      if (!reliability) return tr(t, 'process.reliabilityUnknown');
      var parts = [];
      var evidence = reliability.evidence || {};
      if (evidence.state === 'ok' || evidence.state === 'gaps') {
        parts.push(trParams(t, 'process.reliabilityEvidence', {
          usable: Number(evidence.usable || 0) + Number(evidence.conditional || 0),
          total: evidence.total || 0,
        }));
      } else {
        parts.push(tr(t, 'process.reliabilityUnknown'));
      }
      var panel = reliability.panel || {};
      if (panel.state === 'na') parts.push(tr(t, 'process.reliabilityNa'));
      else if (panel.state === 'ok') parts.push(trParams(t, 'process.reliabilityPanel', { seats: panel.seats || 0 }));
      else parts.push(tr(t, 'process.reliabilityMissing'));
      var validation = reliability.validation || {};
      if (validation.state === 'na') {
        if (panel.state !== 'na') parts.push(tr(t, 'process.reliabilityNa'));
      } else if (validation.state && validation.state !== 'missing') {
        parts.push(trParams(t, 'process.reliabilityValidation', { verdict: tr(t, 'process.verdict.' + validation.state, validation.state) }));
      } else parts.push(tr(t, 'process.reliabilityMissing'));
      return parts.join(' · ');
    }

    export function summaryText(t, summary) {
      if (!summary || !summary.key) return '';
      return trParams(t, 'process.summary.' + summary.key, summary.params || {}, summary.key);
    }

    export function exceptionText(t, exception) {
      if (!exception || !exception.key) return '';
      return trParams(t, 'process.exception.' + exception.key, exception.params || {}, exception.key);
    }

    export function verdictLabel(t, verdict) {
      if (!verdict) return '—';
      if (verdict === 'support' || verdict === 'strong_support') return tr(t, 'verdict.support');
      if (verdict === 'conditional') return tr(t, 'verdict.conditional');
      if (verdict === 'oppose' || verdict === 'strong_oppose') return tr(t, 'verdict.oppose');
      return tr(t, 'verdict.other');
    }

    export function reversibilityLabel(t, value) {
      if (!value) return '—';
      return tr(t, 'reversibility.' + value, value);
    }

    // One store per run path. Both surfaces subscribe; one fetch feeds both.
