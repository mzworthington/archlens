/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, type ReactNode } from 'react';
import {
  getWorkspaceSurfacePolicy,
  resolveWorkspaceHost,
  type WorkspaceSurfacePolicy,
} from './workspaceSurfacePolicy';

export type OpenSourceHandler = (filepath: string) => Promise<boolean>;

const ExtensionPreviewContext = createContext(false);
const ExtensionOpenSourceContext = createContext<OpenSourceHandler | undefined>(undefined);
const ExtensionEditSchemaContext = createContext<(() => void) | undefined>(undefined);

/** Marks the VS Code map, where the first release keeps the canvas and leaves site chrome out. */
export function ExtensionPreviewProvider({
  children,
  onOpenSource,
  onEditSchema,
}: {
  children: ReactNode;
  onOpenSource?: OpenSourceHandler;
  onEditSchema?: () => void;
}) {
  return (
    <ExtensionPreviewContext.Provider value={true}>
      <ExtensionOpenSourceContext.Provider value={onOpenSource}>
        <ExtensionEditSchemaContext.Provider value={onEditSchema}>
          {children}
        </ExtensionEditSchemaContext.Provider>
      </ExtensionOpenSourceContext.Provider>
    </ExtensionPreviewContext.Provider>
  );
}

function useExtensionPreview(): boolean {
  return useContext(ExtensionPreviewContext);
}

export function useWorkspaceSurfacePolicy(): WorkspaceSurfacePolicy {
  const extensionPreview = useExtensionPreview();
  return getWorkspaceSurfacePolicy(resolveWorkspaceHost(extensionPreview));
}

export function useExtensionOpenSource(): OpenSourceHandler | undefined {
  return useContext(ExtensionOpenSourceContext);
}

export function useExtensionEditSchema(): (() => void) | undefined {
  return useContext(ExtensionEditSchemaContext);
}
