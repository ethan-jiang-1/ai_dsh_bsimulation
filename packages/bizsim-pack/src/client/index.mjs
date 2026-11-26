// The client entry: one real ES module. Tests import this and call
// `createClient(react)`; the browser bundle calls it with the loader's React.
import { setReact } from './react.mjs';
import { hasDshPrimitives, sessionFileAddress, setDshPrimitives } from './dsh-primitives.mjs';
import { apply, inject } from './registration.mjs';
import { resetStore } from './store.mjs';
import { resetSettings } from './settings.mjs';
import { openCase } from './surfaces/actions.mjs';
import { CockpitShell, SHELL, SURFACE_CSS } from './shell.mjs';
import { askOptions, projectionState, relativeTime } from './helpers.mjs';
import { groupCases } from './cases.mjs';
import { settingsForSave, settingsLocalePatch } from './settings.mjs';
import { settingsEntryLabel } from './surfaces/settings.mjs';
import { briefDocument, briefNotReady, decisionDocument } from './surfaces/brief.mjs';
import { processDocument } from './surfaces/process.mjs';

export function createClient(react, primitives) {
  setReact(react);
  setDshPrimitives(primitives || null);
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
    settingsLocalePatch,
    settingsForSave,
    settingsEntryLabel,
    relativeTime,
    groupCases,
    briefDocument,
    briefNotReady,
    decisionDocument,
    processDocument,
    hasDshPrimitives,
    sessionFileAddress,
  };
}
