import React, { useRef } from 'react';
import { useModalFocusTrap } from '../../a11y/useModalFocusTrap';
import { CollabDialogPortal } from '../../features/workspace/components/CollabNameDialog/CollabDialogPortal';

export interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  /** Human-readable label shown in the navigation breadcrumb stack. */
  label: string;
  labelledBy?: string;
  testId?: string;
  zIndexClass?: string;
  dismissOnBackdrop?: boolean;
  keepMounted?: boolean;
  portal?: boolean;
  overflowYAuto?: boolean;
  children: React.ReactNode;
}

/**
 * Shared modal container that standardizes dialog ARIA attributes, backdrop
 * dismissal, focus trapping, Escape handling, and browser Back-button closing.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  onClose,
  label,
  labelledBy,
  testId,
  zIndexClass = 'z-[100]',
  dismissOnBackdrop = true,
  keepMounted = false,
  portal = false,
  overflowYAuto = false,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose, label);

  if (!isOpen && !keepMounted) return null;

  const rootVisibility = keepMounted ? (isOpen ? 'visible' : 'invisible pointer-events-none') : '';
  const backdropVisibility = keepMounted
    ? `transition-opacity duration-300 ${isOpen ? 'opacity-100 cursor-pointer' : 'opacity-0 pointer-events-none'}`
    : dismissOnBackdrop
      ? 'cursor-pointer'
      : '';

  const content = (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className={`fixed inset-0 ${zIndexClass} ${rootVisibility}`.trim()}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      data-testid={testId}
      inert={keepMounted && !isOpen ? true : undefined}
    >
      {dismissOnBackdrop ? (
        <button
          type="button"
          aria-label="Dismiss"
          className={`fixed inset-0 bg-[#020617]/80 backdrop-blur-sm border-0 p-0 ${backdropVisibility}`.trim()}
          onClick={onClose}
        />
      ) : (
        <div className="fixed inset-0 bg-[#020617]/80 backdrop-blur-sm" />
      )}

      <div
        className={`fixed inset-0 flex items-center justify-center p-4 pointer-events-none${
          overflowYAuto ? ' overflow-y-auto' : ''
        }`}
      >
        {children}
      </div>
    </div>
  );

  return portal ? <CollabDialogPortal>{content}</CollabDialogPortal> : content;
};
