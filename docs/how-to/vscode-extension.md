# Package the editor extension

Compile the ArchLens editor extension, sideload a VSIX, and publish the Marketplace pre-release, the Marketplace stable release, and the Open VSX listing from CI. What the extension includes, and what stays in Canvas, is in [Editor](../guide/vscode.md).

The package is [app/packages/vscode](../../app/packages/vscode). The listing name is `archlens-ide-companion`, and the display name is **ArchLens IDE companion**. The publisher id in `package.json` is `mzworthington`. The manifest sets `"pricing": "Free"`, so the Marketplace page shows the Free label. The manifest does not set `preview`, so the listing has no Preview badge. `"private": true` keeps the package off npm.

A push to `main` publishes the packaged pre-release to the Visual Studio Marketplace from `publish-vscode-marketplace` in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml). The job runs `vsce publish --oidc --pre-release`. The same workflow then waits on the `vscode-marketplace` environment. Approve that deployment to publish the stable release from the same build to the Marketplace and to Open VSX in parallel. Editors that search Open VSX install that stable listing. See [Workflows](../guide/ci-workflows.md).

The extension needs a VS Code-compatible editor on `engines.vscode` `^1.95.0`. The public listings are the [Marketplace](https://marketplace.visualstudio.com/items?itemName=mzworthington.archlens-ide-companion) and [Open VSX](https://open-vsx.org/extension/mzworthington/archlens-ide-companion).

CI bakes `POSTHOG_TOKEN` into the compiled extension. A local compile without that token leaves tracking off even if `archlens.telemetry.enabled` is on.

## Local sandbox

Use two loops. The extension development host is for daily changes. A Visual Studio Extension (VSIX) install is a dress rehearsal of the file a marketplace would install. Neither loop creates a listing.

### Extension development host

Compile first. `main` points at `dist/extension.js`.

```bash
cd app
pnpm install
pnpm --filter ./packages/vscode compile
```

From `app/packages/vscode`, open a second window with this repo as the fixture. The checked-in `blueprints/` tree is enough.

```bash
cd app/packages/vscode
code --extensionDevelopmentPath="$PWD" "$PWD/../../.."
```

Cursor uses the same flag:

```bash
cursor --extensionDevelopmentPath="$PWD" "$PWD/../../.."
```

In that window:

![Architecture map beside the blueprint](../screenshots/editor-map.png)

| Check           | What you do                                                                                                 | What you should see                                                                                                                                                                                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preview         | Command Palette, then `ArchLens: Open architecture map`. Or right-click `blueprints/` or a `.yaml` file.    | Systems and links from the file. Drag a system to move it. The map does not add or remove links. A folder with no blueprint opens the same panel and says **No map in this folder.** Tab to a system to focus its name. The Activity Bar **Workspace display** section changes the drawing. **TraceLens** follows the open diagram and the selected node. |
| Generate        | Command Palette, then `ArchLens: Generate diagram from workspace`, then **Whole workspace**.                | The map opens. Blueprint files land in extension storage. The repository `blueprints/` folder stays as it was. Dismissing the scope picker writes nothing.                                                                                                                                                                                                |
| Restricted Mode | Command Palette, then `Workspaces: Manage Workspace Trust`, then **Don't Trust**. Run either command again. | `ArchLens does not read this folder until the workspace is trusted.`                                                                                                                                                                                                                                                                                      |
| Open source     | Focus a system on the diagram, then use **Code**.                                                           | The file that system points at opens. A system with no file stays on the diagram.                                                                                                                                                                                                                                                                         |
| Drill           | Focus a system and press Enter. Press Alt+Left, or choose the parent in the breadcrumb.                     | The child diagram replaces the Canvas. A system with no child diagram stays put.                                                                                                                                                                                                                                                                          |
| Copy            | `ArchLens: Copy diagram as Mermaid`.                                                                        | The clipboard gets a flowchart. The YAML file stays unchanged. An empty diagram says nothing to copy.                                                                                                                                                                                                                                                     |
| Theme           | `archlens.theme` stays on Light, or set it to System.                                                       | Light is the map you open. System follows the operating system appearance. Workspace display and TraceLens follow the editor colour theme.                                                                                                                                                                                                                |
| Problems        | Open a blueprint that contains a cycle, then remove the cycle and save.                                     | Problems names both systems and the file. Saving clears the problem. A notes file gets no ArchLens problem.                                                                                                                                                                                                                                               |

After an edit, compile again and run `Developer: Reload Window` in the host.

To start the same host with F5, open `app/packages/vscode` and use a launch config with `"type": "extensionHost"`, `--extensionDevelopmentPath=${workspaceFolder}`, and the fixture folder.

### VSIX sideload

```bash
cd app
pnpm --filter ./packages/vscode package:pre-release
code --install-extension packages/vscode/archlens-ide-companion-*.vsix
```

A local package uses the `version` in `app/packages/vscode/package.json`. The file name is `archlens-ide-companion-<version>.vsix`. CI does not write the run patch back to git. `vsce` marks a pre-release file with `--pre-release`. A semver tag such as `0.1.0-preview.1` is not a Marketplace version. In the Extensions view, the `…` menu has **Install from VSIX…**. Reload the window and repeat the checks above in a normal window, outside the development host.

On a pull request, CI uploads that package as the `archlens-vscode-pre-release` artifact. On `main`, `package-vscode` uploads the compiled build as `archlens-vscode-build`, and `publish-vscode-marketplace` packages the pre-release from that build. Download the VSIX from the publish job and install it the same way.

Uninstall **ArchLens** from the Extensions view when you want that copy gone. Package again and reinstall the new VSIX after each change. A Marketplace update does not replace that copy.

## Marketplace pre-release

The public Marketplace has no hidden sandbox. The first publish creates a public listing. The pre-release channel stays off the default **Install** button. VS Code shows **Install Pre-Release Version**. People who leave that switch off don't get the build.

`publish-vscode-marketplace` publishes that channel on `main` after quality, unit tests, e2e, the verify build, and `package-vscode`. `package-vscode` compiles once and uploads `archlens-vscode-build`. The publish job downloads that build, sets `version` from the workflow run, and runs `npx @vscode/vsce publish --oidc --pre-release`. Trusted Publishing on publisher `mzworthington` names workflow `ci.yml` and no GitHub environment. `package.json` keeps major `0` and minor `3` (`0.3.920`). CI sets the patch to `run number × 2 − 1`, so run 1200 publishes `0.3.2399`. Change `version` in `app/packages/vscode/package.json` to a higher major or minor, such as `0.4.0` or `1.0.0`, when you want that line. CI does not commit the patch.

## Marketplace stable release

`approve-vscode-marketplace` in the same workflow waits on the GitHub environment `vscode-marketplace`. Approve the deployment to continue. Reject it and that pre-release stays the published build.

`publish-vscode-marketplace-stable` downloads the same `archlens-vscode-build` artifact. The stable package is `package:release`: `vsce package` with no `--pre-release` flag, then `npx @vscode/vsce publish --oidc`. The Marketplace keeps one slot per `major.minor.patch`, and it rejects a second publish of that pre-release version, so the stable VSIX is the even patch `run number × 2`. Run 1200 publishes stable `0.3.2400`. The extension JavaScript is the file from `archlens-vscode-build`.

A newer listing supersedes an older approval. The stable job then records a skip and does not publish. Approve the newest run to release that build. The stable patch is known from the run number, so the job does not wait for the gallery to list the pre-release.

The approval job uses the environment. The publish jobs do not, so the Trusted Publishing policy names `ci.yml` and leaves the environment empty. Add a required reviewer on `vscode-marketplace`. With no reviewer, the gate approves itself. The CLI release and the Canvas deploy do not wait on this gate.

The default **Install** button then offers the stable build. `publish-open-vsx` restores the same compiled build, packages the even stable patch, and runs `ovsx publish --trusted-publishing`. The job requests `id-token: write` and stores no Open VSX access token. Trusted Publishing on namespace `mzworthington` names workflow `ci.yml` and no GitHub environment. Open VSX `latest` is the highest version, including a pre-release, so CI does not publish the odd Marketplace pre-release patch there. The namespace `mzworthington` must already exist. After a trusted publish succeeds on `main`, delete the unused repository secret:

```bash
gh secret delete OPEN_VSX_API_KEY --repo mzworthington/archlens
```

Turn on GitHub Discussions for `mzworthington/archlens` before that first pre-release publish. The discussion page is [ArchLens Discussions](https://github.com/mzworthington/archlens/discussions). The bet counts installs from the Marketplace pre-release report and opens of that discussion. A click in the development host stays local.

On 2027-02-06, stop the generate-from-code work if fewer than 30 people have installed the pre-release, or if 30 or more have installed it and under 10% have opened the discussion.
