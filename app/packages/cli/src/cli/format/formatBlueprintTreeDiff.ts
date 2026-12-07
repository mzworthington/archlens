import pc from 'picocolors';
import type { BlueprintTreeDiff, DiffTraceLensRiskSummary } from '@archlens/core';
import { blueprintTreeDiffHasChanges } from '@archlens/core';
import type { DiffOutputFormat } from '../help/flagCatalog';

function formatMarkdownTreeDiff(
  treeDiff: BlueprintTreeDiff,
  traceLensRisk?: DiffTraceLensRiskSummary
): string {
  if (
    !blueprintTreeDiffHasChanges(treeDiff) &&
    (!traceLensRisk || traceLensRisk.changedRiskNodes.length === 0)
  ) {
    return '## ArchLens Blueprint Diff\n\nNo structural or TraceLens risk changes detected.\n';
  }

  const lines: string[] = ['## ArchLens Blueprint Diff', ''];
  for (const file of treeDiff.files) {
    if (file.status === 'unchanged') continue;
    lines.push(`- **\`${file.relativePath}\`** (${file.status})`);
    if (!file.diff) continue;
    for (const node of file.diff.nodes.added) {
      lines.push(`  - \`+\` node \`${node.entityRef}\` (${node.name})`);
    }
    for (const node of file.diff.nodes.deleted) {
      lines.push(`  - \`-\` node \`${node.entityRef}\` (${node.name})`);
    }
    for (const { current } of file.diff.nodes.modified) {
      lines.push(`  - \`~\` node \`${current.entityRef}\``);
    }
    for (const dep of file.diff.dependencies.added) {
      lines.push(`  - \`+\` dep \`${dep.fromRef}\` -> \`${dep.toRef}\` (${dep.type})`);
    }
    for (const dep of file.diff.dependencies.deleted) {
      lines.push(`  - \`-\` dep \`${dep.fromRef}\` -> \`${dep.toRef}\` (${dep.type})`);
    }
  }

  if (traceLensRisk && traceLensRisk.changedRiskNodes.length > 0) {
    lines.push(
      '',
      `### TraceLens risk in changed nodes (${traceLensRisk.hotspotCount} hotspot · ${traceLensRisk.busFactorCount} bus factor · ${traceLensRisk.hiddenCouplingCount} hidden coupling)`,
      '',
      '| Entity | Refactor score | Signals |',
      '| --- | ---: | --- |'
    );
    for (const node of traceLensRisk.changedRiskNodes.slice(0, 10)) {
      const tags = [
        node.isHotspot ? 'HOT' : null,
        node.isBusFactorRisk ? 'BUS FACTOR' : null,
        node.hiddenCouplingCount > 0 ? `COUPLED(${node.hiddenCouplingCount})` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      lines.push(
        `| ${node.name} (\`${node.entityRef}\`) | ${Math.round(node.refactorScore)} | ${tags || '—'} |`
      );
    }
  }

  return `${lines.join('\n')}\n`;
}

export function formatBlueprintTreeDiff(
  treeDiff: BlueprintTreeDiff,
  format: DiffOutputFormat,
  traceLensRisk?: DiffTraceLensRiskSummary
): string {
  if (format === 'json') {
    const payload = traceLensRisk ? { ...treeDiff, traceLensRisk } : treeDiff;
    return `${JSON.stringify(payload, null, 2)}\n`;
  }

  if (format === 'markdown') {
    return formatMarkdownTreeDiff(treeDiff, traceLensRisk);
  }

  if (!blueprintTreeDiffHasChanges(treeDiff)) {
    return pc.green('✔ No structural differences between blueprint trees.\n');
  }

  const lines = [pc.yellow('△ Blueprint tree differences:\n')];
  for (const file of treeDiff.files) {
    if (file.status === 'unchanged') continue;
    lines.push(`  ${pc.bold(file.relativePath)} ${pc.dim(`(${file.status})`)}`);
    if (!file.diff) continue;

    for (const node of file.diff.nodes.added) {
      lines.push(`    ${pc.green('+')} node ${node.entityRef} (${node.name})`);
    }
    for (const node of file.diff.nodes.deleted) {
      lines.push(`    ${pc.red('-')} node ${node.entityRef} (${node.name})`);
    }
    for (const { original, current } of file.diff.nodes.modified) {
      lines.push(`    ${pc.yellow('~')} node ${current.entityRef}`);
      if (original.name !== current.name) {
        lines.push(`      name: ${original.name} -> ${current.name}`);
      }
      if (original.type !== current.type) {
        lines.push(`      type: ${original.type} -> ${current.type}`);
      }
    }
    for (const dep of file.diff.dependencies.added) {
      lines.push(`    ${pc.green('+')} dep ${dep.fromRef} -> ${dep.toRef} (${dep.type})`);
    }
    for (const dep of file.diff.dependencies.deleted) {
      lines.push(`    ${pc.red('-')} dep ${dep.fromRef} -> ${dep.toRef} (${dep.type})`);
    }
  }

  if (traceLensRisk && traceLensRisk.changedRiskNodes.length > 0) {
    lines.push('');
    lines.push(
      pc.cyan(
        `TraceLens risk in changed nodes (${traceLensRisk.hotspotCount} hotspot, ${traceLensRisk.busFactorCount} bus-factor, ${traceLensRisk.hiddenCouplingCount} hidden coupling):`
      )
    );
    for (const node of traceLensRisk.changedRiskNodes.slice(0, 10)) {
      const tags = [
        node.isHotspot ? 'HOT' : null,
        node.isBusFactorRisk ? 'BUS FACTOR' : null,
        node.hiddenCouplingCount > 0 ? `COUPLED(${node.hiddenCouplingCount})` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      lines.push(
        `  ${node.name} (${node.entityRef}) — score ${Math.round(node.refactorScore)}${tags ? ` [${tags}]` : ''}`
      );
    }
  }

  return `${lines.join('\n')}\n`;
}
