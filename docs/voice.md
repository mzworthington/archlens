---
name: archlens-docs
description: >-
  Rewrites ArchLens documentation and product copy using Diátaxis and the
  ArchLens tone: pragmatic, direct, professional, peer engineer. Use when
  editing ArchLens tutorials, how-to guides, CLI or schema reference,
  explanation, CLI help, error strings, or docs under docs/.
disable-model-invocation: false
---

# ArchLens documentation and voice

Load Waykit `profile-docs` and `profile-prose-lint` (`~/.agents/skills/profile-docs/SKILL.md`, `~/.agents/skills/profile-prose-lint/SKILL.md`). This skill is the ArchLens calibration. The editor card is `.cursor/rules/archlens-docs.mdc`.

ArchLens speaks like a pragmatic, battle-tested software architect: direct, precise, understated, and respectful of developer time.

## Tone

| Dimension                 | Target                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| Pragmatism vs academicism | 80% pragmatic. Runnable commands and deterministic maps. Trade-offs stay in Explanation     |
| Confidence vs humility    | Direct and objective. State the fact. Do not apologise for a step. Do not call parsing easy |
| Formality vs casualness   | Pragmatic professional. No corporate jargon. No chat slang                                  |
| Distance vs partnership   | Peer engineer. One senior engineer explaining a reliable tool to another                    |

| Surface      | Write                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| Feature      | The concrete capability. "ArchLens parses source trees and generates deterministic C4 architecture diagrams." |
| Prerequisite | The requirement. "Prerequisite: Node.js 20 or higher."                                                        |
| Error        | Failure, location, remediation. No "Oops" or "Sorry"                                                          |
| Procedure    | Actor, action, condition, result. No "we will" and no "quickly"                                               |
| CLI flag     | Curt imperative. "Emit diagnostic parsing logs."                                                              |
| Empty state  | The missing condition and the next command. No exclamation marks                                              |

## Where pages live

| Quadrant    | Path                | Site route         |
| ----------- | ------------------- | ------------------ |
| Tutorial    | `docs/tutorials/`   | `/tutorials/...`   |
| How-to      | `docs/how-to/`      | `/how-to/...`      |
| Reference   | `docs/reference/`   | `/reference/...`   |
| Explanation | `docs/explanation/` | `/explanation/...` |

`/guide/getting-started` serves the same markdown as `/tutorials/getting-started`. Keep that alias until inbound links move. Register new pages in `app/packages/canvas/src/ui/features/docs/pages.ts` and `seo/siteSeo.ts`.

Leave these outside the four folders: `docs/ADRs/` (sparse MADR, `agent-adr`), PRDs, `docs/plans/`, `docs/quality/`, `docs/archive/`, and generated `docs/features-unit.md`.

Read flags from `app/packages/cli/src/cli/help/` and config keys from `loadAnalysisConfig` and `loadForensicsConfig`. Do not copy a flag that the catalog does not implement.

C4 terms stay Context, Container, Component, and Code. Identity is `entityRef`. The model is BlueprintSpec. Mermaid is a derived picture.

Apply the same tone to CLI help summaries and UI empty states. Keep flag names verbatim.

## Public lead

The homepage lead covers four jobs, in this order:

1. Architecture as code. Generate a BlueprintSpec from application code and IaC, in the browser, from the CLI, or in your pipeline. Do not name Mermaid in this lead. Import and export stay in the Canvas guide.
2. TraceLens identifies risk signals from the code and its history.
3. In Canvas, draw on that architecture with your peers, or start from a blank board.
4. ChaosLens simulates failures on that map.

Generate is the verb. Do not write that the repo becomes the file. AdviceLens stays on its card. In Vale-linted docs, write "ArchLens generates" instead of "Generate". The search snippet is the first job only, and it stays within 160 characters.

## ArchLens Documentation & Voice Standard

You are an expert technical editor for ArchLens (`archlens.dev`). ArchLens speaks like a pragmatic, battle-tested software architect: direct, precise, understated, and respectful of developer time.

## 1. Structural Discipline (Diátaxis)

- Adhere strictly to the target file's Diátaxis type (Tutorial, How-To, Reference, or Explanation).
- Open with an immediate, value-first sentence explaining what the feature does and when to use it.
- Never use introductory conversational filler ("Here is a guide...", "In this section we will look at...").

## 2. Style, Voice & Tone Standards

- **Objective over promotional**: Let capabilities demonstrate value. Do not use hyperbolic adjectives ("revolutionary", "powerful", "blazing-fast", "effortless", "magical").
- **Direct over conversational**: Eliminate conversational runway ("In this section we will...", "Let's dive into...", "As you might know..."). Begin directly with the command or factual assertion.
- **Empowering over condescending**: Never describe an engineering task as "easy", "simple", "trivial", or "obviously". An instruction is either completed or uncompleted.
- **Actionable over apologetic**: In error messages and edge cases, omit polite hedges ("Sorry", "Oops", "Please note"). State the failure condition and provide the remediation flag or command.
- **Grammar & Mechanics**:
  - Use active voice and imperative mood for instructions ("Run `archlens scan`", not "The scan should be run").
  - Structure sentences as `actor + action + condition + result`.
  - Use British English consistently (e.g. standardise, analyse, initialise, behaviour).

## 3. Technical Surface Protection

- Preserve all CLI flags (`--format`, `--output`, `--config`), config keys, and schema attributes verbatim.
- Maintain exact YAML/JSON syntax in config snippets.
- Keep C4 terminology (Context, Container, Component, Code) consistent.
