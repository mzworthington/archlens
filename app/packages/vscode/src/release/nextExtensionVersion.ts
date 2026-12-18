import { readFileSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

type ExtensionVersion = {
  major: number;
  minor: number;
  patch: number;
};

const versionPattern = /^(\d+)\.(\d+)\.(\d+)$/;

function parseExtensionVersion(value: string): ExtensionVersion {
  const match = versionPattern.exec(value.trim());
  if (!match) {
    throw new Error(`Extension version must be major.minor.patch: ${value}`);
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function formatExtensionVersion(version: ExtensionVersion): string {
  return `${version.major}.${version.minor}.${version.patch}`;
}

function compareExtensionVersions(left: ExtensionVersion, right: ExtensionVersion): number {
  if (left.major !== right.major) return left.major - right.major;
  if (left.minor !== right.minor) return left.minor - right.minor;
  return left.patch - right.patch;
}

function highest(published: readonly string[]): ExtensionVersion | undefined {
  if (published.length === 0) return undefined;
  const versions = published.map(parseExtensionVersion);
  const first = versions[0];
  if (!first) return undefined;
  return versions.reduce((best, version) => {
    return compareExtensionVersions(version, best) > 0 ? version : best;
  }, first);
}

function isNewerLine(floor: ExtensionVersion, latest: ExtensionVersion): boolean {
  if (floor.major !== latest.major) return floor.major > latest.major;
  return floor.minor > latest.minor;
}

export type ExtensionChannel = 'pre-release' | 'stable';

/**
 * package.json owns major and minor. The workflow run owns the patch:
 * pre-release is the odd patch `runNumber * 2 - 1`, and stable is the next
 * even patch. The next run leaves that even patch free.
 */
export function extensionVersionForRun(
  base: string,
  runNumber: number,
  channel: ExtensionChannel
): string {
  if (!Number.isInteger(runNumber) || runNumber < 1) {
    throw new Error(`Workflow run number must be a positive integer: ${runNumber}`);
  }
  const floor = parseExtensionVersion(base);
  const patch = channel === 'stable' ? runNumber * 2 : runNumber * 2 - 1;
  return formatExtensionVersion({ major: floor.major, minor: floor.minor, patch });
}

/**
 * package.json owns major and minor. A higher major.minor than the Marketplace
 * is published as written. On the live line, the patch is one higher than the
 * highest published patch.
 */
export function nextExtensionVersion(base: string, published: readonly string[]): string {
  const floor = parseExtensionVersion(base);
  const latest = highest(published);
  if (!latest || isNewerLine(floor, latest)) return formatExtensionVersion(floor);

  const line =
    floor.major === latest.major && floor.minor === latest.minor
      ? { major: floor.major, minor: floor.minor, patch: Math.max(floor.patch, latest.patch) }
      : latest;
  return formatExtensionVersion({ major: line.major, minor: line.minor, patch: line.patch + 1 });
}

export type StableReleaseDecision =
  { action: 'publish'; version: string } | { action: 'skip'; latest: string };

/** Publish the even patch after this pre-release. A newer listing skips. A gallery that has not caught up still publishes. */
export function stableReleaseDecision(
  preReleaseVersion: string,
  published: readonly string[]
): StableReleaseDecision {
  const expected = parseExtensionVersion(preReleaseVersion);
  const latest = highest(published);
  if (latest && compareExtensionVersions(latest, expected) > 0) {
    return { action: 'skip', latest: formatExtensionVersion(latest) };
  }
  return {
    action: 'publish',
    version: formatExtensionVersion({
      major: expected.major,
      minor: expected.minor,
      patch: expected.patch + 1,
    }),
  };
}

type GalleryVersion = { version?: unknown };
type GalleryExtension = { versions?: GalleryVersion[] };
type GalleryResult = { extensions?: GalleryExtension[] };
type GalleryBody = { results?: GalleryResult[] };

export function extensionVersionsFromGallery(body: unknown): string[] {
  if (!body || typeof body !== 'object') {
    throw new Error('Marketplace response is empty');
  }
  const results = (body as GalleryBody).results;
  const extension = results?.[0]?.extensions?.[0];
  const versions = extension?.versions;
  if (!versions || versions.length === 0) {
    throw new Error('Marketplace response did not include a published version');
  }
  return versions.map(entry => {
    if (typeof entry.version !== 'string' || !versionPattern.test(entry.version)) {
      throw new Error(`Marketplace version is not major.minor.patch: ${String(entry.version)}`);
    }
    return entry.version;
  });
}

const galleryUrl =
  'https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery?api-version=7.1-preview.1';

type PackageManifest = {
  publisher: string;
  name: string;
  version: string;
};

async function publishedVersions(extensionId: string): Promise<string[]> {
  const response = await fetch(galleryUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json;api-version=7.1-preview.1',
    },
    body: JSON.stringify({
      filters: [{ criteria: [{ filterType: 7, value: extensionId }] }],
      flags: 1,
    }),
  });
  if (!response.ok) {
    throw new Error(`Marketplace query failed: ${response.status}`);
  }
  return extensionVersionsFromGallery(await response.json());
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function staysInside(root: string, target: string): boolean {
  const fromRoot = relative(root, target);
  return fromRoot !== '' && !fromRoot.startsWith('..') && !isAbsolute(fromRoot);
}

export function resolvePackageManifestPath(packagePath: string, cwd = process.cwd()): string {
  const trimmed = packagePath.trim();
  if (!trimmed) {
    throw new Error('Package manifest path is empty');
  }
  const root = realpathSync(resolve(cwd));
  const candidate = resolve(root, trimmed);
  if (!staysInside(root, candidate)) {
    throw new Error(`Package manifest path is outside the working directory: ${packagePath}`);
  }
  if (basename(candidate) !== 'package.json') {
    throw new Error(`Package manifest must be named package.json: ${packagePath}`);
  }
  let resolved: string;
  try {
    resolved = realpathSync(candidate);
  } catch {
    throw new Error(`Package manifest is missing: ${packagePath}`);
  }
  if (!staysInside(root, resolved) || basename(resolved) !== 'package.json') {
    throw new Error(`Package manifest path is outside the working directory: ${packagePath}`);
  }
  return resolved;
}

async function runCli(packagePath: string): Promise<void> {
  const manifest = JSON.parse(
    readFileSync(resolvePackageManifestPath(packagePath), 'utf8')
  ) as PackageManifest;
  const extensionId = `${manifest.publisher}.${manifest.name}`;
  const runNumber = positiveInt(process.env.ARCHLENS_VSIX_RUN_NUMBER, 0);
  if (!Number.isInteger(runNumber) || runNumber < 1) {
    throw new Error('ARCHLENS_VSIX_RUN_NUMBER is required');
  }
  const requireLatest = process.env.ARCHLENS_VSIX_REQUIRE_LATEST ?? '';
  if (!requireLatest) {
    process.stdout.write(extensionVersionForRun(manifest.version, runNumber, 'pre-release'));
    return;
  }

  const decision = stableReleaseDecision(requireLatest, await publishedVersions(extensionId));
  switch (decision.action) {
    case 'publish':
      process.stdout.write(decision.version);
      return;
    case 'skip':
      console.error(`SUPERSEDED latest=${decision.latest} expected=${requireLatest}`);
      process.exit(10);
      break;
    default: {
      const unreachable: never = decision;
      throw new Error(`Unknown stable decision: ${JSON.stringify(unreachable)}`);
    }
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  const packagePath = process.argv[2];
  if (!packagePath) {
    console.error('Usage: nextExtensionVersion.ts <package.json>');
    process.exit(1);
  }
  runCli(packagePath).catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
