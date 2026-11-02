import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, optionalText } from '../args.mjs';
import { hasBlockRow, removeRows } from '../profile-patch.mjs';
import {
  DEFAULT_PROFILE,
  isGlobalHome,
  profileDir,
  readProfilePatch,
  removeSetup,
  resolveHome,
  writeProfilePatch,
} from '../env.mjs';

/** The exact blocks `bsim setup` writes for a dedicated profile in this home. */
function productRows(home) {
  return new Map([
    ['workspace-controller', `- id: workspace-controller
  name: '@deepseek-ai/dsh-api-workspace-controller'
  config:
    documentsDirectory: ${JSON.stringify(path.join(home, 'workspace-documents'))}`],
    ['agent-preset-registry', `- id: agent-preset-registry
  name: '@deepseek-ai/dsh-agent-preset-registry'
  config:
    default: lead`],
    ['locale', `- id: locale
  name: '@deepseek-ai/dsh-client-locale'
  config:
    preference: zh`],
    ['ui-trajectory', `- id: ui-trajectory
  disabled: true`],
  ]);
}

function list(values) {
  return values.length > 0 ? values.join(', ') : '(none)';
}

export const uninstall = {
  usage: 'bsim uninstall --home <dir> [--profile <name>] [--allow-global] [--json]',
  run({ flags }) {
    allowFlags(flags, ['home', 'profile', 'allow-global', 'json']);
    const home = resolveHome(flags);
    if (isGlobalHome(home) && flags['allow-global'] !== true) {
      throw new Error('refusing to change the global DSH home; pass --allow-global only if this home is the intended target');
    }
    const profile = optionalText(flags, 'profile', DEFAULT_PROFILE);
    profileDir(home, profile);
    if (fs.existsSync(home) && !fs.statSync(home).isDirectory()) {
      throw new Error(`home ${home} is not a directory`);
    }

    const { file, text } = readProfilePatch(home, profile);
    const canonical = productRows(home);
    let rowsRemoved = [];
    let rowsKept = [];
    if (text.trim() !== '') {
      const outcome = removeRows(text, (id, block) => canonical.get(id) === block);
      rowsRemoved = outcome.removed;
      rowsKept = [...canonical.keys()].filter((id) => !outcome.removed.includes(id) && hasBlockRow(outcome.text, id));
      if (rowsRemoved.length > 0) writeProfilePatch(file, outcome.text);
    }

    const setupRecord = removeSetup(home, profile).removed.length > 0 ? 'removed' : 'absent';
    const pluginRemoveCommand = `dsh plugin --profile ${profile} remove dsh-bizsim-pack`;

    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify({
        home,
        profile,
        patch: file,
        rowsRemoved,
        rowsKept,
        setupRecord,
        pluginRemoveCommand,
      }, null, 2)}\n`);
      return 0;
    }
    process.stdout.write([
      `uninstall: ${home}`,
      `profile: ${profile}`,
      `rows removed: ${list(rowsRemoved)}`,
      `rows kept (edited or user-owned): ${list(rowsKept)}`,
      `setup record: ${setupRecord}`,
      '',
      pluginRemoveCommand,
      'runs, sessions, and workspace files were not touched.',
      '',
    ].join('\n'));
    return 0;
  },
};
