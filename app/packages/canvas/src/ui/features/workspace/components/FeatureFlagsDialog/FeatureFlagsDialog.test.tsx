import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  ADVICELENS_CHAOSLENS_FLAG_ID,
  FEATURE_FLAGS,
} from '../../../../../application/navigation/featureGate';
import { FeatureFlagsDialog } from './FeatureFlagsDialog';

describe('FeatureFlagsDialog', () => {
  it('renders switches for catalogued feature flags', () => {
    expect(FEATURE_FLAGS.length).toBeGreaterThan(0);
    render(<FeatureFlagsDialog isOpen onClose={() => undefined} />);

    expect(screen.getByRole('dialog', { name: 'Feature flags' })).toBeInTheDocument();
    expect(screen.getByTestId(`feature-flag-${ADVICELENS_CHAOSLENS_FLAG_ID}`)).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    render(<FeatureFlagsDialog isOpen={false} onClose={() => undefined} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
