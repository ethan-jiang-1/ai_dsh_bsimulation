// Client module: studio-store.js.

import { React } from './react.mjs';
import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
import { onStoreReset, projectionUrl } from './store.mjs';

var studioGeneration = createGeneration();
var studioVerdictsByKey = {};

onStoreReset(function () {
  bump(studioGeneration);
  studioVerdictsByKey = {};
});

export function cachedStudioVerdicts(key) {
  return key && Array.isArray(studioVerdictsByKey[key]) ? studioVerdictsByKey[key] : null;
}

// Lazy bounded studio projection hook: fetches on mount and window focus,
// never on the 2s projection poll.
export function useStudio(key) {
  var state = React.useState({ loading: Boolean(key), data: null, error: null });
  var view = state[0];
  var setView = state[1];
  React.useEffect(function () {
    if (!key) {
      setView({ loading: false, data: null, error: 'no-workspace' });
      return undefined;
    }
    if (typeof fetch !== 'function') {
      setView({ loading: false, data: null, error: 'fetch unavailable' });
      return undefined;
    }
    setView({ loading: true, data: null, error: null });
    var alive = true;
    var seq = { value: 0 };
    var fetchStudio = function () {
      var token = begin(seq, studioGeneration);
      fetch(projectionUrl(key, 'studio'), { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) throw new Error('studio HTTP ' + response.status);
          return response.json();
        })
        .then(function (data) {
          if (!alive || !isCurrent(seq, studioGeneration, token)) return;
          if (data && Array.isArray(data.verdicts)) studioVerdictsByKey[key] = data.verdicts;
          setView({ loading: false, data: data, error: null });
        })
        .catch(function (error) {
          if (!alive || !isCurrent(seq, studioGeneration, token)) return;
          setView(function (current) {
            return {
              loading: false,
              data: current.data,
              error: error && error.message ? error.message : String(error),
            };
          });
        });
    };
    fetchStudio();
    var onFocus = function () { fetchStudio(); };
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('focus', onFocus);
    }
    return function () {
      alive = false;
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', onFocus);
      }
    };
  }, [key]);
  return view;
}
