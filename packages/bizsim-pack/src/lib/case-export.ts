import path from 'node:path'
import crypto from 'node:crypto'
import { RUN_CLI_SCRIPT } from './init.ts'
import { isSessionLogName } from './session-log.ts'
import {
  collectCaseFiles,
  isTransientLockName,
  transferCaseIdentity,
  withCaseMove,
  withExternalCaseOutput,
  withStagedCaseDir,
  writeKernelFile,
} from './case-ops.ts'
import { packIdentity } from './pack-id.ts'
import { parseJsonObject } from './read.ts'
import { readState, validateState } from './state-core.ts'
import { buildTar, readTar } from './case-tar.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'

export const MANIFEST_NAME = 'manifest.json'
const MANIFEST_SCHEMA = 1

const SKIP_NAMES = new Set(['.bsim.lock', '.git', 'node_modules'])
const SKIP_SUFFIX = ['.tmp', '.tar', '.tgz']

export interface ExportManifestFile {
  readonly path: string
  readonly bytes: number
  readonly sha256: string
}

export interface ExportManifest {
  readonly schema: number
  readonly kind: string
  readonly created_at: string
  readonly tool: string
  readonly case: {
    readonly run_id: string
    readonly run_schema_version: number | null
    readonly run_type: string
  }
  readonly pack: {
    readonly name: string
    readonly version: string
    readonly digest: string
    readonly behaviorDigest: string | null
    readonly assetsDigest: string | null
  } | null
  readonly files: ExportManifestFile[]
  readonly excluded: string[]
}

export interface ExportCaseOptions {
  readonly out?: string | null | undefined
  readonly noHistory?: boolean | undefined
  readonly force?: boolean | undefined
}

export interface ExportCaseResult {
  readonly out: string
  readonly manifest: ExportManifest
  readonly entries: number
}

function sha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

function validateManifest(manifest: unknown): ExportManifest {
  if (!isRecord(manifest)) throw new Error('manifest is not an object')
  if (manifest.schema !== MANIFEST_SCHEMA) throw new Error(`unsupported manifest schema: ${JSON.stringify(manifest.schema)}`)
  if (manifest.kind !== 'bizsim-case') throw new Error(`unexpected manifest kind: ${JSON.stringify(manifest.kind)}`)
  const caseRec = manifest.case
  if (!isRecord(caseRec) || typeof caseRec.run_id !== 'string') throw new Error('manifest has no case.run_id')
  const runId = caseRec.run_id
  if (!Array.isArray(manifest.files)) throw new Error('manifest has no files array')
  const validFiles: ExportManifestFile[] = []
  for (const file of manifest.files) {
    if (
      !isRecord(file)
      || typeof file.path !== 'string'
      || typeof file.bytes !== 'number'
      || !Number.isInteger(file.bytes)
      || !/^[a-f0-9]{64}$/.test(asText(file.sha256))
    ) {
      throw new Error('manifest has a malformed file row')
    }
    validFiles.push({ path: file.path, bytes: file.bytes, sha256: asText(file.sha256) })
  }
  let pack: ExportManifest['pack'] = null
  if (manifest.pack !== undefined && manifest.pack !== null) {
    if (!isRecord(manifest.pack)
      || typeof manifest.pack.name !== 'string' || manifest.pack.name.trim() === ''
      || typeof manifest.pack.version !== 'string' || manifest.pack.version.trim() === ''
      || typeof manifest.pack.digest !== 'string' || manifest.pack.digest.trim() === '') {
      throw new Error('manifest pack metadata is malformed')
    }
    pack = {
      name: manifest.pack.name,
      version: manifest.pack.version,
      digest: manifest.pack.digest,
      behaviorDigest: typeof manifest.pack.behaviorDigest === 'string' ? manifest.pack.behaviorDigest : null,
      assetsDigest: typeof manifest.pack.assetsDigest === 'string' ? manifest.pack.assetsDigest : null,
    }
  }
  let excluded: string[] = []
  if (manifest.excluded !== undefined) {
    if (!Array.isArray(manifest.excluded) || manifest.excluded.some((item): boolean => typeof item !== 'string')) {
      throw new Error('manifest excluded must be an array of strings')
    }
    excluded = (manifest.excluded as unknown[]).filter((item): item is string => typeof item === 'string')
  }
  return {
    schema: manifest.schema,
    kind: manifest.kind,
    created_at: asText(manifest.created_at),
    tool: asText(manifest.tool),
    case: {
      run_id: runId,
      run_schema_version: typeof caseRec.run_schema_version === 'number' ? caseRec.run_schema_version : null,
      run_type: asText(caseRec.run_type),
    },
    pack,
    files: validFiles,
    excluded,
  }
}

/**
 * Export one case to a deterministic tar with a schema-1 manifest. The source
 * is read-only; the default output is a sibling `<case>.tar`.
 */
export function exportCase(runDir: string, { out = null, noHistory = false, force = false }: ExportCaseOptions = {}): ExportCaseResult {
  const source = path.resolve(runDir)
  const state = readState(source)
  const defaultOut = path.join(path.dirname(source), `${path.basename(source)}.tar`)
  return withExternalCaseOutput(
    { caseDir: source, out, defaultOut, force, label: 'export target' },
    (_target, { write }) => {
      const files = collectCaseFiles(source, {
        skipNames: SKIP_NAMES,
        skipSuffixes: SKIP_SUFFIX,
        skipNamesMatch: name => isSessionLogName(name) || isTransientLockName(name),
        noHistory,
      }).filter(file => file.path !== MANIFEST_NAME)
      const manifest: ExportManifest = {
        schema: MANIFEST_SCHEMA,
        kind: 'bizsim-case',
        created_at: new Date().toISOString(),
        tool: (() => { const pack = packIdentity(); return `${pack.name}@${pack.version}` })(),
        case: {
          run_id: state.run_id,
          run_schema_version: state.run_schema_version ?? null,
          run_type: state.run_type,
        },
        pack: state.agent_pack
          ? {
            name: state.agent_pack.name,
            version: state.agent_pack.version,
            digest: state.agent_pack.digest,
            behaviorDigest: state.agent_pack.behaviorDigest ?? null,
            assetsDigest: state.agent_pack.assetsDigest ?? null,
          }
          : null,
        files: files.map(file => ({ path: file.path, bytes: file.data.length, sha256: sha256(file.data) })),
        excluded: ['session-log', ...[...SKIP_NAMES, MANIFEST_NAME].sort(), ...SKIP_SUFFIX.map(suffix => `*${suffix}`)],
      }
      const manifestData = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
      const entries = [{ path: MANIFEST_NAME, data: manifestData }, ...files]
      const file = write(buildTar(entries))
      return { out: file, manifest, entries: entries.length }
    },
  )
}

/** Read an exported archive, verify it, and create a new case directory. */
export function importCase(archiveFile: string, targetDir: string): { readonly target: string; readonly manifest: ExportManifest } {
  const candidate = path.resolve(targetDir)
  if (path.basename(path.dirname(candidate)) === 'runs' && !/^case-/.test(path.basename(candidate))) {
    throw new Error(`run directory inside runs/ must start with "case-": ${candidate}`)
  }
  return withCaseMove(
    {
      target: candidate,
      targetAnchor: path.basename(path.dirname(candidate)) === 'runs'
        ? path.dirname(path.dirname(path.dirname(candidate)))
        : path.dirname(path.dirname(candidate)),
      targetLabel: 'import target',
      checkCaseTarget: true,
      allowExistingEmptyDir: true,
    },
    ({ target, targetExists }) => {
      const resolvedTarget = target ?? candidate
      const entries = readTar(archiveFile)
      const manifestData = entries.get(MANIFEST_NAME)
      if (!manifestData) throw new Error(`archive has no ${MANIFEST_NAME}`)
      let manifest: ExportManifest
      let parsedManifest: unknown
      try {
        parsedManifest = JSON.parse(manifestData.toString('utf8'))
      } catch {
        // The parser text names no artifact and no repair; the manifest is the
        // thing the reader needs named (BUG-778).
        throw new Error(`case manifest in ${MANIFEST_NAME} is not valid JSON`)
      }
      try {
        manifest = validateManifest(parsedManifest)
      } catch (error) {
        throw new Error(`invalid case manifest: ${errorMessageOf(error)}`)
      }
      const listed = new Set<string>()
      for (const file of manifest.files) {
        if (file.path === MANIFEST_NAME) throw new Error('manifest must not list itself')
        const data = entries.get(file.path)
        if (!data) throw new Error(`manifest names a missing file: ${file.path}`)
        if (data.length !== file.bytes) throw new Error(`file size mismatch: ${file.path}`)
        if (sha256(data) !== file.sha256) throw new Error(`file hash mismatch: ${file.path}`)
        listed.add(file.path)
      }
      for (const rel of entries.keys()) {
        if (rel !== MANIFEST_NAME && !listed.has(rel)) throw new Error(`archive contains an unlisted file: ${rel}`)
      }
      if (!entries.has('state.json') || !entries.has('RUN_RECORD.md')) {
        throw new Error('archive is not a case: state.json and RUN_RECORD.md are required')
      }
      const stateEntry = entries.get('state.json')
      if (!stateEntry) throw new Error('archive is not a case: state.json and RUN_RECORD.md are required')
      const stateParsed = parseJsonObject(stateEntry.toString('utf8'), 'state.json')
      if (!stateParsed.ok) {
        throw new Error(`archive state.json is not valid JSON: ${stateParsed.error.message}`)
      }
      const state: unknown = stateParsed.value
      if (stateParsed.value.run_id !== manifest.case.run_id) {
        throw new Error(`manifest run id ${manifest.case.run_id} does not match state run id ${asText(stateParsed.value.run_id)}`)
      }
      if (!validateState(state)) throw new Error('invalid archive state.json')
      const importedState = transferCaseIdentity(state, { bumpMeta: false })
      const importedStateData = Buffer.from(`${JSON.stringify(importedState, null, 2)}\n`, 'utf8')
      withStagedCaseDir(
        { target: resolvedTarget, prefix: `.${path.basename(resolvedTarget)}.import-`, replaceEmptyTarget: targetExists },
        (staging) => {
          for (const file of manifest.files) {
            const basename = path.posix.basename(file.path)
            if (isSessionLogName(basename) || /^session\.jsonl(?:\.zstd)?$/.test(basename)) continue
            const filePath = path.join(staging, file.path)
            const data = file.path === 'state.json' ? importedStateData : (entries.get(file.path) ?? Buffer.alloc(0))
            const mode = file.path === 'bin/bsim' && data.equals(Buffer.from(RUN_CLI_SCRIPT, 'utf8')) ? 0o755 : 0o644
            writeKernelFile(filePath, data, mode)
          }
        },
      )
      return { target: resolvedTarget, manifest }
    },
  )
}
