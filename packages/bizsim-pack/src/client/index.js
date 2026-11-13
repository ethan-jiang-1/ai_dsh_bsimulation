// The client entry: one real ES module. Tests import this and call
// `createClient(react)`; the browser bundle calls it with the loader's React.
import { setReact } from './react.js';
import { apply, inject } from './registration.js';
import { resetStore } from './store.js';
import { resetSettings } from './settings.js';
import { openCase } from './surfaces/actions.js';
import { CockpitShell, SHELL, SURFACE_CSS } from './shell.js';
import { askOptions, projectionState, relativeTime } from './helpers.js';
import { groupCases } from './cases.js';
import { newCaseMissing } from './surfaces/cases.js';
import { settingsForSave, settingsLocalePatch } from './settings.js';
import { settingsEntryLabel } from './surfaces/settings.js';
import { briefDocument, decisionDocument } from './surfaces/brief.js';
import { processDocument } from './surfaces/process.js';

export function createClient(react) {
  setReact(react);
  resetStore();
  resetSettings();
  return {
    apply,
    inject,
    openCase,
    CockpitShell,
    SHELL,
    SURFACE_CSS,
    askOptions,
    projectionState,
    newCaseMissing,
    settingsLocalePatch,
    settingsForSave,
    settingsEntryLabel,
    relativeTime,
    groupCases,
    briefDocument,
    decisionDocument,
    processDocument,
  };
}
