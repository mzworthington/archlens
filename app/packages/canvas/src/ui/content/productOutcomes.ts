/** Shared outcome copy. Product names first. BlueprintSpec is the architecture-as-code format. */

export const PRODUCT_HERO = {
  headline: 'Catch architecture risk before it becomes an outage',
  documentTitle: 'ArchLens - Catch architecture risk before it becomes an outage',
  lede: 'Architecture as code. Generate a BlueprintSpec from application code and IaC, in the browser, from the CLI, or in your pipeline. TraceLens identifies risk signals from the code and its history.',
  collabLine:
    'In Canvas, draw on that architecture with your peers, or start from a blank board. ChaosLens simulates failures on that map.',
  trustLine:
    'Open source. No account. Drafts stay in the browser or the folder you open. Live share rooms talk to a Worker we host for that session. Catalog publish from CI is a separate, explicit step.',
} as const;

export const WORKSPACE_STARTUP = {
  title: 'What do you want to do?',
  lede: 'Pick an intent: Investigate, Collaborate or Ideate. You can switch later from Open. New here? Try the demo first.',
} as const;

export const TRACE_LENS_HERO = {
  pageTitle: 'Forensics',
  offenders: {
    sectionTitle: 'Worst offenders',
    body: 'Estate ranking by git metrics, temporal coupling and BlueprintSpec dependency hotspots on every loaded diagram. Nodes that would hurt most if they failed sit at the top.',
  },
  recommendations: {
    body: 'Headless ChaosLens scenarios across every loaded diagram, merged with TraceLens git and connection signals. Click a row for evidence and the next action.',
  },
} as const;
