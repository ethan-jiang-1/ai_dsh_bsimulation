import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { allowFlags } from '../args.mjs';
import {
  DEFAULT_PORT,
  DEFAULT_PROFILE,
  currentPack,
  dshInvocation,
  dshVersion,
  installedPackDir,
  profileDir,
  profileManifest,
  readJson,
  readSetup,
  resolveHome,
} from '../env.mjs';

function portFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, '127.0.0.1');
  });
}

function writable(dir) {
  try {
    fs.accessSync(fs.existsSync(dir) ? dir : path.dirname(dir), fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export const doctor = {
  usage: 'bsim doctor [--home <dir>] [--profile <name>] [--port <n>] [--dsh <path>] [--no-port] [--json]',
  async run({ flags }) {
    allowFlags(flags, ['home', 'profile', 'port', 'dsh', 'no-port', 'json']);
    const home = resolveHome(flags);
    const setup = readSetup(home);
    const profile = flags.profile ?? setup?.profile ?? DEFAULT_PROFILE;
    const port = flags.port === undefined ? (setup?.port ?? DEFAULT_PORT) : Number(flags.port);
    const checks = [];
    const add = (id, ok, detail, level = 'error') => checks.push({ id, ok, detail, level });

    add('home', fs.existsSync(home), home);
    const invocation = dshInvocation(flags);
    const version = dshVersion(invocation);
    add('dsh', Boolean(version), version ?? `${invocation.file} --version failed; install DSH or pass --dsh`);

    const dir = profileDir(home, profile);
    const manifest = profileManifest(home, profile);
    add('profile', Boolean(manifest), manifest ? dir : `${dir} has no package.json`);
    const bundles = manifest?.dsh?.profile?.bundles ?? [];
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
    if (fs.existsSync(installedManifest)) {
      installedVersion = readJson(installedManifest).version;
      add('pack-installed', true, `${installedVersion}`);
      const current = currentPack().identity;
      if (installedVersion !== current.version) {
        add('pack-version', false, `profile has ${installedVersion}, this bsim is ${current.version}`, 'warning');
      } else {
        add('pack-version', true, `matches this bsim (${current.version})`);
      }
      if (setup?.pack) {
        const recorded = `${setup.pack.name}@${setup.pack.version}`;
        const same = setup.pack.name === 'dsh-bizsim-pack' && setup.pack.version === installedVersion;
        add('setup-pack', same, same
          ? `setup.json records ${recorded}`
          : `setup.json records ${recorded}, installed ${installedVersion}; rerun bsim setup`, 'warning');
      }
    } else {
      add('pack-installed', false, `${installedManifest} missing; reinstall the pack`);
    }

    const bin = path.join(profileDir(home, profile), 'node_modules', '.bin', 'bsim');
    add('pack-bin', fs.existsSync(bin), bin);

    const workspaceDocuments = setup?.workspaceDocuments ?? path.join(home, 'workspace-documents');
    // A recorded setup owns this as an error; a manual profile only gets a
    // warning so the distribution doctor does not fail an existing profile.
    add('workspace-documents', fs.existsSync(workspaceDocuments) && writable(workspaceDocuments), workspaceDocuments, setup?.workspaceDocuments ? 'error' : 'warning');

    const casesRoot = setup?.casesRoot ?? process.env.BSIM_CASES ?? path.join(home, 'cases');
    add('cases-root', writable(casesRoot), casesRoot);
    if (setup?.casesRoot && process.env.BSIM_CASES && path.resolve(setup.casesRoot) !== path.resolve(process.env.BSIM_CASES)) {
      add('cases-env', false, `BSIM_CASES=${process.env.BSIM_CASES} differs from setup ${setup.casesRoot}`, 'warning');
    } else {
      add('cases-env', true, process.env.BSIM_CASES ?? 'not set; using setup/default');
    }

    if (flags['no-port'] !== true) {
      const free = await portFree(port);
      add('port', free, `${port}${free ? ' is free' : ' is in use'}`);
    } else {
      add('port', true, 'skipped by --no-port');
    }

    const errors = checks.filter((check) => !check.ok && check.level === 'error');
    const warnings = checks.filter((check) => !check.ok && check.level === 'warning');
    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify({ home, profile, pack: installedVersion, casesRoot, port, checks, ok: errors.length === 0 }, null, 2)}\n`);
    } else {
      for (const check of checks) {
        const mark = check.ok ? 'PASS' : check.level === 'warning' ? 'WARN' : 'FAIL';
        process.stdout.write(`${mark} ${check.id}: ${check.detail}\n`);
      }
      process.stdout.write(`doctor: ${errors.length === 0 ? 'PASS' : 'FAIL'}${warnings.length ? ` (${warnings.length} warning(s))` : ''}\n`);
    }
    return errors.length === 0 ? 0 : 1;
  },
};
