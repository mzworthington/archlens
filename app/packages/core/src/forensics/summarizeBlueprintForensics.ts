import type { NodeForensics, SystemSchema } from '../models/schema';

export interface BlueprintForensicsSummary {
  readonly hotspotCount: number;
}

function nodeHotspotCount(forensics: NodeForensics | undefined): number {
  if (!forensics) return 0;
  if (forensics.hotspotCount !== undefined) return forensics.hotspotCount;
  return forensics.classifications?.includes('hotspot') ? 1 : 0;
}

export function summarizeBlueprintForensics(schema: SystemSchema): BlueprintForensicsSummary {
  let hotspotCount = 0;
  for (const node of schema.nodes) {
    hotspotCount += nodeHotspotCount(node.forensics);
  }
  return { hotspotCount };
}
