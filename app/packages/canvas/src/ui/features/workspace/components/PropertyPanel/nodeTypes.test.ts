import { describe, expect, it } from 'vitest';
import { NODE_TYPES } from './nodeTypes';

describe('NODE_TYPES', () => {
  it('lists interface in the component catalog', () => {
    expect(NODE_TYPES).toEqual(
      expect.arrayContaining([{ type: 'interface', label: 'Interface', icon: expect.any(Object) }])
    );
  });
});
