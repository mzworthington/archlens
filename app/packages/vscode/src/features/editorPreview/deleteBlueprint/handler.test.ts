import { describe, expect, it } from 'vitest';
import { checkout, host } from '../testHost';
import { deleteBlueprint } from './handler';

describe('delete blueprint command', () => {
  it('deletes the selected blueprint file when confirmed', async () => {
    const editor = host({
      trusted: true,
      selectedPath: '/repo/blueprints/checkout.yaml',
      files: [{ path: '/repo/blueprints/checkout.yaml', content: checkout }],
      deleteConfirmed: true,
    });

    await deleteBlueprint(editor);

    expect(editor.written).toEqual([{ path: '/repo/blueprints/checkout.yaml' }]);
  });
});
