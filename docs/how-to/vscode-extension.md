# Package the editor extension

Compile the ArchLens editor extension, sideload a VSIX, and publish the Marketplace pre-release or stable release from CI. What the extension includes, and what stays in Canvas, is in [Editor](../guide/vscode.md).

The package is [app/packages/vscode](../../app/packages/vscode). The listing name is `archlens-ide-companion`, and the display name is **ArchLens IDE companion**. The publisher id in `package.json` is `mzworthington`. `"preview": true` marks a pre-release listing as a preview. `"private": true` keeps the package off npm.

A push to `main` publishes the packaged pre-release to the Visual Studio Marketplace from `publish-vscode-marketplace` in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml). The job runs `vsce publish --oidc --pre-release`. A stable release runs only from **Actions**, **CI & Deployment Pipeline**, **Run workflow**, with **Publish the Visual Studio Marketplace stable release after CI** turned on. The Open VSX listing that Cursor searches stays unchanged. See [Workflows](../guide/ci-workflows.md).

The extension needs VS Code or Cursor on `engines.vscode` `^1.95.0`.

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
| Theme           | `archlens.theme` stays on Light, or set it to System.                                                       | Light is the map you open. System follows the operating system appearance.                                                                                                                                                                                                                                                                                |
| Problems        | Open a blueprint that contains a cycle, then remove the cycle and save.                                     | Problems names both systems and the file. Saving clears the problem. A notes file gets no ArchLens problem.                                                                                                                                                                                                                                               |

After an edit, compile again and run `Developer: Reload Window` in the host.

To start the same host with F5, open `app/packages/vscode` and use a launch config with `"type": "extensionHost"`, `--extensionDevelopmentPath=${workspaceFolder}`, and the fixture folder.

### VSIX sideload

```bash
cd app
pnpm --filter ./packages/vscode package:pre-release
code --install-extension packages/vscode/archlens-ide-companion-*.vsix
```

A local package uses the `version` in `app/packages/vscode/package.json`. The file name is `archlens-ide-companion-<version>.vsix`. CI sets that patch to the commit count before it packages, so a pre-release build from `main` is `0.3.<count>`. `vsce` marks that file as a pre-release with `--pre-release`. A semver tag such as `0.1.0-preview.1` is not a Marketplace version. In the Extensions view, the `…` menu has **Install from VSIX…**. Reload the window and repeat the checks above in a normal window, outside the development host.

CI uploads the same package as the `archlens-vscode-pre-release` artifact from the `package-vscode` job. Download that file and install it the same way.

Uninstall **ArchLens** from the Extensions view when you want that copy gone. Package again and reinstall the new VSIX after each change. A Marketplace update does not replace that copy.

## Marketplace pre-release

The public Marketplace has no hidden sandbox. The first publish creates a public listing. The pre-release channel stays off the default **Install** button. VS Code shows **Install Pre-Release Version**. People who leave that switch off don't get the build.

`publish-vscode-marketplace` publishes that channel on `main` after quality, unit tests, e2e, the verify build, and `package-vscode`. It downloads the `archlens-vscode-pre-release` artifact and runs `npx @vscode/vsce publish --oidc --pre-release`. Trusted Publishing on publisher `mzworthington` names workflow `ci.yml` and no GitHub environment. `package-vscode` sets `version` to `0.3` plus `git rev-list --count HEAD` and leaves that number out of git. The publish step sends that commit once.

## Marketplace stable release

Run **CI & Deployment Pipeline** from **Actions** on `main`. Turn on **Publish the Visual Studio Marketplace stable release after CI**. Leave **Deploy Canvas** off unless that dispatch should also deploy Pages and collab.

`package-vscode-stable` sets `version` to `0.2` plus the commit count, sets `"preview": false`, and runs `package:release` with no `--pre-release` flag. `publish-vscode-marketplace-stable` downloads the `archlens-vscode-stable` artifact and runs `npx @vscode/vsce publish --oidc`. The default **Install** button then offers that build. Cursor's listing is the Open Visual Studio Extension (VSX) registry, so publish there separately with `npx ovsx publish` after `npx ovsx create-namespace mzworthington`.

Microsoft keeps one slot per `major.minor.patch`. Use an odd minor for pre-release, `0.3.x`, and an even minor for the release, `0.2.x`. VS Code moves someone who opted into pre-release onto a release version when that release has a higher number. The `0.3.x` pre-release stays ahead of `0.2.x`, so testers remain on the experiment.

Turn on GitHub Discussions for `mzworthington/archlens` before that first pre-release publish. The discussion page is [ArchLens Discussions](https://github.com/mzworthington/archlens/discussions). The bet counts installs from the Marketplace pre-release report and opens of that discussion. A click in the development host stays local.

On 2027-02-06, stop the generate-from-code work if fewer than 30 people have installed the pre-release, or if 30 or more have installed it and under 10% have opened the discussion.
