import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ComponentCatalog } from './ComponentCatalog';

describe('ComponentCatalog', () => {
  it('does not offer Code Module as a creatable node type', () => {
    render(<ComponentCatalog onAddNode={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /code module/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /component/i })).toBeInTheDocument();
  });
});
