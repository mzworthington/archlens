import { describe, expect, it } from 'vitest';
import {
  BLANK_CANVAS_ZOOM,
  fitViewPadding,
  formatZoomPercent,
  viewportForLoadedDiagram,
} from './diagramViewport';

describe('viewportForLoadedDiagram', () => {
  it('zooms an empty canvas out instead of fitting a vacant view', () => {
    expect(viewportForLoadedDiagram(0)).toEqual({ kind: 'blank', zoom: BLANK_CANVAS_ZOOM });
    expect(BLANK_CANVAS_ZOOM).toBeLessThan(1);
  });

  it('fits nodes React Flow has not measured, because only on-screen cards get a size', () => {
    expect(viewportForLoadedDiagram(4)).toMatchObject({
      kind: 'fit',
      includeHiddenNodes: true,
    });
  });

  it('fits populated diagrams without zooming a single node to maxZoom', () => {
    expect(viewportForLoadedDiagram(1)).toEqual({
      kind: 'fit',
      padding: '12%',
      maxZoom: 1.15,
      includeHiddenNodes: true,
    });
    expect(viewportForLoadedDiagram(12)).toEqual({
      kind: 'fit',
      padding: '12%',
      maxZoom: 1.15,
      includeHiddenNodes: true,
    });
  });

  it('expresses fit padding as a viewport percent because React Flow 13 treats numbers as pixels', () => {
    expect(fitViewPadding(0.12)).toBe('12%');
    expect(fitViewPadding(0.25)).toBe('25%');
    expect(fitViewPadding(0.35)).toBe('35%');
  });
});

describe('formatZoomPercent', () => {
  it('rounds React Flow zoom to a whole percent', () => {
    expect(formatZoomPercent(0.55)).toBe('55%');
    expect(formatZoomPercent(1)).toBe('100%');
    expect(formatZoomPercent(1.249)).toBe('125%');
  });
});
