import { describe, expect, it } from 'vitest';
import { listSelectionResource } from './listSelection';

describe('list selection for new diagram', () => {
  it('uses the selected Systems row when the plus command has no resource', () => {
    const selected = { path: '/repo/.archlens/blueprints/orders.yaml' };

    expect(listSelectionResource(undefined, undefined, [selected])).toEqual(selected);
  });
});
