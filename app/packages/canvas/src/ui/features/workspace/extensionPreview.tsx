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

/** Marks the VS Code map, where the first release keeps the canvas and leaves site chrome out. */
export function ExtensionPreviewProvider({
  children,
  onOpenSource,
}: {
  children: ReactNode;
  onOpenSource?: OpenSourceHandler;
}) {
  return (
    <ExtensionPreviewContext.Provider value={true}>
      <ExtensionOpenSourceContext.Provider value={onOpenSource}>
        {children}
      </ExtensionOpenSourceContext.Provider>
    </ExtensionPreviewContext.Provider>
  );
}

function useExtensionPreview(): boolean {
  return useContext(ExtensionPreviewContext);
}

export function useWorkspaceSurfacePolicy(): WorkspaceSurfacePolicy {
  return getWorkspaceSurfacePolicy(resolveWorkspaceHost(useExtensionPreview()));
}

export function useExtensionOpenSource(): OpenSourceHandler | undefined {
  return useContext(ExtensionOpenSourceContext);
}
