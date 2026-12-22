import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(directory: string): string[] {
  const entries = readdirSync(directory);
  return entries.flatMap(entry => {
    const fullPath = path.join(directory, entry);
    if (statSync(fullPath).isDirectory()) return sourceFiles(fullPath);
    return fullPath.endsWith('.ts') &&
      !fullPath.endsWith('.test.ts') &&
      !fullPath.endsWith('Fake.ts') &&
      !fullPath.endsWith('testHost.ts')
      ? [fullPath]
      : [];
  });
}

describe('marketplace pre-release', () => {
  const manifest = JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')) as {
    name: string;
    displayName: string;
    publisher: string;
    preview?: boolean;
    pricing?: string;
    private: boolean;
    version: string;
    description: string;
    scripts: Record<string, string>;
    activationEvents: string[];
    contributes: {
      commands: { command: string; title: string; category?: string; icon?: string }[];
      menus?: Record<string, { command: string; when?: string; group?: string }[]>;
      viewsWelcome?: { view: string; contents: string }[];
      viewsContainers?: {
        activitybar?: { id: string; title: string; icon: string }[];
      };
      views?: Record<string, { id: string; name: string }[]>;
      configuration: {
        properties: Record<
          string,
          {
            type: string;
            default: boolean | string | number;
            minimum?: number;
            description?: string;
          }
        >;
      };
    };
    capabilities: {
      untrustedWorkspaces: { supported: string; description: string };
    };
  };

  it('lists ArchLens as a Marketplace pre-release with the preview commands', () => {
    expect(manifest.name).toBe('archlens-ide-companion');
    expect(manifest.displayName).toBe('ArchLens IDE companion');
    expect(manifest.publisher).toBe('mzworthington');
    expect(manifest.preview).toBeUndefined();
    expect(manifest.private).toBe(true);
    expect(manifest.description).toContain('architecture map');
    expect(manifest.description).toContain('blueprints/');
    expect(manifest.description).not.toContain('BlueprintSpec');
    expect(manifest.description).not.toContain('turned off');
    expect(manifest.version).toBe('0.3.920');
    expect(manifest.scripts['package:pre-release']).toContain('compile');
    expect(manifest.scripts['package:pre-release']).toContain('--pre-release');
    expect(manifest.scripts['package:pre-release']).not.toContain('publish');
    expect(manifest.scripts['package:release']).toContain('vsce package');
    expect(manifest.scripts['package:release']).not.toContain('compile');
    expect(manifest.scripts['package:release']).not.toContain('--pre-release');
    expect(manifest.scripts['package:release']).not.toContain('publish');
    expect(manifest.scripts['vscode:prepublish']).not.toContain('compile');
    expect(manifest.contributes.commands.map(command => command.title)).toEqual([
      'Open architecture map',
      'Open file',
      'Edit schema',
      'New diagram',
      'Generate diagram from workspace',
      'Copy diagram as Mermaid',
      'Reveal node in ArchLens',
      'Open Settings',
      'Clear diagrams',
      'Delete diagram',
      'Create child',
      'Refresh',
    ]);
    expect(manifest.activationEvents).toEqual([]);
    expect(manifest.contributes.menus?.['editor/title/context']).toEqual([
      {
        command: 'archlens.revealNodeInMap',
        when: 'resourceScheme == file',
        group: 'navigation@20',
      },
    ]);
    expect(JSON.stringify(manifest)).not.toContain('showHotspots');
    expect(JSON.stringify(manifest)).not.toContain('compareWithScan');
  });

  it('offers generate on an empty systems view and omits Open architecture map', () => {
    expect(manifest.contributes.viewsWelcome).toEqual([
      {
        view: 'archlens.systems',
        contents:
          'No blueprints found in this workspace yet.\n[New diagram](command:archlens.newDiagram)\n[Generate diagram from workspace](command:archlens.generateFromWorkspace)',
      },
      {
        view: 'archlens.files',
        contents:
          'No blueprint files in this workspace yet.\n[New diagram](command:archlens.newDiagram)\n[Generate diagram from workspace](command:archlens.generateFromWorkspace)',
      },
    ]);
  });

  it('offers New diagram beside generate when the folder has no map', () => {
    expect(manifest.contributes.commands).toContainEqual({
      command: 'archlens.newDiagram',
      title: 'New diagram',
      category: 'ArchLens',
      icon: '$(add)',
    });
    expect(manifest.contributes.viewsWelcome?.[0]?.contents).toContain(
      '[New diagram](command:archlens.newDiagram)'
    );
  });

  it('puts New diagram on the systems and files view titles as a plus', () => {
    expect(manifest.contributes.commands).toContainEqual({
      command: 'archlens.newDiagram',
      title: 'New diagram',
      category: 'ArchLens',
      icon: '$(add)',
    });
    expect(manifest.contributes.menus?.['view/title']).toEqual(
      expect.arrayContaining([
        {
          command: 'archlens.newDiagram',
          when: 'view == archlens.systems',
          group: 'navigation@1',
        },
        {
          command: 'archlens.newDiagram',
          when: 'view == archlens.files',
          group: 'navigation@1',
        },
      ])
    );
  });

  it('links the systems view title to ArchLens settings', () => {
    expect(manifest.contributes.commands).toContainEqual({
      command: 'archlens.openSettings',
      title: 'Open Settings',
      category: 'ArchLens',
      icon: '$(settings-gear)',
    });
    expect(manifest.contributes.menus?.['view/title']).toEqual([
      {
        command: 'archlens.newDiagram',
        when: 'view == archlens.systems',
        group: 'navigation@1',
      },
      {
        command: 'archlens.newDiagram',
        when: 'view == archlens.files',
        group: 'navigation@1',
      },
      {
        command: 'archlens.generateFromWorkspace',
        when: 'view == archlens.systems',
        group: 'navigation@2',
      },
      {
        command: 'archlens.openSettings',
        when: 'view == archlens.systems',
        group: 'navigation@3',
      },
      {
        command: 'archlens.clearGeneratedDiagrams',
        when: 'view == archlens.systems',
        group: 'navigation@4',
      },
      {
        command: 'archlens.refresh',
        when: 'view == archlens.systems',
        group: 'navigation@5',
      },
    ]);
    expect(manifest.contributes.menus?.['view/item/context']).toEqual([
      {
        command: 'archlens.openBlueprintFile',
        when: 'view == archlens.files && viewItem == archlens.files.file',
        group: 'navigation@0',
      },
      {
        command: 'archlens.editSchema',
        when: 'view == archlens.systems',
        group: 'navigation@0',
      },
      {
        command: 'archlens.copyDiagram',
        when: 'view == archlens.files && viewItem == archlens.files.file',
        group: 'navigation@1',
      },
      {
        command: 'archlens.deleteBlueprint',
        when: 'view == archlens.files && viewItem == archlens.files.file',
        group: '1_modification',
      },
      {
        command: 'archlens.deleteBlueprint',
        when: 'view == archlens.systems',
        group: '1_modification',
      },
      {
        command: 'archlens.createChild',
        when: 'view == archlens.files && viewItem == archlens.files.file',
        group: '1_modification@1',
      },
      {
        command: 'archlens.createChild',
        when: 'view == archlens.systems',
        group: '1_modification@1',
      },
    ]);
  });

  it('registers an Activity Bar container with an SVG icon', () => {
    const bar = manifest.contributes.viewsContainers?.activitybar ?? [];
    expect(bar).toEqual([
      { id: 'archlens', title: 'ArchLens', icon: 'media/archlens-activity.svg' },
    ]);
    expect(manifest.contributes.views?.archlens).toEqual([
      { id: 'archlens.systems', name: 'Systems' },
      { id: 'archlens.files', name: 'Files', visibility: 'collapsed' },
      { id: 'archlens.workspaceDisplay', name: 'Workspace display', type: 'webview' },
      { id: 'archlens.traceLens', name: 'TraceLens', type: 'webview' },
    ]);
    expect(manifest.contributes.viewsWelcome).toEqual(
      expect.arrayContaining([
        {
          view: 'archlens.files',
          contents:
            'No blueprint files in this workspace yet.\n[New diagram](command:archlens.newDiagram)\n[Generate diagram from workspace](command:archlens.generateFromWorkspace)',
        },
      ])
    );
    const iconSvg = readFileSync(path.join(packageRoot, 'media/archlens-activity.svg'), 'utf8');
    expect(iconSvg).toContain('<svg');
  });

  it('opens the YAML file from the Files right-click menu', () => {
    expect(manifest.contributes.commands).toContainEqual({
      command: 'archlens.openBlueprintFile',
      title: 'Open file',
      category: 'ArchLens',
    });
    expect(manifest.contributes.menus?.['view/item/context']).toEqual(
      expect.arrayContaining([
        {
          command: 'archlens.openBlueprintFile',
          when: 'view == archlens.files && viewItem == archlens.files.file',
          group: 'navigation@0',
        },
      ])
    );
  });

  it('offers Edit schema on the Systems right-click menu', () => {
    expect(manifest.contributes.commands).toContainEqual({
      command: 'archlens.editSchema',
      title: 'Edit schema',
      category: 'ArchLens',
    });
    expect(manifest.contributes.menus?.['view/item/context']).toEqual(
      expect.arrayContaining([
        {
          command: 'archlens.editSchema',
          when: 'view == archlens.systems',
          group: 'navigation@0',
        },
      ])
    );
  });

  it('offers Open architecture map on the .archlens/blueprints folder', () => {
    expect(manifest.contributes.menus?.['explorer/context']).toEqual(
      expect.arrayContaining([
        {
          command: 'archlens.openArchitectureMap',
          when: 'resourceExtname == .yaml || resourceExtname == .yml || resourcePath =~ /\\.archlens[\\\\/]blueprints$/',
          group: 'navigation@20',
        },
      ])
    );
  });

  it('reads BlueprintSpec files from .archlens/blueprints by default', () => {
    expect(manifest.contributes.configuration.properties['archlens.blueprintsFolder']).toEqual({
      type: 'string',
      default: '.archlens/blueprints',
      description: 'Folder that holds BlueprintSpec files. The map reads and writes this folder.',
    });
  });

  it('ships no generate-from-workspace setting and refuses to read an untrusted folder', () => {
    expect(
      manifest.contributes.configuration.properties['archlens.generateFromWorkspace.enabled']
    ).toBeUndefined();
    expect(JSON.stringify(manifest.capabilities)).not.toContain('generateFromWorkspace.enabled');
    expect(manifest.capabilities.untrustedWorkspaces.supported).toBe('limited');
    expect(manifest.capabilities.untrustedWorkspaces.description).toBe(
      'ArchLens does not read this folder until the workspace is trusted.'
    );
  });

  it('ships editor tracking off and tags the setting as telemetry', () => {
    expect(manifest.contributes.configuration.properties['archlens.telemetry.enabled']).toEqual({
      type: 'boolean',
      default: false,
      tags: ['telemetry', 'usesOnlineServices'],
      description:
        'Send anonymous editor usage to PostHog Cloud EU. Off by default. Host telemetry must also be on.',
    });
  });

  it('ships git forensics on with a 90-day lookback', () => {
    expect(manifest.contributes.configuration.properties['archlens.forensics.enabled']).toEqual({
      type: 'boolean',
      default: true,
      description:
        'When generating a diagram, attach git-backed hotspot forensics. On by default. Turn off to skip git history.',
    });
    expect(manifest.contributes.configuration.properties['archlens.forensics.sinceDays']).toEqual({
      type: 'number',
      default: 90,
      minimum: 1,
      description:
        'Default git lookback window in days when forensics is enabled. Generate asks for this number and lets you change it for that scan. Shorter windows finish faster.',
    });
  });

  it('labels the Marketplace listing as Free', () => {
    expect(manifest.pricing).toBe('Free');
  });

  it('writes blueprint files only from the review host', () => {
    const files = sourceFiles(path.join(packageRoot, 'src'));
    const writers = files.filter(file => readFileSync(file, 'utf8').includes('writeFile'));

    expect(writers.map(file => path.basename(file)).sort()).toEqual([
      'vscodeHost.ts',
      'vscodeTypes.ts',
      'writes.ts',
    ]);
    expect(files.some(file => readFileSync(file, 'utf8').includes('writeFileSync'))).toBe(false);
  });
});
