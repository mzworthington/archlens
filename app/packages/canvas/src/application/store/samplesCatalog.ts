import sampleReposConfig from '../../../../../../scripts/blueprint-sample-repos.json';
import { SAMPLES_ENTITY_REF } from './samplesWorkspace';

export interface SampleCatalogItem {
  id: string;
  entityRef: string;
  name: string;
  description: string;
  techStacks: string[];
  repo?: string;
}

type RawSampleRepoEntry = {
  id: string;
  name?: string;
  entityRef?: string;
  description?: string;
  techStacks?: string[];
  repo?: string;
  contextDeclaration?: {
    name?: string;
    description?: string;
    systems?: Array<{ entityRef?: string }>;
  };
};

const ARCHLENS_SAMPLE_ITEM: SampleCatalogItem = {
  id: SAMPLES_ENTITY_REF,
  entityRef: SAMPLES_ENTITY_REF,
  name: 'ArchLens',
  description:
    'Self-scanned ArchLens workspace — TraceLens forensics, interactive canvas, CLI, and core engine.',
  techStacks: ['TypeScript', 'React', 'Vite', 'Rust', 'WebAssembly', 'Tree-sitter'],
  repo: 'https://github.com/mzworthington/archlens',
};

function normalizeSampleRepoEntry(entry: RawSampleRepoEntry): SampleCatalogItem {
  const entityRef =
    entry.entityRef?.trim() ||
    entry.contextDeclaration?.systems?.[0]?.entityRef?.trim() ||
    entry.id;
  const name = entry.name?.trim() || entry.contextDeclaration?.name?.trim() || entry.id;
  const description =
    entry.description?.trim() || entry.contextDeclaration?.description?.trim() || '';
  const techStacks = Array.isArray(entry.techStacks)
    ? entry.techStacks.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];

  return {
    id: entry.id,
    entityRef,
    name,
    description,
    techStacks,
    repo: entry.repo,
  };
}

function isMzWorthingtonRepo(repoUrl?: string): boolean {
  if (!repoUrl) return false;
  return /^https?:\/\/github\.com\/mzworthington\//i.test(repoUrl);
}

/** Single-source list of samples: ArchLens plus entries from `scripts/blueprint-sample-repos.json`, with `mzworthington` repos first. */
export function listSampleCatalogItems(): SampleCatalogItem[] {
  const configured = (sampleReposConfig as RawSampleRepoEntry[]).map(normalizeSampleRepoEntry);
  const all = [ARCHLENS_SAMPLE_ITEM, ...configured];
  return [
    ...all.filter(item => isMzWorthingtonRepo(item.repo)),
    ...all.filter(item => !isMzWorthingtonRepo(item.repo)),
  ];
}
