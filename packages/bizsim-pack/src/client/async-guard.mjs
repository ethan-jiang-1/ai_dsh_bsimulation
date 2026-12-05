// Client module: async-guard.js.

// One latest-wins/generation controller for the client's four async surfaces
// (`useProjection`, `useProcess`, `useCases`, `settings`). A surface owns one
// generation counter (a reset bumps it) and each entry owns one sequence counter
// (a request bumps it). A token is current only while both still match, so a
// stale response, a late failure, or a response from before a reset never writes
// state.

export function createGeneration() {
  return { value: 0 };
}

export function bump(generation) {
  generation.value += 1;
}

export function begin(seq, generation) {
  seq.value += 1;
  return { seq: seq.value, generation: generation.value };
}

export function isCurrent(seq, generation, token) {
  return token !== null
    && token.seq === seq.value
    && token.generation === generation.value;
}

/**
 * Latest-wins async action controller with optional bounded timeout recovery
 * and stale-resolution/rejection suppression.
 */
export function createLatestAction(options) {
  var defaultTimeoutMs = options && typeof options.timeoutMs === 'number' && options.timeoutMs > 0
    ? options.timeoutMs
    : 0;
  var generation = createGeneration();
  var seq = { value: 0 };
  var activeTimer = null;
  var activeCount = 0;
  var clearActiveTimer = function () {
    if (activeTimer !== null) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
  };
  return {
    isBusy: function () { return activeCount > 0; },
    cancel: function () {
      bump(generation);
      seq.value += 1;
      activeCount = 0;
      clearActiveTimer();
    },
    run: function (taskFn, runOptions) {
      var limitMs = runOptions && typeof runOptions.timeoutMs === 'number' && runOptions.timeoutMs > 0
        ? runOptions.timeoutMs
        : defaultTimeoutMs;
      var token = begin(seq, generation);
      var settled = false;
      clearActiveTimer();
      activeCount += 1;
      var isActive = function () { return !settled && isCurrent(seq, generation, token); };
      return new Promise(function (resolve, reject) {
        var finishTimer = function () {
          if (isCurrent(seq, generation, token)) clearActiveTimer();
        };
        if (limitMs > 0 && typeof setTimeout === 'function') {
          activeTimer = setTimeout(function () {
            if (!isActive()) return;
            settled = true;
            activeTimer = null;
            activeCount = 0;
            bump(generation);
            reject(Object.assign(new Error('action timed out'), { code: 'timeout' }));
          }, limitMs);
        }
        var handleResolve = function (value) {
          finishTimer();
          if (!isActive()) {
            resolve({ stale: true, timedOut: false, value: undefined });
            return;
          }
          settled = true;
          activeCount = 0;
          resolve({ stale: false, timedOut: false, value: value });
        };
        var handleReject = function (error) {
          finishTimer();
          if (!isActive()) {
            resolve({ stale: true, timedOut: false, value: undefined });
            return;
          }
          settled = true;
          activeCount = 0;
          reject(error);
        };
        try {
          Promise.resolve(taskFn({ isCurrent: isActive, token: token })).then(handleResolve, handleReject);
        } catch (syncError) {
          handleReject(syncError);
        }
      });
    },
  };
}

/**
 * Directory pickers open a native OS modal dialog for a human decision, so the
 * default timeout budget is unbounded (0); only an explicit positive finite ms
 * opts into a bounded timer.
 */
export function resolvePickerTimeoutMs(explicitMs) {
  return typeof explicitMs === 'number' && Number.isFinite(explicitMs) && explicitMs > 0
    ? explicitMs
    : 0;
}

/**
 * Classify a directory-picker rejection into a closed 3-way discriminator so
 * callers never misreport a timeout as an unsupported environment.
 * @returns {'no-picker' | 'timeout' | 'error'}
 */
export function classifyPickerError(error) {
  if (error && error.code === 'no-picker') return 'no-picker';
  if (error && error.code === 'timeout') return 'timeout';
  return 'error';
}
