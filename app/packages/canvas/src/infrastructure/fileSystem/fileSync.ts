import type { FileSystemPort, WorkspacePort } from '../../core';

function hasSaveFilePicker(
  win: Window
): win is Window & { showSaveFilePicker: NonNullable<Window['showSaveFilePicker']> } {
  return typeof win.showSaveFilePicker === 'function';
}

function hasOpenFilePicker(
  win: Window
): win is Window & { showOpenFilePicker: NonNullable<Window['showOpenFilePicker']> } {
  return typeof win.showOpenFilePicker === 'function';
}

function hasDirectoryPicker(
  win: Window
): win is Window & { showDirectoryPicker: NonNullable<Window['showDirectoryPicker']> } {
  return typeof win.showDirectoryPicker === 'function';
}

/**
 * Local File Sync utilities implementing the File System Access API
 * and providing a standard download fallback.
 */
export const BrowserFileSystemAdapter: FileSystemPort = {
  /**
   * Saves a YAML string directly to the local filesystem using showSaveFilePicker
   * or downloads it as a fallback.
   */
  saveSchema: async (yamlContent: string, fileName: string) => {
    try {
      if (hasSaveFilePicker(window)) {
        const handle = await window.showSaveFilePicker({
          suggestedName: fileName,
          types: [
            {
              description: 'YAML Schema Files',
              accept: { 'text/yaml': ['.yaml', '.yml'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(yamlContent);
        await writable.close();
        const file = await handle.getFile();
        const content = await file.text();
        return { fileName: handle.name || fileName, content };
      } else {
        const blob = new Blob([yamlContent], { type: 'text/yaml;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        return { fileName, content: yamlContent };
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        return null;
      }
      throw e;
    }
  },

  /**
   * Reads a YAML string from the local filesystem using showOpenFilePicker
   * or fallback file input.
   */
  loadSchema: async (): Promise<string | null> => {
    try {
      if (hasOpenFilePicker(window)) {
        const [handle] = await window.showOpenFilePicker({
          types: [
            {
              description: 'YAML Schema Files',
              accept: { 'text/yaml': ['.yaml', '.yml'] },
            },
          ],
        });
        const file = await handle.getFile();
        const content = await file.text();
        return content;
      } else {
        return new Promise(resolve => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.yaml,.yml';
          let settled = false;
          const finish = (value: string | null) => {
            if (settled) return;
            settled = true;
            resolve(value);
          };
          input.addEventListener('change', async () => {
            const file = input.files?.[0];
            if (!file) {
              finish(null);
              return;
            }
            try {
              finish(await file.text());
            } catch {
              finish(null);
            }
          });
          input.addEventListener('cancel', () => finish(null));
          input.click();
        });
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        return null;
      }
      throw e;
    }
  },
};

let activeDirectoryHandle: FileSystemDirectoryHandle | null = null;

/**
 * Concrete implementation of WorkspacePort using native File System Access API
 */
export const BrowserWorkspaceAdapter: WorkspacePort = {
  selectDirectory: async (): Promise<boolean> => {
    try {
      if (hasDirectoryPicker(window)) {
        activeDirectoryHandle = await window.showDirectoryPicker({
          mode: 'readwrite',
        });
        return true;
      }
      return false;
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        return false;
      }
      throw e;
    }
  },

  readFile: async (relativePath: string): Promise<string> => {
    if (!activeDirectoryHandle) {
      throw new Error('No workspace directory active');
    }
    const parts = relativePath.split('/').filter(p => p && p !== '.');
    let currentHandle: FileSystemDirectoryHandle = activeDirectoryHandle;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (part === '..') {
        continue;
      }
      currentHandle = await currentHandle.getDirectoryHandle(part, { create: false });
    }

    const fileName = parts[parts.length - 1];
    const fileHandle = await currentHandle.getFileHandle(fileName!, { create: false });
    const file = await fileHandle.getFile();
    return await file.text();
  },

  writeFile: async (relativePath: string, content: string): Promise<boolean> => {
    if (!activeDirectoryHandle) {
      throw new Error('No workspace directory active');
    }
    try {
      const parts = relativePath.split('/').filter(p => p && p !== '.');
      let currentHandle: FileSystemDirectoryHandle = activeDirectoryHandle;

      for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];
        if (part === '..') continue;
        currentHandle = await currentHandle.getDirectoryHandle(part!, { create: true });
      }

      const fileName = parts[parts.length - 1];
      const fileHandle = await currentHandle.getFileHandle(fileName!, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(content);
      await writable.close();
      return true;
    } catch (e) {
      console.error('Failed to write relative file to directory handle', e);
      return false;
    }
  },

  getDirectoryName: (): string => {
    return activeDirectoryHandle ? activeDirectoryHandle.name : '';
  },

  hasPermission: async (): Promise<boolean> => {
    if (!activeDirectoryHandle) return false;
    const opts = { mode: 'readwrite' as const };
    try {
      if ((await activeDirectoryHandle.queryPermission(opts)) === 'granted') {
        return true;
      }
      if ((await activeDirectoryHandle.requestPermission(opts)) === 'granted') {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  },

  readDirectoryFiles: async (): Promise<Array<{ name: string; content: string }>> => {
    if (!activeDirectoryHandle) {
      throw new Error('No workspace directory active');
    }
    const files = await scanDirectory(activeDirectoryHandle, '', activeDirectoryHandle.name);
    const defaultPrefix = '.archlens/blueprints/';
    const defaultFiles = files.filter(file => file.name.startsWith(defaultPrefix));
    return defaultFiles.length > 0 ? defaultFiles : files;
  },
};

function shouldScanDirectory(
  name: string,
  pickedRootName: string,
  relativePrefix: string
): boolean {
  if (name === 'node_modules') return false;
  if (name.startsWith('.') && name !== '.archlens') return false;
  if (relativePrefix === '' && name === 'blueprints' && pickedRootName !== 'blueprints') {
    return false;
  }
  return true;
}

async function scanDirectory(
  dirHandle: FileSystemDirectoryHandle,
  relativePrefix = '',
  pickedRootName = dirHandle.name
): Promise<Array<{ name: string; content: string }>> {
  const files: Array<{ name: string; content: string }> = [];
  for await (const entry of dirHandle.values()) {
    const relativePath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name;
    if (entry.kind === 'file') {
      if (entry.name.endsWith('.yaml') || entry.name.endsWith('.yml')) {
        const file = await entry.getFile();
        const content = await file.text();
        files.push({ name: relativePath, content });
      }
    } else if (entry.kind === 'directory') {
      if (shouldScanDirectory(entry.name, pickedRootName, relativePrefix)) {
        const subFiles = await scanDirectory(entry, relativePath, pickedRootName);
        files.push(...subFiles);
      }
    }
  }
  return files;
}
