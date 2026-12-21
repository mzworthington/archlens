import type { C4Level, SystemSchema } from '@archlens/core';
import type { MapPanel } from './panelState';

export function applyMapChrome(panel: MapPanel, schema: SystemSchema | undefined): void {
  const name = schema?.name.trim();
  panel.title = name && name.length > 0 ? name : 'Architecture map';
  if (!schema) return;
  panel.iconPath = { id: scopeIconId(schema.level) };
}

function scopeIconId(level: C4Level): string {
  switch (level) {
    case 'context':
      return 'layers';
    case 'container':
      return 'server';
    case 'component':
      return 'extensions';
    case 'code':
      return 'code';
    default: {
      const exhaustive: never = level;
      return exhaustive;
    }
  }
}
