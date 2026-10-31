import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { allowFlags } from '../args.mjs';
import { packIdentity } from '../../../src/lib/pack-id.mjs';
import { findBlockRow } from '../profile-patch.mjs';
import {
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  currentPack,
  defaultCasesRoot,
  dshInvocation,
  dshVersion,
  inside,
  installedPackDir,
  profileDir,
  profileManifest,
  readJson,
  readSetup,
  resolveHome,
  resolveSetupProfile,
  setupPath,
  setupProfiles,
} from '../env.mjs';

function portFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, '127.0.0.1');
  });
}

function statOf(file) {
  try {
    return fs.statSync(file);
  } catch {
    return null;
  }
}

function isDirectory(file) {
  const stat = statOf(file);
  return Boolean(stat?.isDirectory());
}

function isFile(file) {
  const stat = statOf(file);
  return Boolean(stat?.isFile());
}

function modeOf(file) {
  const stat = statOf(file);
  return stat ? `0o${(stat.mode & 0o777).toString(8)}` : null;
}

function dataRow(id, file, owner, deletion) {
  return { id, path: file, exists: fs.existsSync(file), mode: modeOf(file), owner, delete: deletion };
}

function writableParent(dir) {
  let probe = fs.existsSync(dir) ? dir : path.dirname(dir);
  for (;;) {
    try {
      fs.accessSync(probe, fs.constants.W_OK);
      return true;
    } catch {
      const parent = path.dirname(probe);
      if (parent === probe) return false;
      probe = parent;
    }
  }
}

function patchText(home, profile) {
  const file = path.join(profileDir(home, profile), 'cordis.patch.yml');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

export const doctor = {
  usage: 'bsim doctor [--home <dir>] [--profile <name>] [--port <n>] [--dsh <path>] [--no-port] [--json] [--data]',
  async run({ flags }) {
    allowFlags(flags, ['home', 'profile', 'port', 'dsh', 'no-port', 'json', 'data']);
    const home = resolveHome(flags);
    const setup = readSetup(home, flags.profile);
    const profile = flags.profile ?? setup?.profile ?? resolveSetupProfile(home, null) ?? DEFAULT_PROFILE;
    const allProfiles = setupProfiles(home);
    const checks = [];
    const add = (id, ok, detail, level = 'error') => checks.push({ id, ok, detail, level });

    add('home', isDirectory(home), home);
    const invocation = dshInvocation(flags);
    const version = dshVersion(invocation);
    add('dsh', Boolean(version), version ?? `${invocation.file} --version failed; install DSH or pass --dsh`);

    if (setup) {
      const sameHome = path.resolve(setup.home) === path.resolve(home);
      add('setup-home', sameHome, sameHome
        ? setup.home
        : `setup.json records ${setup.home}; rerun bsim setup for ${home}`);
      const sameProfile = setup.profile === profile;
      add('setup-profile', sameProfile, sameProfile
        ? setup.profile
        : `setup.json records profile ${setup.profile}, selected ${profile}; rerun bsim setup`);
    } else if (allProfiles.length > 0) {
      add('setup-record', false,
        `no setup record for profile ${profile}; recorded: ${allProfiles.map((entry) => entry.profile).join(', ')}; rerun bsim setup`,
        'warning');
    }

    const dir = profileDir(home, profile);
    let manifest = null;
    let manifestError = null;
    try {
      manifest = profileManifest(home, profile);
    } catch (error) {
      manifestError = error.message;
    }
    add('profile', Boolean(manifest), manifest ? dir : `${dir} has no readable package.json${manifestError ? `: ${manifestError}` : ''}`);
    const bundles = Array.isArray(manifest?.dsh?.profile?.bundles) ? manifest.dsh.profile.bundles : [];
    if (manifest && !Array.isArray(manifest?.dsh?.profile?.bundles)) {
      add('profile-bundles', false, `${dir}/package.json has no dsh.profile.bundles array`);
    }
    const hasPack = bundles.includes('dsh-bizsim-pack');
    add('pack-selected', hasPack, hasPack ? 'dsh-bizsim-pack is in dsh.profile.bundles' : 'dsh-bizsim-pack is not selected');
    const dependency = Boolean(manifest?.dependencies && Object.hasOwn(manifest.dependencies, 'dsh-bizsim-pack'));
    add('pack-dependency', dependency, dependency ? 'dsh-bizsim-pack is a profile dependency' : 'dsh-bizsim-pack is not a profile dependency');
    const both = hasPack && bundles.includes('@deepseek-ai/dsh-experimental-agent-team-profile');
    add('one-of-two', !both, both
      ? 'dsh-bizsim-pack and @deepseek-ai/dsh-experimental-agent-team-profile are both selected; pick one'
      : 'no duplicate Agent Teams layer');

    const installed = installedPackDir(home, profile);
    const installedManifest = path.join(installed, 'package.json');
    let installedVersion = null;
    let installedIdentity = null;
    if (fs.existsSync(installedManifest)) {
      try {
        installedVersion = readJson(installedManifest).version;
        installedIdentity = packIdentity(installed);
        add('pack-installed', true, `${installedVersion}`);
        const current = currentPack().identity;
        if (installedVersion !== current.version) {
          add('pack-version', false, `profile has ${installedVersion}, this bsim is ${current.version}`, 'warning');
        } else {
          add('pack-version', true, `matches this bsim (${current.version})`);
        }
        if (setup?.pack) {
          const recorded = `${setup.pack.name}@${setup.pack.version}`;
          const sameVersion = setup.pack.name === 'dsh-bizsim-pack' && setup.pack.version === installedVersion;
          add('setup-pack', sameVersion, sameVersion
            ? `setup.json records ${recorded}`
            : `setup.json records ${recorded}, installed ${installedVersion}; rerun bsim setup`, 'warning');
          const sameDigest = setup.pack.digest === installedIdentity.digest;
          add('setup-pack-digest', sameDigest, sameDigest
            ? installedIdentity.digest
            : `setup.json records ${setup.pack.digest}, installed ${installedIdentity.digest}; rerun bsim setup or reinstall the recorded pack`);
        }
      } catch (error) {
        add('pack-installed', false, `${installedManifest} is unreadable: ${error.message}`);
      }
    } else {
      add('pack-installed', false, `${installedManifest} missing; reinstall the pack`);
    }

    const bin = path.join(dir, 'node_modules', '.bin', 'bsim');
    add('pack-bin', isFile(bin), bin);

    const patch = patchText(home, profile);
    const setupOwned = Boolean(setup) && (setup.profileMode === 'dedicated'
      || setup.workspaceConfined === true || setup.profileMode === undefined);
    if (setupOwned) {
      const hasLead = /^- id: agent-preset-registry\s*$[\s\S]*?^\s+default:\s*lead\s*$/m.test(patch);
      const hasZh = /^- id: locale\s*$[\s\S]*?^\s+preference:\s*zh\s*$/m.test(patch);
      add('profile-defaults', hasLead && hasZh, hasLead && hasZh
        ? 'dedicated defaults present'
        : 'dedicated profile has no lead/zh defaults; rerun bsim setup --profile-mode dedicated', 'warning');
    }
    const workspaceRow = findBlockRow(patch, 'workspace-controller');
    const workspaceDocuments = setup?.workspaceDocuments ?? path.join(home, 'workspace-documents');
    const workspaceIsDir = isDirectory(workspaceDocuments);
    if (setup?.workspaceConfined === true) {
      const rowMatches = workspaceRow.found && !workspaceRow.disabled
        && workspaceRow.documentsDirectory
        && path.resolve(workspaceRow.documentsDirectory) === path.resolve(workspaceDocuments);
      add('workspace-documents', workspaceIsDir && rowMatches, workspaceIsDir
        ? (rowMatches ? workspaceDocuments : `${workspaceDocuments}; profile row is missing, disabled, or different`)
        : `${workspaceDocuments} is missing or not a directory`);
    } else if (setup) {
      add('workspace-documents', workspaceIsDir, workspaceIsDir
        ? `${workspaceDocuments} (shared profile; not confined to the home)`
        : `${workspaceDocuments}; shared profile has no confinement`, 'warning');
    } else {
      add('workspace-documents', workspaceIsDir && writableParent(workspaceDocuments), workspaceDocuments, 'warning');
    }

    // A workspace record resolves to its runs container; the legacy case root
    // stays readable until the data card moves in workspace-launch.
    const casesRoot = setup?.workspace?.path
      ? path.join(setup.workspace.path, 'runs')
      : (setup?.casesRoot ?? process.env.BSIM_CASES ?? defaultCasesRoot(home));
    const casesIsDir = isDirectory(casesRoot);
    if (setup?.casesRoot || setup?.workspace?.path) {
      add('cases-root', casesIsDir, casesIsDir ? casesRoot : `${casesRoot} is missing or not a directory`);
    } else {
      add('cases-root', casesIsDir || writableParent(casesRoot), casesRoot);
    }
    const forbidden = [
      ['pack', currentPack().root],
      ['profile', profileDir(home, profile)],
      ['profiles tree', path.join(home, 'profiles')],
      ['session state', path.join(home, 'sessions')],
      ['workspace documents', path.join(home, 'workspace-documents')],
      ['deployment metadata', path.join(home, 'bizsim')],
    ];
    for (const [label, guarded] of forbidden) {
      if (inside(guarded, casesRoot)) {
        add('cases-boundary', false, `${casesRoot} is inside the ${label}; choose a case root outside it`);
        break;
      }
    }
    if (inside(casesRoot, home)) add('cases-boundary', false, `home ${home} is inside the case root ${casesRoot}`);
    if (inside(home, casesRoot)) {
      add('cases-root-in-home', false,
        `${casesRoot} is inside the DSH home; deleting or reinstalling the home deletes the cases; move it outside ${home}`,
        'warning');
    }
    if (setup?.casesRoot && process.env.BSIM_CASES && process.env.BSIM_CASES.trim() !== ''
      && path.resolve(setup.casesRoot) !== path.resolve(process.env.BSIM_CASES)) {
      add('cases-env', false, `BSIM_CASES=${process.env.BSIM_CASES} differs from setup ${setup.casesRoot}`, 'warning');
    } else {
      add('cases-env', true, process.env.BSIM_CASES?.trim() || 'not set; using setup/default');
    }

    const dataRows = flags.data === true ? [
      dataRow('home', home, 'DSH home', `deleting it removes sessions, profiles, and the setup record; cases outside it survive`),
      dataRow('setup-record', setupPath(home), 'bsim deployment metadata', `bsim clean --home ${home} --yes`),
      ...(setup?.workspace?.path ? [
        dataRow('workspace', setup.workspace.path, 'your project; the product creates only runs/', 'delete nothing here; remove runs/ yourself if you want the space back'),
        dataRow('run-set', path.join(setup.workspace.path, 'runs'), 'product data inside your project', 'delete one case directory manually; bsim never deletes a case'),
      ] : []),
      dataRow('cases-root', casesRoot, 'user content', 'delete one case directory manually; bsim never deletes a case'),
      dataRow('workspace-documents', workspaceDocuments, 'DSH first-use workspace', 'move any file out, then remove the directory or the home'),
      dataRow('sessions', path.join(home, 'sessions'), 'DSH session logs', 'do not delete from bsim; DSH has no session delete API'),
      dataRow('profile', dir, 'DSH profile', 'dsh plugin remove dsh-bizsim-pack; the profile stays'),
      dataRow('profile-patch', path.join(dir, 'cordis.patch.yml'), 'DSH config; setup owns its rows', 'edit the profile patch or remove the pack'),
      dataRow('pack', installed, 'installed package', 'dsh plugin remove dsh-bizsim-pack'),
      dataRow('bin', bin, 'profile bin', 'remove the pack from the profile'),
    ] : null;

    if (flags['no-port'] === true) {
      add('port', true, 'skipped by --no-port');
    } else {
      const raw = flags.port === undefined ? (setup?.port ?? DEFAULT_PORT) : flags.port;
      const port = typeof raw === 'number' ? raw : Number(raw);
      if ( flags.port === true || !Number.isInteger(port) || port < 1 || port > 65535) {
        add('port', false, `${String(raw)} is not a TCP port (1-65535)`);
      } else {
        const free = await portFree(port);
        add('port', free, `${port}${free ? ' is free' : ' is in use'}`);
      }
    }

    const errors = checks.filter((check) => !check.ok && check.level === 'error');
    const warnings = checks.filter((check) => !check.ok && check.level === 'warning');
    if (flags.json === true) {
      const payload = { home, profile, mode: setup?.profileMode ?? null, pack: installedVersion, casesRoot, port: setup?.port ?? DEFAULT_PORT, checks, ok: errors.length === 0 };
      if (dataRows) payload.data = dataRows;
      process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    } else {
      for (const check of checks) {
        const mark = check.ok ? 'PASS' : check.level === 'warning' ? 'WARN' : 'FAIL';
        process.stdout.write(`${mark} ${check.id}: ${check.detail}\n`);
      }
      if (dataRows) {
        process.stdout.write('\ndata:\n');
        for (const row of dataRows) {
          const state = row.exists ? `exists${row.mode ? ` ${row.mode}` : ''}` : 'missing';
          process.stdout.write(`  ${row.id}: ${row.path} (${state}) — ${row.owner}\n    delete: ${row.delete}\n`);
        }
        process.stdout.write('\n');
      }
      process.stdout.write(`doctor: ${errors.length === 0 ? 'PASS' : 'FAIL'}${warnings.length ? ` (${warnings.length} warning(s))` : ''}\n`);
    }
    return errors.length === 0 ? 0 : 1;
  },
};
