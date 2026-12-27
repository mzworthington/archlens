# Unit test features

Generated from Vitest (`pnpm generate:features-unit`).

<!-- vitest-feature-reporter--start -->

## analysis

### analyzer

#### CodebaseAnalyzer Domain Service

- ✅ should correctly run analysis and delegate to writers
- ✅ splits complex monorepos into multiple systems from workspaces
- ✅ uses --system-name for multi-repo product membership
- ✅ should not throw if analyzing an empty file set
- ✅ writes to .archlens/blueprints when the output directory is omitted
- ✅ attaches forensics onto component and container nodes when metrics are provided
- ✅ attaches forensics onto file-level nodes that drill-down diagrams render
- ✅ stops when the abort signal is already aborted
- ✅ does not suppress default workspace package roots when a nested config rootPath is configured

#### ForensicAnalyzer

- ✅ correlates structure + history, classifies and reports
- ✅ attaches weekly hotspotScore series from lookback churn buckets
- ✅ skips AST for cold files when minChurnForComplexity is set but still counts loc
- ✅ filters to hotspots only when requested

### attachForensics

#### aggregateNodeForensics

- ✅ rolls up max/sum/counts from child forensics
- ✅ omits loc/sloc on rollups when no child reports them
- ✅ rolls up author commits from children
- ✅ rolls up churnByWeek and churn-weighted ownership from children
- ✅ rolls up peak hotspotScoreByWeek from children
- ✅ rolls up dual churn windows from children
- ✅ rolls up complexity peaks, line churn and coupled files from children

#### attachForensicsToSchema

- ✅ attaches file metrics to component nodes by filepath
- ✅ aggregates onto container nodes from matching components
- ✅ aggregates onto context system nodes from system components
- ✅ normalizes backslashes in filepath joins

### baseWriter

#### BaseWriter YAML v3 format

- ✅ writes v3 object YAML on context.yaml
- ✅ writes metadata.source when git provenance is provided
- ✅ writes v3 object YAML on containers.yaml
- ✅ writes v3 object YAML on component YAML files

### cancellation

#### cancellation

- ✅ throwIfAborted no-ops without a signal or when not aborted
- ✅ throwIfAborted throws CancellationError when aborted
- ✅ identifies cancellation errors

### componentLevelWriter

#### ComponentLevelWriter

- ✅ writes one component schema per container with expected path, entityRef, slugified ids and filtered nodes
- ✅ includes dependencies touching the container, including cross-container edges
- ✅ emits rollup drill-down schemas from rollupDrillDown
- ✅ strips representative filepaths from parent rollups that have drill-down diagrams
- ✅ skips an empty component schema for an external container and keeps the HTTP call on the caller

### componentResolver

#### componentResolver

- ✅ dispatches to language-specific rollup resolvers
- ✅ returns null for unsupported extensions

### containerGrouping

#### containerGrouping

- ✅ groups by packages/<name> instead of the first path segment
- ✅ falls back to the folder under src/lib
- ✅ refuses layout-leftover names as container identity
- ✅ skips packages/<name> without package.json when isPackageRoot is provided
- ✅ optionally rolls up _-module-_ container names
- ✅ groups by plugins/<name> the same way as packages/<name>
- ✅ does not suppress default workspace roots when nested config rootPath entries are provided
- ✅ keeps .NET test projects as the container even under nested Domain folders

#### ModelExtractor

- ✅ assigns package containers, marks tests and hydrates node types from markers
- ✅ preserves slash segments in rolled-up component entity refs
- ✅ marks containers as tests when every source file in them is a test
- ✅ rolls up C# files by layer, skips boilerplate, types API containers and links dependencies
- ✅ creates container nodes and edges from csproj references without source files

### containerLevelWriter

#### ContainerLevelWriter

- ✅ should write container schema with correct entityRef
- ✅ should slugify context name in entityRef
- ✅ nests under system when system id matches the context root
- ✅ writes container nodes without layout positions
- ✅ should log successful write

### contentAdapters

#### ContentComplexityAdapter

- ✅ counts loc and skips AST complexity when asked

#### ContentImportGraphAdapter

- ✅ extracts relative TS imports from in-memory sources

#### estimateControlFlowComplexity

- ✅ counts branching keywords as cyclomatic-like complexity

### contextLevelWriter

#### contextDisplayName

- ✅ title-cases slugified context roots

#### ContextLevelWriter

- ✅ should write context schema with correct entityRef
- ✅ should use an explicit display name when provided
- ✅ should slugify context name in entityRef
- ✅ writes the context diagram under the --context slug
- ✅ uses curated display names for peer contexts like E-Shop
- ✅ sticks a declared landscape system anchor onto eshop/system without duplicates
- ✅ keeps multi-system product hubs on the context entityRef
- ✅ collapses a self-nested product hub into the context hub
- ✅ should merge a second software-system into an existing context diagram
- ✅ emits a group frame when systems nest under a shared folder parent
- ✅ folds IaC folder groups into an existing product hub
- ✅ nests subsystems under the product group and leaves other products disconnected
- ✅ should upsert rather than duplicate when rewriting the same system
- ✅ should log successful write
- ✅ does not inherit a peer application context when creating infrastructure
- ✅ prefers an existing root context.yaml seed when the context folder is omitted
- ✅ hydrates a declared context with personas and does not inject a fallback user
- ✅ falls back to a fresh context when the declared seed is unreadable
- ✅ groups a real subsystem with rootPath and IaC sibling under the landscape group instead of promoting the subsystem
- ✅ nests a pre-existing code-scan subsystem under the landscape group when a second IaC pass writes cloudflare

#### resolveContextSeedRelativePath

- ✅ prefers root context.yaml when nested path is absent
- ✅ uses nested context path when present or when creating fresh

### csharpAnalyzer

#### CSharpAnalyzer Strategy

- ✅ supports cs
- ✅ creates node with default properties
- ✅ computes container info from C# namespaces

### csharpDependencies

#### csharpDependencies

##### buildCSharpNamespaceIndex

- ✅ maps declared namespaces to container and component ids

##### extractCSharpDependencies

- ✅ links layers via cross-namespace usings within a project
- ✅ ignores framework usings
- ✅ emits fileLevelDependencies only to referenced types in multi-file namespaces
- ✅ resolves same-namespace and GlobalUsings.cs file dependencies without explicit usings
- ✅ emits implements edges when a class base type is a declared interface
- ✅ links Microsoft.* usings when a scanned file declares the referenced type
- ✅ links Microsoft.* GlobalUsings when a scanned file declares the referenced type
- ✅ emits direct-call when a file uses a declared interface it does not implement
- ✅ links callers to extension method files when called via receiver.ExtensionMethod()

##### extractCsprojContainerDependencies

- ✅ creates inter-container edges from ProjectReference entries

##### isFrameworkNamespace

- ✅ filters BCL and common vendor namespaces

### csharpGrouping

#### csharpGrouping

##### classifyCSharpContainer

- ✅ maps Ordering.API (ordering-api) → rest-api
- ✅ maps OrderProcessor (orderprocessor) → background-worker
- ✅ maps WebApp (webapp) → web-app
- ✅ maps ClientApp (clientapp) → web-app
- ✅ maps EventBus (eventbus) → event-broker
- ✅ maps Shared (shared) → container

##### isCSharpSourcePath

- ✅ detects .cs paths case-insensitively

##### nodeTypePriority

- ✅ ranks rest-api above relational-database and default

##### resolveCSharpComponent

- ✅ returns null for boilerplate files
- ✅ rolls up files by the first folder under the project
- ✅ keeps project-root files as leaf components
- ✅ rolls up .NET test projects by folder under the test project

##### shouldSkipCSharpFile

- ✅ skips GlobalUsings, Migrations, Designer and ModelSnapshot files
- ✅ keeps architectural sources

### entityRefContext

#### entityRefContext

- ✅ maps known context slugs to display titles
- ✅ nests under a stable system leaf when system id matches the context root
- ✅ keeps blueprint disk paths aligned with system-first entityRefs

### externalDependenciesPass

#### applyExternalDependenciesPass

- ✅ rewrites component schemas with unresolved external proxy nodes only
- ✅ rolls component couplings up onto containers.yaml as inter-container edges
- ✅ does not add component noise onto application/context.yaml
- ✅ is a no-op when the blueprints tree is empty
- ✅ adds service-level coupling edges and external component proxies on container diagrams
- ✅ preserves metadata.description and metadata.source when rewriting schemas

#### listBlueprintSchemaPaths

- ✅ skips *-overlay.yaml merge helpers

### folderComponentRollup

#### folderComponentRollup

- ✅ rolls up monorepo paths to full folder depth
- ✅ rolls up monorepo paths to folder depth
- ✅ keeps simple-repo leaf files under one src folder
- ✅ rolls up python packages by immediate parent folder

### forensicsGlob

#### forensicsGlob

- ✅ aligns forensics glob with architecture scan plus js/jsx and without tf
- ✅ returns configured min churn when explicitly set
- ✅ applies large-repo default when configured min churn is zero

### goAnalyzer

#### GoAnalyzer Strategy

- ✅ supports go
- ✅ creates a node with Go technology
- ✅ marks test files
- ✅ derives container from last meaningful directory segment
- ✅ classifies http handler directories as rest-api
- ✅ skips generic top-level dirs (cmd, internal, pkg) and takes next segment
- ✅ returns null for files at root with only generic dirs

### goGrouping

#### goGrouping

##### resolveGoComponent

- ✅ rolls up by meaningful package directory
- ✅ skips generic top-level dirs and uses the package folder

### httpDependencies

#### outbound HTTP calls

- ✅ adds an outbound HTTP edge when a TypeScript file calls fetch and nothing else
- ✅ adds an outbound HTTP edge when a C# file calls HttpClient and nothing else
- ✅ keeps project references and in-tree usings without inventing an HTTP edge
- ✅ includes the HTTP call when a failure simulation faults that call
- ✅ adds an external HTTP node for Python outbound HTTP calls

### iacAnalyzer

#### IacAnalyzer

- ✅ parses a terraform root and writes containers.yaml + context node
- ✅ parses a pulumi project and writes containers.yaml + context node
- ✅ parses a python pulumi project with nested runtime and **main**.py
- ✅ writes terraform and pulumi roots to context in one pass
- ✅ links multiple terraform roots under the owning product hub
- ✅ nests terraform roots under the product hub that owns their path
- ✅ groups sibling terraform modules under a shared folder frame
- ✅ nests IaC modules under an existing product hub instead of a folder group
- ✅ does not overwrite a populated code-scan containers.yaml with an empty IaC result
- ✅ does not run code-scan fallback for empty terraform roots
- ✅ no-ops when no IaC roots exist
- ✅ writes IaC diagrams to .archlens/blueprints when the output directory is omitted
- ✅ projects meaningful Cloudflare externals and hydrates context from seed serves

### iacDiscovery

#### directorySlug

- ✅ slugs the last path segment to lowercase kebab-case
- ✅ uses fallback when the path has no alphanumeric characters
- ✅ does not depend on trailing-dash replace chains for punctuation-heavy names

#### disambiguateIacRootSystemIds

- ✅ leaves unique systemIds unchanged
- ✅ prepends parent directory segments when multiple roots share a leaf name
- ✅ falls back to numeric suffixes when roots share the exact same path

#### slugFromPath

- ✅ returns the scan-root slug when the path is the scan root
- ✅ slugs nested directories relative to the scan root

### javaAnalyzer

#### JavaAnalyzer Strategy

- ✅ supports java, kt and kts
- ✅ creates a Java node with correct technology
- ✅ creates a Kotlin node with correct technology
- ✅ marks test files
- ✅ derives container from package declaration (3rd segment onward)
- ✅ classifies controller packages as rest-api
- ✅ falls back to path when no namespace is present

### javaDependencies

#### javaDependencies

- ✅ emits implements file-level edges from a Java import of a declared interface
- ✅ resolves same-package Java type references without an import
- ✅ uses ordinary dependency types for Java class-to-class imports

### javaGrouping

#### javaGrouping

##### resolveJavaComponent

- ✅ returns null for boilerplate files
- ✅ rolls up files by package folder under src/main/java
- ✅ falls back to namespace declaration when path layout is missing

### modelExtractor.drillDown

#### ModelExtractor rollup drill-down

- ✅ tracks member filepaths and file-level nodes for folder rollups

### modelExtractor.reExports

#### ModelExtractor re-exports

- ✅ links barrel files to relative modules via export-from declarations

### modelExtractorHelpers

#### applyHydrationUpgrade

- ✅ upgrades node type when hydration has higher priority
- ✅ keeps existing type when hydration is lower priority

#### findComponentInMap

- ✅ prefers the container-hinted map key
- ✅ falls back to suffix match when hint misses

#### pushUniqueDependency

- ✅ dedupes identical edges

### nodeTypeHydrator

#### nodeTypeHydrator

- ✅ classifies UI packages as gateway-api
- ✅ classifies database imports and DbContext construction
- ✅ classifies event brokers from imports or class names
- ✅ classifies API controllers from imports or filename markers (language-agnostic)
- ✅ prefers rest-api over database when *Api.cs also has EF usings
- ✅ classifies IntegrationEventHandler paths as event-broker
- ✅ classifies files that declare an interface as interface
- ✅ classifies a Go file whose primary declaration is an interface
- ✅ classifies a Kotlin interface file as interface
- ✅ falls back to code-module when no markers match
- ✅ hydrates an existing node in place
- ✅ maps dependency edge types from the target node

### parseGitLog

#### parseGitLogOutput

- ✅ parses --name-only path lists without lineStats
- ✅ parses --numstat rows when present

### pulumiDiscovery

#### discoverPulumiRoots

- ✅ ignores marketplace catalog YAML named pulumi.yaml that is not a Pulumi project
- ✅ finds a project with Pulumi.yaml and yaml resources
- ✅ collects TypeScript sources for nodejs runtime
- ✅ collects Python sources when runtime is nested under runtime.name
- ✅ skips nested projects under an outer root
- ✅ returns empty when no Pulumi projects exist
- ✅ uses the directory slug when the Pulumi project is the scan root

### pythonAnalyzer

#### PythonAnalyzer Strategy

- ✅ supports py
- ✅ creates node with default properties

### pythonDependencies

#### pythonDependencies

##### buildPythonModuleIndex

- ✅ indexes modules to container and component ids

##### isPythonSourcePath

- ✅ detects .py files

##### ModelExtractor integration

- ✅ links Python modules via absolute and relative imports
- ✅ links containers when src-layout imports keep a package prefix the scan root omitted
- ✅ emits fileLevelDependencies for Python drill-down joins and importedNames submodules
- ✅ emits file-level implements when an imported base type is a declared interface
- ✅ does not emit implements for an imported Protocol that is not a class base

##### modulePathFromPythonFile

- ✅ maps src-layout modules
- ✅ maps flat package modules

##### resolvePythonContainerFromPath

- ✅ skips the src-layout distribution package so layers become containers

##### resolvePythonImport

- ✅ resolves absolute imports
- ✅ resolves parent-relative imports
- ✅ ignores stdlib imports
- ✅ strips a distribution package prefix when the scan root is inside that package
- ✅ does not treat a third-party import as a local module that shares the last segment

### pythonSetuptoolsWhereRoots

#### gpio setuptools where-layout Python deps

- ✅ parses setuptools where roots from pyproject.toml
- ✅ parses package roots when TOML section headers have trailing comments
- ✅ infers package roots from importable top-level packages under where-style paths
- ✅ maps gpio module paths after stripping where roots
- ✅ resolves gpio absolute imports to containers across where roots
- ✅ emits inter-container edges for gpio Python imports
- ✅ keeps the importable package after a repeated path segment (monitor/api/monitor)
- ✅ unions applicable explicit roots with inference instead of suppressing it
- ✅ aligns node containers with edges for nested where + src layouts
- ✅ does not overstrip repeated package names or third-party module collisions
- ✅ aligns node containers and edges for nested src layouts with explicit or inferred roots
- ✅ falls back to inference for files not covered by explicit pyproject roots
- ✅ resolves nested pyproject.toml roots relative to their directory in CodebaseAnalyzer

### rollupDrillDown

#### rollupDrillDown

- ✅ builds file leaf entity refs under a rollup parent
- ✅ derives nested drill-down yaml paths from entity refs
- ✅ requires at least two member filepaths before emitting drill-down
- ✅ builds child component schemas for multi-file rollups
- ✅ builds nested drill-down schemas for multi-level folder rollups
- ✅ keeps outgoing dependencies to other rollups for external resolution
- ✅ collapses nested file-leaf targets onto the rollup that is on this diagram
- ✅ rewrites cross-container deps to single-file rollup leaves onto the emitted rollup

### rustStructural

#### rustStructural

- ✅ emits file-level implements edges from impl Trait for Type to the trait file
- ✅ resolves crate:: trait uses to the declaring file via rust module paths

### structuralPathFilter

#### createMutableGitignoreFilter

- ✅ applies nested gitignore patterns relative to that directory

### systemDiscovery

#### systemDiscovery

- ✅ extracts workspace roots from globs
- ✅ parses npm and pnpm workspace declarations
- ✅ discovers Cargo workspace roots from Cargo.toml
- ✅ discovers a product hub plus workspace/standalone spokes
- ✅ does not promote .archlens or leftover blueprints to discovered systems
- ✅ withProductHub does not link different products together
- ✅ respects explicit systems config override and still adds a product hub
- ✅ pins a single-repo scan to a named system under a shared product hub
- ✅ reads app/package.json when the repo root has no package manifest
- ✅ names the product from a solution file, then package.json, then the directory
- ✅ falls back to a single system when no workspaces or standalone packages exist
- ✅ partitions repo-wide files onto a named multi-repo system instead of the product hub
- ✅ partitions files by longest matching system root
- ✅ resolveProductIdForPath uses the same longest-prefix rules as code partitioning
- ✅ planIacContextSystems nests sibling modules under their shared parent folder
- ✅ planIacContextSystems folds modules into the product hub when one exists
- ✅ normalizeContextGrouping collapses orphan folder groups and promotes hubs
- ✅ normalizeContextGrouping drops empty folder groups nested under a product hub
- ✅ pruneEmptyProductHubs removes orphaned infrastructure frames
- ✅ normalizeContextGrouping nests sibling software-system nodes under a declared product hub
- ✅ withProductHub preserves standalone kind when the single system has a non-empty rootPath

### terraformDiscovery

#### discoverTerraformRoots

- ✅ finds a root with .tf files and skips nested module dirs
- ✅ uses infrastructure systemId when scan root itself has .tf files
- ✅ returns empty when no terraform files exist

### testPath

#### detectTestFramework

- ✅ detects JS/TS frameworks from imports
- ✅ detects Python frameworks
- ✅ detects .NET frameworks
- ✅ detects Java/Kotlin frameworks
- ✅ detects Go testing stdlib and testify
- ✅ detects jest from path token when no imports
- ✅ returns null for production code with no test imports

#### testPath

- ✅ marks unit test files and test directories
- ✅ marks .NET, Go, Java and Python test conventions
- ✅ recognises dedicated test-project folder segments

### treeSitterAstExtract

#### extractParsedSourceFileFromTree

- ✅ extracts TypeScript imports, re-exports, constructors and calls
- ✅ records TypeScript interface declarations separately from classes
- ✅ records TypeScript class implements_clause type names as simple base types
- ✅ flags test files from their path
- ✅ extracts Python imports and capitalised constructor-like calls
- ✅ records Python class names on declaredTypes and simple superclass names on baseTypes
- ✅ records Python ABC, ABCMeta, and Protocol subclasses as declared interfaces
- ✅ records a Python class with metaclass ABCMeta as a declared interface
- ✅ extracts Go package clause, imports and exported constructors
- ✅ records Go interface type_spec names on declaredTypes and declaredInterfaces
- ✅ records other Go type_spec names on declaredTypes only
- ✅ extracts Java package, imports and object creation
- ✅ records Java interface declarations separately from classes
- ✅ does not record Java class declarations as interfaces
- ✅ records Java class implements and extends types as simple base types
- ✅ records Java interface extends types as simple base types
- ✅ extracts Kotlin package, imports, interface declarations and supertypes
- ✅ extracts C# namespace, usings and base types
- ✅ extracts C# declared types and parameter/generic/static type references
- ✅ extracts C# 12 primary constructor parameter types even when tree-sitter emits ERROR
- ✅ records C# interface declarations separately from classes
- ✅ does not record C# class declarations as interfaces
- ✅ records C# class base types separately from other referenced types
- ✅ extracts C# extension method names from this-parameter methods
- ✅ records C# type-parameter constraints as referenced types, not base types
- ✅ extracts Rust use declarations, pub use re-exports, mod items, structs, and calls
- ✅ records Rust trait declarations as declared types and interfaces
- ✅ records the trait simple name on baseTypes for impl Trait for Type
- ✅ walks deeply nested ASTs iteratively without overflowing the call stack

### typescriptAnalyzer

#### TypeScriptAnalyzer Strategy

- ✅ supports ts, tsx, js, jsx
- ✅ creates node with correct properties
- ✅ computes container info correctly

### typescriptGrouping

#### typescriptGrouping

##### isTypeScriptSourcePath

- ✅ detects TS/JS paths case-insensitively

##### resolveRelativeTypeScriptImportPath

- ✅ resolves sibling and parent-relative imports

##### resolveTypeScriptComponent

- ✅ returns null for boilerplate files
- ✅ rolls up monorepo package paths by folders under src
- ✅ keeps package src-root files as leaf components
- ✅ keeps simple-repo leaf files under a single src folder
- ✅ rolls up files in the same folder to one component
- ✅ uses the parent folder when the file name matches the folder (index-style)

##### resolveTypeScriptImportComponentId

- ✅ maps import specifiers to rolled-up component ids

##### shouldSkipTypeScriptFile

- ✅ skips config, declaration and setup boilerplate
- ✅ skips e2e and unit test trees under packages
- ✅ keeps architectural sources

### typescriptStructural

#### typescriptStructural

- ✅ emits implements file-level edges when a class base type is an imported interface
- ✅ keeps existing TypeScript import edges alongside implements edges
- ✅ does not emit implements edges when the interface file is not imported
- ✅ does not emit a file-level self-loop when a class implements an interface in the same file
- ✅ emits implements file-level edges for JavaScript sources using the same contract

### workspacePackages

#### ModelExtractor workspace package imports

- ✅ creates inter-container edges for workspace package imports
- ✅ resolves workspace package subpath imports to target components
- ✅ does not treat Node built-ins as local cross-container imports
- ✅ still resolves relative imports within and across containers
- ✅ links Rust workspace crates across :: imports using hyphen-to-underscore normalization

#### workspace package imports and externals pass

- ✅ materializes cross-container package targets as externals on component diagrams

#### workspacePackages

- ✅ detects relative imports
- ✅ extracts scoped and unscoped package names from module specifiers
- ✅ builds a package-name → container-id index from source paths and package.json names

## Canvas

### _headers

#### _headers (Cloudflare Pages)

- ✅ keeps version.json uncacheable and HTML revalidating for deploy smoke
- ✅ busts the service worker script so Firefox cannot install a stale sw.js

### _redirects

#### _redirects (Cloudflare Pages)

- ✅ canonicalises www, 404s real asset prefixes and serves /index.html without a pretty-URL 308

### ActionControls

#### ActionControls Component

- ✅ shows pending changes button only when hasPendingChanges is true
- ✅ renders correctly when workspace is closed
- ✅ renders correctly when workspace is open
- ✅ triggers openWorkspaceDirectory on clicking Open Folder
- ✅ triggers loadSchema on clicking Open File
- ✅ triggers saveSchema on clicking Save when workspace is closed
- ✅ triggers saveActiveDiagram on clicking Save when workspace is open
- ✅ names Save map to folder when the workspace is a memory scan
- ✅ resets the workspace and leaves the blank canvas when clearing is confirmed
- ✅ does not clear the canvas when confirm is declined
- ✅ hides feature flags from the overflow menu when no flags are catalogued
- ✅ disables buttons when isLoading is true
- ✅ disables undo button when past history is empty, enables and triggers action when filled
- ✅ disables undo with an explanation while a live room is active
- ✅ disables redo button when future history is empty, enables and triggers action when filled

### adviceLensUrl

#### adviceLensUrl

- ✅ builds workspace AdviceLens URLs
- ✅ parses workspace AdviceLens URLs
- ✅ detects AdviceLens only via lens=advicelens

### analysisLogger

#### analysisLogger

- ✅ strips emoji chrome from analyzer messages
- ✅ forwards cleaned messages and drops empty info lines

### analyticsConsent

#### analyticsConsent

- ✅ treats missing or unknown values as unset
- ✅ round-trips granted and denied choices

### AnalyticsConsentRoot

#### AnalyticsConsentRoot

- ✅ asks for a choice and does not start tracking until opt-in
- ✅ leaves tracking off when the visitor declines
- ✅ starts tracking on load when consent was already granted
- ✅ still asks when the product token is missing, but does not start tracking

#### AnalyticsPreference

- ✅ lets a granted visitor stop tracking

### App

#### App Layout and Collapsible Panels

- ✅ should have the left panel hidden and the right panel open by default and support toggling them

### AppContext

#### AppProvider port wiring

- ✅ wires browser ports synchronously before React effects
- ✅ does not replace the bundled sample workspace port after sample open

### AppHeader

#### AppHeader

- ✅ shows a Beta stage chip on the right of the header
- ✅ shows a burger menu on mobile and reveals navigation links
- ✅ closes the mobile menu when a link is selected
- ✅ closes the mobile menu when Escape is pressed
- ✅ toggles Blueprint from a moon button on the right of the header

### applyDependencyHighlights

#### applyDependencyHighlights

- ✅ labels upstream and downstream roles when enabled
- ✅ passes nodes through when disabled

### applyDocumentHead

#### applyDocumentHead

- ✅ updates title, description, canonical, robots and social tags
- ✅ sets noindex for workspace and replaces prior JSON-LD

### applyRefactorBoundaryAsDraft

#### applyRefactorBoundaryAsDraft

- ✅ adds a draft group and parents boundary members on the active diagram
- ✅ returns false when fewer than two members are on the canvas

### applyRefactorPlanAsDraft

#### applyRefactorPlanAsDraft

- ✅ loads the diagram and navigates to workspace on success
- ✅ rejects single-member boundaries

### applyStateHelpers

#### attachClosestHandles

- ✅ routes a dependency from a node to itself as a loop outside the card

### applyStateUpdates

#### applyStateUpdates

- ✅ logs a pending-change failure from the working-copy sync

### BlankCanvasFileSave

#### BlankCanvasFileSave

- ✅ lets the user name the diagram and save YAML
- ✅ saves when Enter is pressed in the name field
- ✅ says when the diagram is still unsaved
- ✅ replaces the boot placeholder and follows schema name updates

### blankCanvasSession

#### blankCanvasSession

- ✅ slugs a display name into a workspace entity ref
- ✅ avoids the reserved Samples catalog slug for a blank workspace named Samples
- ✅ round-trips a saved session
- ✅ treats a legacy session without placement as unsaved when it is still the starter file
- ✅ restores the blank session, including a create-zoom child, and ignores other deep links
- ✅ does not claim bundled Samples deep-links when a blank session reused the samples slug
- ✅ does not claim catalog paths under a blank canvas named Golden Journey

### blankWorkspacePlacement

#### blankWorkspacePlacement

- ✅ keeps a typed name and falls back when the field is blank
- ✅ does not show the boot placeholder as a workspace name
- ✅ names file, folder, and unsaved placements
- ✅ requires an explicit ack before continuing unsaved
- ✅ asks to save before share while the canvas is still unsaved

### blastHeatmap

#### applyBlastHeatmap

- ✅ attaches transient blast and integrity heat without mutating input nodes
- ✅ marks multiple fault targets
- ✅ marks rippling nodes when requested
- ✅ clears blast styling when disabled

### blastRipple

#### blastWaveProgress

- ✅ stays at zero before the wave reaches the hop
- ✅ eases in during the hop window and reaches one after

#### buildBlastRippleFrame

- ✅ animates upstream propagation edges when the caller wave is active

#### computeBlastRippleFrame

- ✅ reveals heat hop-by-hop over time
- ✅ flags nodes in the active wave as rippling

### BlueprintNode

#### BlueprintNode Component

- ✅ shows a comment count and a highlight for each person on the node
- ✅ uses the live room thread for the marker while a room is open
- ✅ leaves first measurement to React Flow and re-measures only when lite canvas changes
- ✅ renders correctly with basic node details
- ✅ offers Create zoom in extension Schema authoring
- ✅ shows connection ports on the extension map
- ✅ uses a quiet port instead of a filled connection handle
- ✅ simplifies chrome when liteCanvas is on but keeps all edge handles mounted
- ✅ keeps full chrome when zoomed out unless liteCanvas is on
- ✅ shows HOT and SILO badges for concerning forensics
- ✅ shows COUPLED badge when couplingHighlight is set
- ✅ shows safeguard badges when resilience safeguards are active
- ✅ exposes hotspot heat intensity for styling when heatmap is active
- ✅ does not mark heat when intensity is zero
- ✅ shows SLA and DATA badges when availability and integrity heat are present
- ✅ truncates long entityRefs while exposing the full value in the title tooltip
- ✅ truncates long node names while exposing the full value in the title tooltip
- ✅ triggers store selectNode when clicked
- ✅ renders TEST badge when node represents a test component
- ✅ renders workspace proxy indicator when external is true without third-party classification
- ✅ renders third-party indicator when external has classification third-party
- ✅ shows Go to entity button for external nodes present elsewhere in the workspace
- ✅ hides Go to entity button when external node is not in the workspace catalog
- ✅ navigates to canonical entity when Go to entity is clicked
- ✅ creates a child diagram and opens it when Create zoom is clicked
- ✅ does not offer Create zoom on person nodes
- ✅ shows Zoom indicator when node has a sub-diagram link in loadedSystems
- ✅ keeps the zoom button visible in lite canvas mode
- ✅ triggers navigation to node entityRef when Zoom button is clicked
- ✅ shows Externals button when child diagram has external nodes
- ✅ toggles child externals overlay on the canvas when Externals button is clicked
- ✅ shows a Code button when the node has a filepath and opens the source modal
- ✅ opens the workspace file instead of the modal when the Code button is clicked in the extension preview
- ✅ hides the Code button when the node can zoom into a child diagram
- ✅ toggles dependency focus and externals on and off from an unselected node
- ✅ clears dependency focus and externals when All deps button is clicked on the focused node
- ✅ hides the Deps button on ghost nodes

### blueprintNodeHeatStyle

#### blueprintNodeHeatStyle

- ✅ marks hotspot heat with a flat light tint

### blueprintTokens

#### blueprint design tokens

- ✅ defines canvas, surface, navy, ink, and accent once
- ✅ points the shell canvas, ink, and accent at that token set
- ✅ paints the site header from the token set
- ✅ paints the homepage from the token set
- ✅ paints the docs chrome from the token set
- ✅ paints the design-system token cards from the token set
- ✅ paints the design-system identity section from the token set
- ✅ paints the design-system asset pack from the token set
- ✅ paints every remaining screen from the token set
- ✅ paints canvas status chips with the light paper palette
- ✅ darkens translucent amber copy on the light paper background
- ✅ maps every light-text color utility used in canvas components for light mode
- ✅ keeps muted slate copy and primary buttons readable in both themes
- ✅ paints IDE sidebar chrome from the host colour theme
- ✅ defines the light paper token set on the light theme
- ✅ labels token swatches as canvas, surface, ink, and accent
- ✅ names status and category colors in the same token set
- ✅ paints node status and product categories from those tokens
- ✅ paints a docs guide from ink, navy, and accent
- ✅ reads swatch hex from the token stylesheet

### BrandMark

#### BrandMark

- ✅ links the product mark to the root
- ✅ renders a single active lens badge

### Breadcrumbs

#### Breadcrumbs Component

- ✅ renders sample workspace label when bundled sample is open
- ✅ renders folder mode toggle when a directory workspace is open
- ✅ opens a folder workspace when Folder mode is selected from demo
- ✅ omits workspace chrome when no workspace is open
- ✅ renders next hierarchy level preview when a node with next level component schema is selected
- ✅ renders dropdown button with child components and triggers selectSystem when child is clicked
- ✅ always shows the context diagram when viewing a deep diagram without intermediate ancestors loaded
- ✅ preserves TraceLens in breadcrumb links while the lens is active
- ✅ shows a compact summary and opens the full trail in a mobile menu
- ✅ lists peer context diagrams from the workspace catalog before they are lazy-loaded
- ✅ keeps peer context switching available on stress context diagrams
- ✅ displays open modal breadcrumbs and removes them when closed on popstate

### browserAnalysisAdapters

#### browser analysis adapters

- ✅ parses walked sources into ParsedSourceFile records
- ✅ extracts Python import specifiers without the JS/TS regex
- ✅ skips metadata manifests when parsing sources
- ✅ runs CodebaseAnalyzer against memory FS and emits YAML
- ✅ preserves semantic parity between direct browser adapters and browser scan runner
- ✅ runs IacAnalyzer for Terraform roots during browser scan
- ✅ attaches ForensicAnalyzer hotspot metrics onto the scanned map YAML
- ✅ emits container edges for Python src-layout imports that keep a package prefix
- ✅ stamps git origin from the checkout onto emitted YAML metadata.source

### BrowserLiteScanBanner

#### BrowserLiteScanBanner

- ✅ renders nothing when closed
- ✅ shows git-included messaging, copyable CLI commands and dismisses
- ✅ says git could not be read without claiming the tab cannot do git
- ✅ says this folder has no git without claiming the tab cannot do git
- ✅ offers a named save when the map is still in memory

### BrowserLiteScanProgress

#### BrowserLiteScanProgress

- ✅ shows files versus cap, binding byte budget and a named cancel control
- ✅ hides the byte line while still discovering files

### browserNetworkStatus

#### BrowserNetworkStatusAdapter

- ✅ isOnline mirrors navigator.onLine
- ✅ notifies subscribers on online/offline events and unsubscribes cleanly

### browserSourceWalker

#### describeTruncation

- ✅ explains which budgets truncated the scan

#### pickSourceDirectory

- ✅ reports unsupported when showDirectoryPicker is missing

#### walkBrowserSourceDirectory

- ✅ collects sources plus analyzer manifests and counts only sources
- ✅ does not let manifests consume the source budget
- ✅ prefers src/ over peripheral scripts when the source cap is hit
- ✅ honours .gitignore the way the CLI path filter does
- ✅ applies nested gitignore patterns only under that directory
- ✅ skips structural noise dirs such as e2e and stories
- ✅ skips declaration files and includes .mjs/.cjs
- ✅ collects CLI-supported languages plus csproj metadata
- ✅ collects Terraform and Pulumi inputs without counting them as application sources
- ✅ stops and marks truncated once the cumulative byte budget is exhausted
- ✅ marks metadata truncation when manifests exceed the metadata budget
- ✅ reports file and byte progress while walking and reading
- ✅ aborts the walk when the scan signal is cancelled

### browserTreeSitterParser

#### BrowserTreeSitterParser

- ✅ falls back to lightweight parsing when tree-sitter init fails
- ✅ falls back per file when a language fails to load
- ✅ parses with the injected runtime and deletes trees after success
- ✅ falls back per file when parse throws

### buildCouplingOverlayEdges

#### applyCouplingHighlights

- ✅ marks coupled peer nodes when enabled
- ✅ clears highlights when disabled

#### buildCouplingGhostNodes

- ✅ creates dashed ghost nodes for unmapped coupled filepaths

#### buildCouplingOverlayEdges

- ✅ returns no edges when overlay is disabled
- ✅ builds labeled coupling edges when enabled

#### buildCouplingSchemaDependencyEdges

- ✅ overlays declared dependencies between coupled peers when enabled

#### filterCouplingFocusNodes

- ✅ keeps only the selected node and coupled peers when enabled
- ✅ returns all nodes when disabled
- ✅ includes ghost nodes when only unmapped peers exist

### buildDiagramRecommendations

#### buildDiagramRecommendations

- ✅ merges resilience and refactor recommendations for an active simulation
- ✅ filters recommendations to an offender entity and boundary members

### buildEstateRecommendations

#### buildEstateRecommendations

- ✅ returns merged resilience and refactor recommendations for loaded diagrams
- ✅ filters recommendations by source and search query
- ✅ sorts estate items by descending recommendation priority
- ✅ returns an empty ranking when the estate has no diagrams
- ✅ keeps rank order when recommendation wording is rewritten
- ✅ keeps the same relative order on forensics and resilience lists
- ✅ excludes container-level recommendations from components scope and includes container offenders in containers scope
- ✅ sorts estate items by 30d churn, fan-in, and hidden coupling

### buildForensicsPanelModel

#### buildForensicsPanelModel

- ✅ includes composite risk when blast radius is available
- ✅ derives focusable coupling count from focus or coupled files
- ✅ includes extended complexity and line churn metrics when present

### buildForensicsTrendDashboard

#### buildForensicsTrendDashboard

- ✅ builds component-level trends from direct forensics
- ✅ includes hotspotScoreByWeek direction from the weekly series
- ✅ rolls up descendant trends for containers
- ✅ returns undefined when there is no chartable data

#### collectDescendantForensics

- ✅ collects components under a container by entityRef prefix and containerId

### buildInfo

#### formatAppVersionLabel

- ✅ formats major.minor from package version plus build id

#### hasRemoteBuildUpdate

- ✅ reads the live build id from version.json instead of index.html

#### parseBuildIdFromHtml

- ✅ reads app-build-id meta tag from html
- ✅ returns null when meta tag is missing

### buildRefactorPlan

#### buildRefactorPlan

- ✅ collects boundary node inputs from loaded systems
- ✅ builds boundary, ownership and suggestions for an offender
- ✅ collects incoming callers and formats a Markdown refactor brief

### buildTraceLensScopeOptions

#### buildTraceLensScopeOptions

- ✅ includes structural entities and offenders with subtree counts
- ✅ filters options by name, entity ref or level

### bundledChaosSpecCatalog

#### bundledChaosSpecCatalog

- ✅ loads catalog entries from catalog.json
- ✅ loads a YAML body by id
- ✅ parses workspace chaos-specs paths into catalog entries
- ✅ skips workspace scan when the adapter has no FS permission (samples/remote)
- ✅ lets workspace entries override bundled ids

### bundledSamplePreload

#### listBundledPreloadPaths

- ✅ keeps golden-journey and stress estates only
- ✅ returns empty when catalog has no preload estates
- ✅ documents golden/stress demo estates

### bundledSampleWorkspace

#### BundledSampleWorkspaceAdapter

- ✅ exposes the samples catalog for navigation
- ✅ reads a single blueprint file by relative path
- ✅ rejects non-blueprint source paths so callers can fall back to git raw
- ✅ loads the prebuilt navigation catalog without fetching every YAML
- ✅ warms golden-journey and stress YAML bodies from the catalog

#### BundledSampleWorkspaceAdapter fetch resilience

- ✅ retries transient Failed to fetch errors and then succeeds
- ✅ clears a failed catalog cache so a later retry can succeed
- ✅ limits concurrent blueprint downloads

### Canvas

#### Canvas Component

- ✅ unwraps a React Flow 13 node changeset before updating the diagram
- ✅ renders canvas layout with correct count of nodes and edges
- ✅ hides MiniMap and Background when liteCanvas is on
- ✅ focuses coupling neighbors and hides other nodes and schema links
- ✅ shows all nodes in resilience mode even when dependency focus is on
- ✅ keeps TraceLens hotspot heat visible while ChaosLens is active
- ✅ force-shows scoped external nodes while resilience mode hides other externals
- ✅ renders more-actions menu without a system switcher
- ✅ triggers openWorkspaceDirectory store action when Open Folder is clicked
- ✅ renders error alert notification toast when lastError is set
- ✅ triggers zoomIntoNode store action on double clicking a C4 node
- ✅ opens the properties panel and Properties tab on node double-click
- ✅ shows a Zoom out button that navigates to the parent system
- ✅ renders Clear Selection button below Zoom out when node is selected
- ✅ lets the extension map drag and connect nodes

### canvasDisplayGraph

#### buildCanvasVisibleNodes - C4 context level

- ✅ always shows actors and external dependencies at context level
- ✅ keeps actors and externals visible under dependency focus at context level

#### buildCanvasVisibleNodes - focus-externals bands

- ✅ respects Callers/Targets when dependency focus includes externals

### CanvasPreview

#### canvas preview

- ✅ draws a blueprint with the workspace canvas
- ✅ uses a progress cursor while the extension map is loading
- ✅ uses a progress cursor while the extension host reports work in progress
- ✅ ignores an open-source result whose request id is not a pending callback
- ✅ hands the cursor from the host to the layout once the next diagram arrives
- ✅ shows explorer while hiding the site header and ChaosLens controls
- ✅ hides share, chaos specs, and browser scan on the extension map
- ✅ keeps a child blueprint in the catalog so a package can open
- ✅ leaves child externals unloaded so the container matches the app
- ✅ opens the extension map for editing without a read-only banner
- ✅ applies the next diagram the panel posts and leaves the page in place
- ✅ selects and requests focus on a node when focusNode or show with focusEntityRef arrives
- ✅ fits the open diagram when focusNode arrives
- ✅ ignores a diagram posted from another origin
- ✅ does not send blueprint edits back to the extension host
- ✅ asks the host to open the blueprint YAML from Edit schema
- ✅ keeps Schema off the authoring map
- ✅ shows the component catalog when Schema authoring starts
- ✅ writes an added canvas node into the open blueprint YAML
- ✅ keeps canvas edits on the nested blueprint after the map refreshes
- ✅ writes a Create zoom child into the workspace
- ✅ does not sync a Create zoom child onto the open parent blueprint
- ✅ omits path in sync message when currentFilePath is empty
- ✅ tells the extension which canvas node is selected
- ✅ clears the in-scope node when the canvas selection is cleared
- ✅ keeps the sidebar on the IDE colour theme when the map theme changes
- ✅ switches the open preview when the theme changes
- ✅ applies workspace display toggles on the map
- ✅ sends workspace display toggles from the display panel
- ✅ shows workspace display controls in their own panel
- ✅ turns coupling lens and schema dependencies on by default in the extension
- ✅ shows TraceLens metrics and the churn graph for the selected node
- ✅ reads the blueprint and hotspot flag the panel embedded
- ✅ reads the TraceLens surface the section embedded
- ✅ clears stale currentFilePath when openPath is undefined
- ✅ does not overwrite currentFilePath in loadedSystems on standalone importYaml
- ✅ keeps the properties tab while a name edit refreshes the authoring map
- ✅ adds and loads node comments via the sidecar in authoring preview

### CanvasZoomReadout

#### CanvasZoomReadout

- ✅ shows the current zoom as a percent on the viewport controls

### CatalogRefreshOffer

#### CatalogRefreshOffer

- ✅ names the refresh controls and hides them when the user keeps the current snapshot
- ✅ asks before replacing drafts, and Escape keeps them
- ✅ refreshes in place after the user confirms draft replacement
- ✅ disables Refresh in place while a refresh is in flight

### chaosLensUrl

#### chaosLensUrl

- ✅ builds workspace chaos lens URLs
- ✅ strips chaos lens params so Escape can leave the resilience panel
- ✅ parses workspace chaos lens URLs
- ✅ detects chaos lens routes

### ChildLevelExternalsDialog

#### ChildLevelExternalsDialog

- ✅ lists child externals without changing the active diagram
- ✅ closes on Escape
- ✅ closes when navigating to a canonical external entity

### CodeViewer

#### LeftWorkspacePanel (code viewer)

- ✅ should render the explorer header and schema tabs
- ✅ should render the initial schema in the YAML code block
- ✅ should switch tabs and show JSON schema representation
- ✅ should support YAML direct edit and apply workflow
- ✅ should support JSON direct edit and apply workflow
- ✅ should show error when applying invalid YAML configuration
- ✅ should show error when applying invalid JSON configuration
- ✅ should support Mermaid preview toggle and render mock visual preview
- ✅ should open mermaid import dialog from the mermaid tab
- ✅ should filter test components from YAML, JSON and Mermaid views based on showTests state

### CollabCursors

#### CollabCursorMarkers

- ✅ renders peer names as text so markup stays literal

### CollabDiagramSwitcher

#### CollabDiagramSwitcher

- ✅ switches diagrams inside the room
- ✅ stays hidden when the room has one file

### collabDisplayName

#### collabDisplayName

- ✅ stores a session name and prefills later visits from localStorage
- ✅ rejects an invalid name without writing storage
- ✅ notifies subscribers when a name is saved

### CollabNameDialog

#### CollabNameDialog

- ✅ asks a guest to name themselves before joining
- ✅ sends a labelled room secret so a password manager can fill it
- ✅ keeps the guest out and names the mismatch
- ✅ does not render when closed
- ✅ leaves the join dialog on Escape

### collabPresence

#### normalizeCollabDisplayName

- ✅ trims and collapses whitespace
- ✅ rejects empty, oversized and control characters
- ✅ keeps markup as literal text

#### presenceFromAwarenessStates

- ✅ counts named peers including self and omits the local cursor
- ✅ counts a named peer without a cursor and ignores unnamed states
- ✅ hides cursors from peers on another diagram and still counts them in the room
- ✅ assigns a stable palette color per client id

### collabRoomCredentials

#### collabRoomCredentials

- ✅ keeps a guest secret in memory and out of sessionStorage
- ✅ does not persist a host-share secret in sessionStorage

### collabRoomUrl

#### collabRoomUrl

- ✅ accepts uuid-shaped room ids and rejects junk
- ✅ parses room from the query string and preserves other params when writing

### collabShareAudience

#### collabShareAudience

- ✅ treats a missing Worker URL as same-browser tabs
- ✅ treats a configured Worker URL as a joinable room
- ✅ tells a workspace share that peers can switch diagrams in the same room

### CollabShareDialog

#### CollabShareDialog

- ✅ lists who is online and lets you rename before copying the link
- ✅ lets the host require a labelled secret instead of anyone-with-the-link
- ✅ says you will be first when the roster is empty
- ✅ says the room is only other tabs on this machine when there is no Worker
- ✅ lists every diagram in the room and opens the one you pick
- ✅ leaves the share dialog on Escape

### collabVsDisk

#### collabVsDisk

- ✅ only previews live room vs disk in a folder workspace that is in a room
- ✅ requires pushing disk back to the room when keeping disk in a live session
- ✅ warns that Keep disk discards peers live edits while a room is active

### collectBrowserFileMetrics

#### collectBrowserFileMetrics

- ✅ classifies a frequently changed complex file as a hotspot
- ✅ still counts loc when git history is empty so the map matches a gitless CLI scan
- ✅ scores an in-tab scan from the syntax tree and leaves keyword counts on the lite scan

### commentSidecarActions

#### mergeCommentDocuments (via commentSidecarActions re-export)

- ✅ merges two disjoint sets

#### standaloneAddComment

- ✅ creates a comment owned by the author
- ✅ returns null comment for blank body

#### standaloneDeleteComment

- ✅ deletes a comment owned by the author
- ✅ ignores delete from a different author

#### standaloneResolveComment

- ✅ resolves a comment owned by the author
- ✅ ignores resolve from a different author

### compareOffenders

#### compareOffenders

- ✅ ranks refactor filter by effective score then composite risk
- ✅ prefers hotspot classification over score alone in default ranking

### compareSystemSchemas

#### compareSystemSchemas

- ✅ returns empty diff for identical schemas
- ✅ detects added, modified and deleted nodes

### ComponentCatalog

#### ComponentCatalog

- ✅ does not offer Code Module as a creatable node type

### computeClientLayout

#### computeClientLayout

- ✅ normalizes missing sizes and delegates to the registry engine
- ✅ uses measured dimensions when present
- ✅ applies grid policy without calling the engine when sparse
- ✅ runs the selected engine on sparse graphs when forceEngine is true
- ✅ keeps a spread layout when the engine throws
- ✅ lays the graph out as a grid when the engine throws
- ✅ falls back to grid when the registry has no engine

#### shouldUseGrid

- ✅ uses grid for empty edge sets
- ✅ uses an engine when edges are dense enough

### concern

#### evaluateForensicsConcern

- ✅ returns none for undefined or empty forensics
- ✅ marks hotspot classification as danger
- ✅ marks knowledge-silo as warning and combines with hotspot as danger
- ✅ uses secondary thresholds when classifications are absent

### ConnectionsSection

#### ConnectionsSection

- ✅ spotlights a connection when the crosshair is clicked

### countDependencyFocusMetrics

#### countDependencyFocusMetrics

- ✅ returns zeros when mode is full or unselected
- ✅ reports hidden externals in focus mode
- ✅ includes externals in focus-externals mode

### countForensicsMetrics

#### countSchemaForensicsMetrics

- ✅ counts diagram-wide externals, tests and dependencies when nothing is selected
- ✅ counts partners and incident edges for a selected node
- ✅ returns zeros for an unknown selection

### CouplingMiniGraph

#### CouplingMiniGraph

- ✅ calls onPeerClick for linked peers only

### d3HierarchyLayoutAdapter

#### D3HierarchyLayoutAdapter

- ✅ places tree children below the root

### dagreLayoutAdapter

#### DagreLayoutAdapter

- ✅ places a chain top-to-bottom
- ✅ spreads siblings so fan-in labels have horizontal room
- ✅ ranks a cycle as the forward chain and leaves the back edge out of the columns
- ✅ centers a hub node above its children

### dagreWorkerClient

#### computeDagrePositionsOffThread

- ✅ lays out on the main thread when the webview refuses to start a worker
- ✅ clears timeout handle on completion and terminates hung worker on timeout

### dagreWorkerGlobals

#### installDagreWorkerGlobals

- ✅ defines a require function on a scope that has none
- ✅ keeps an existing require untouched
- ✅ points window at the worker scope when it is missing
- ✅ keeps an existing window untouched
- ✅ keeps dagre on the bundled require path
- ✅ reads window._ without throwing when require is not a function

### db

#### IndexedDB working-copy persistence (db.ts)

- ✅ preserves parentEntityRef, forensics, resilience, source and parallel dependency types on load and revert
- ✅ counts a saved empty diagram as stored data and loads it from workingMeta
- ✅ scopes node primary keys by filePath + entityRef across files
- ✅ detects dependency description and source metadata changes in computeSchemaDiff

### DemoGraduateCtas

#### DemoGraduateCtas

- ✅ is hidden off the demo workspace
- ✅ names browser scan and CLI actions and keeps them keyboard reachable

### DependencyFocusChip

#### DependencyFocusChip

- ✅ promotes to focus-externals when + Externals is clicked

### DependencyMiniGraph

#### DependencyMiniGraph

- ✅ renders upstream and downstream peers
- ✅ calls onPeerClick when a peer is selected
- ✅ shows overflow counts when peers are capped

### DependencyViewControl

#### DependencyViewControl

- ✅ calls onChange when a segment is selected

### dependencyViewMode

#### dependencyViewMode

- ✅ classifies focus modes
- ✅ toggles full ↔ focus
- ✅ promotes and demotes with caller/target toggles

### DesignSystemDocsPage

#### DesignSystemDocsPage

- ✅ renders the showcase inside the docs shell
- ✅ names Blueprint and Light as the design choices
- ✅ applies Blueprint to the page and remembers the choice
- ✅ keeps Light selected after the design system remounts
- ✅ activates Light from the keyboard and names it as selected

### DesignSystemShowcase

#### DesignSystemShowcase Component

- ✅ does not mark a token copied when the clipboard rejects the write
- ✅ renders title and navigation
- ✅ supports switching tabs
- ✅ documents product marketing patterns on the components tab

### designTheme

#### designTheme

- ✅ selects Light when the saved choice is missing or unknown
- ✅ round-trips Light and Blueprint choices
- ✅ applies Light as a document theme attribute

### diagramLoadSession

#### diagramLoadSession

- ✅ keeps the overlay visible until nested loads finish

### diagramState

#### diagramState Actions & State Management

- ✅ should initialize with correct default nodes, edges and schemas
- ✅ should successfully add a new node and serialize to YAML
- ✅ does not add a code-module node
- ✅ should delete a node and clean up referencing edges
- ✅ should update a node name and metadata properties
- ✅ should rename a node ID and update referencing edges
- ✅ should rename a context-level actor and update dependency refs
- ✅ should update dependency refs when renaming after entityRef was resolved to FQN
- ✅ should update edges that reference the old FQN when renaming a node
- ✅ should update edges when canvas id is short but dependency uses resolved FQN
- ✅ should establish a connection between nodes and detect a cycle
- ✅ should allow updating schema name and level
- ✅ should map isTest flag correctly from domain node to RF node data
- ✅ should not write autolayout positions into YAML until layout is customized
- ✅ should write layout engine positions into schema and YAML when persisted
- ✅ removes saved x and y positions from schema and YAML when clearSavedPositions is set
- ✅ only lays out visible nodes when dependency focus mode hides unrelated nodes
- ✅ lays out hidden external nodes in full mode so enabling externals does not stack at origin
- ✅ should support undo and redo basic workflow
- ✅ should support undo on node property updates
- ✅ should support undo on node deletion
- ✅ should place a new node at the specified position if provided
- ✅ should reset focusedCyclePath to null when initSchema is called
- ✅ does not seed session layout cache before autolayout on load
- ✅ respects saved YAML coordinates and skips dagre auto-layout

##### validation console logging

- ✅ logs schema validation warnings only when the issue set changes
- ✅ does not re-run schema validation on dimensions-only node changes

### diagramViewport

#### formatZoomPercent

- ✅ rounds React Flow zoom to a whole percent

#### viewportForLoadedDiagram

- ✅ zooms an empty canvas out instead of fitting a vacant view
- ✅ fits nodes React Flow has not measured, because only on-screen cards get a size
- ✅ fits populated diagrams without zooming a single node to maxZoom
- ✅ expresses fit padding as a viewport percent because React Flow 13 treats numbers as pixels

### DiffMenu

#### DiffMenu Component

- ✅ is hidden when isOpen is false
- ✅ renders up to date message when there are no structural differences
- ✅ displays added, modified and deleted component nodes and connections
- ✅ triggers revert schema operations and calls initSchema when Revert is confirmed
- ✅ names live room vs disk and pushes disk back into the room
- ✅ triggers commit schema operations and calls saveActiveDiagram when Commit is clicked
- ✅ names pending changes and leaves on Escape
- ✅ displays TraceLens risk summary for modified or added nodes with forensics

### directoryHandleFs

#### createDirectoryHandleFs

- ✅ reads nested files and directories for isomorphic-git

### docsGifEncode

#### guide GIF encode budget

- ✅ scales to 1280 at 8 fps with a diff palette and ordered dither
- ✅ rejects a GIF over the 20 MiB Pages budget
- ✅ is ignored by Playwright, which collects every *.test.ts under tests/
- ✅ leaves GIFs out of the Pages dist once the media host is configured

### DocsHome

#### DocsHome

- ✅ renders product suite and primary calls to action
- ✅ uses landing layout without docs sidebar
- ✅ says a BlueprintSpec is generated in the browser, the CLI or a pipeline, then names risk and failure on that map
- ✅ gives the hero copy the width beside a fixed mark
- ✅ describes Canvas as a shared drawing board for an existing map or a blank one
- ✅ presents BlueprintSpec as opinionated architecture as code
- ✅ links each product card to its guide chapter

### DocsPage

#### DocsPage feature filter

- ✅ filters the feature report as the user types
- ✅ filters to a package when a package chip is clicked without filling the search box

### DocsPage.productCta

#### DocsPage product CTA

- ✅ shows an in-app product button on product guide pages

### DocsPage.tracelens

#### TraceLens guide article

- ✅ shows the sized still on first paint and loads the GIF only when played
- ✅ routes in-guide links without a document load

### DocsShell

#### DocsShell

- ✅ shows one mobile chapter scroller for the active section, with tabs to switch
- ✅ shows header hubs for Start, Learn, Surfaces and Tech
- ✅ shows local section nav on mobile and nested sidebar items when provided
- ✅ keeps the desktop sidebar scrollable within the viewport
- ✅ links author credit to mzworthington.co.uk
- ✅ links Privacy policy to /privacy

### dropBenignBrowserExceptionCapture

#### dropBenignBrowserExceptionCapture

- ✅ drops $exception events for a failed service worker script fetch
- ✅ drops $exception events for a synthetic service worker install failure
- ✅ drops $exception events that only expose $exception_values (PostHog before_send shape)
- ✅ still drops ResizeObserver loop notifications
- ✅ keeps a Chrome ServiceWorker MIME TypeError
- ✅ keeps unrelated $exception events

### dropResizeObserverLoopCapture

#### dropResizeObserverLoopCapture

- ✅ drops $exception events whose message is a ResizeObserver loop
- ✅ drops $exception events whose exception list value is a ResizeObserver loop
- ✅ keeps other $exception events
- ✅ keeps non-exception events
- ✅ passes through a null capture

### elkLayoutAdapter

#### ElkLayoutAdapter

- ✅ places a chain top-to-bottom

### EmptyDiagramOverlay

#### EmptyDiagramOverlay

- ✅ shows when a named diagram has zero nodes
- ✅ hides while loading
- ✅ hides when nodes are present
- ✅ hides for the intentional empty workspace starter

### emptyWorkspaceDraft

#### emptyWorkspaceDraft

- ✅ restores only when the in-memory canvas is empty, no folder is open and the draft has nodes
- ✅ warns before leaving when a blank-canvas session has nodes and no folder
- ✅ skips the next restore after an explicit blank reset
- ✅ claims restore once per page session unless an explicit reset skipped it

### executeRecommendationAction

#### executeRecommendationAction

- ✅ opens refactor plan for review-refactor-plan actions
- ✅ navigates to canvas and enables circuit breaker safeguards
- ✅ runs a failure simulation for timeout review actions
- ✅ opens refactor plan for extract-complex-functions actions
- ✅ opens refactor plan for split-by-import-cluster actions

### ExecutiveTelemetryPanel

#### ExecutiveTelemetryPanel

- ✅ shows plain-English continuity summary without entity refs

#### TelemetryViewToggle

- ✅ switches between SRE and executive views

### exportAdviceLensArtifact

#### exportAdviceLensArtifact

- ✅ defaults studio export to YAML with the shared artifact shape

### externalNodeVisibility

#### externalNodeVisibility

- ✅ classifies upstream and downstream externals from dependency direction
- ✅ shows externals based on directional toggles
- ✅ filters schema externals by direction
- ✅ counts externals per direction
- ✅ always shows external dependencies on C4 context diagrams

### externalSummaryDisplay

#### externalSummaryDisplay - C4 context level

- ✅ does not use external summary collapse on context diagrams
- ✅ keeps on-diagram external dependencies visible at context (no whitelist)
- ✅ keeps context externals visible even when caller/target toggles are off
- ✅ does not build summary hubs on context diagrams

#### externalSummaryDisplay - external-only container diagrams

- ✅ does not collapse externals when the diagram has no internal nodes
- ✅ does not build empty summary hubs for external-only diagrams
- ✅ does not hide diagram externals when a node is selected in resilience mode

### extractPythonImports

#### extractPythonImports

- ✅ extracts absolute and relative module specifiers from import lines
- ✅ keeps each module when one import line lists several aliases

### extractTsImports

#### extractTsImports

- ✅ extracts import and export-from specifiers

#### resolveRelativeSpecifier

- ✅ resolves relative imports against known paths

### FeatureFlagsDialog

#### FeatureFlagsDialog

- ✅ renders empty state when no preview flags are catalogued
- ✅ does not render when closed

### featureGate

#### feature catalog

- ✅ has no user-toggleable preview flags by default

#### isAdviceLensChaosLensEnabled

- ✅ is disabled when unset, empty, or falsy
- ✅ is enabled for truthy environment values
- ✅ reads VITE_ADVICELENS_CHAOSLENS from import.meta.env

#### isFeatureEnabled

- ✅ is off by default
- ✅ stays enabled from storage
- ✅ does not leak enablement across flag ids
- ✅ uses localStorage by default so enable survives a new tab
- ✅ rejects invalid flag ids

#### setFeatureEnabled

- ✅ persists an enabled flag
- ✅ clears storage when disabled
- ✅ ignores invalid flag ids

#### subscribeFeatureFlags

- ✅ notifies listeners when a flag is set

### fetchSourceFileContent

#### fetchSourceFileContent

- ✅ prefers local workspace content when available
- ✅ falls back to raw URL when local read fails
- ✅ falls back to raw URL when local read returns SPA HTML
- ✅ detects SPA HTML fallbacks for non-html paths
- ✅ returns a helpful error when no source metadata exists
- ✅ passes Authorization header when githubPat is provided

### fileSync

#### fileSync Adapters

##### BrowserFileSystemAdapter (FileSystemPort)

###### loadSchema

- ✅ uses showOpenFilePicker if available in window
- ✅ falls back to file input click if showOpenFilePicker is not supported and awaits change/cancel
- ✅ returns null when the fallback file input is cancelled

###### saveSchema

- ✅ uses showSaveFilePicker if available in window
- ✅ falls back to browser anchor tag download if showSaveFilePicker is not supported

##### BrowserWorkspaceAdapter (WorkspacePort)

- ✅ selectDirectory prompts showDirectoryPicker and saves active handle
- ✅ hasPermission queries and requests browser file handle permissions
- ✅ readDirectoryFiles reads top-level .yaml and .yml files from active handle
- ✅ readDirectoryFiles traverses child directories recursively and reads all yaml files
- ✅ readDirectoryFiles loads .archlens/blueprints when a repo root is opened
- ✅ readDirectoryFiles ignores leftover top-level blueprints when a repo root is opened
- ✅ readDirectoryFiles still loads an explicitly opened leftover blueprints folder
- ✅ readDirectoryFiles ignores leftover top-level blueprints on a repo root without .archlens
- ✅ readFile splits path and traverses directory handle recursively to return content
- ✅ writeFile creates directory structure and file handles to write content

### filterFeatureMarkdown

#### filterFeatureMarkdown

- ✅ returns the original markdown when the query is empty
- ✅ keeps matching list items and their ancestor headings
- ✅ keeps all descendants under a matching heading
- ✅ keeps parent package/file headings when a nested suite matches
- ✅ counts matching feature list items
- ✅ package mode keeps only the matching top-level ## section

### filterSelectedDependencyFocus

#### filterSelectedDependencyFocus

- ✅ collects selected node plus transitive upstream and downstream neighbors
- ✅ includes upstream dependents when selecting a mid-chain node
- ✅ includes all transitive upstream callers when selecting a leaf
- ✅ does not include sibling-only branches via a shared upstream
- ✅ filters nodes when enabled; passes through when disabled or unselected
- ✅ keeps upstream callers when focusing a dependency target
- ✅ includes all group children when the caller connects to the group shell
- ✅ includes upstream callers of a grouped child via the group edge
- ✅ collectUpstreamNeighborhood returns only incoming transitive callers
- ✅ collectDownstreamNeighborhood returns only outgoing transitive targets
- ✅ buildDependencyGraphModel assigns hop distances and totals
- ✅ resolveDependencyRoles labels upstream and downstream peers
- ✅ collectDependencyNeighborhoodWithExternals adds externals on closure edges
- ✅ filterSelectedDependencyFocusNodes includes externals when requested

### ForensicsSection

#### ForensicsSection

- ✅ links to TraceLens scoped to the selected entity
- ✅ renders readonly metrics and hotspot concern badge
- ✅ shows composite risk when blast radius is provided
- ✅ shows knowledge silo badge
- ✅ toggles coupling lens via workspace display when peers are linked
- ✅ shows focus hint when coupling lens is on and node is selected
- ✅ renders trend dashboard with churn sparkline and coupling mini graph
- ✅ renders ownership breakdown when authors are present
- ✅ selects coupled peer from mini graph when linked
- ✅ shows helper text for the section and each metric
- ✅ renders dual churn windows and acceleration when present
- ✅ renders imported files and selects linked peers

### ForensicsTrendPanel

#### ForensicsTrendPanel

- ✅ renders churn, author and complexity micro charts for rollups
- ✅ renders hotspotScore sparkline and getting-worse label

### GoldenJourneyTour

#### GoldenJourneyTour

- ✅ renders estate product map and six journey steps with deep links
- ✅ renders the product chip in accent ink so the label stays readable on a light page

### Header

#### Header Component

- ✅ renders branding and breadcrumbs

### hiddenExternalConnectionGhosts

#### buildHiddenExternalConnectionGhosts

- ✅ returns empty output when disabled
- ✅ creates ghost node and dashed edge for hidden external on closure edge
- ✅ includes direct hidden external edge from the selection

### highlightQuerySources

#### highlightQuerySources

- ✅ loads highlight queries for all shipped grammars

### hotspotHeatmap

#### applyHotspotHeatmap

- ✅ sets transient hotspotHeat from scores when enabled
- ✅ clears heat when disabled

#### hotspotHeatIntensity

- ✅ returns 0 when forensics is missing
- ✅ returns 0 when hotspotScore is missing
- ✅ returns the score when in range
- ✅ clamps out-of-range scores

#### hotspotHeatmapMinimapColor

- ✅ returns null for zero intensity
- ✅ returns a red-scale hex for positive intensity

### immediateServiceWorkerUpdate

#### acceptsServiceWorkerUpdateMessage

- ✅ accepts a skip-waiting message from this origin
- ✅ rejects a skip-waiting message from another origin

#### clientRequestedImmediateUpdate

- ✅ is true when a controlled page already reloaded for Refresh
- ✅ stays false for an ordinary visit so the banner can wait
- ✅ ignores a client url that cannot be parsed

#### isSkipWaitingMessage

- ✅ recognises the message workbox sends when Refresh is accepted
- ✅ rejects other messages

### importMermaid

#### previewMermaidImport

- ✅ returns parse result and merge plan for new nodes

### initBrowserPostHog

#### createAnalyticsSession

- ✅ does not call the client when analytics is disabled
- ✅ initialises cookie persistence for SPA navigation, replay and error tracking
- ✅ opts back in without a second init after stop
- ✅ does not opt out when tracking never started

### initialState

#### createDiagramInitialState

- ✅ boots an empty diagram on the current schema contract, not legacy semver

### injectBuildIdMeta

#### injectBuildIdMeta

- ✅ injects app-build-id into the document head once

#### resolveDeployIdentity

- ✅ uses the full GitHub SHA and a 12-character build id in CI
- ✅ falls back to VITE_APP_BUILD_ID when GitHub SHA is absent

#### serializeVersionJson

- ✅ emits sha and buildId for live smoke checks

### inTabCliSandbox

#### createInTabCliSandbox

- ✅ stops the session by aborting, terminating the worker, and dropping held source files

### ioState

#### ioState Actions & State Management

- ✅ should open workspace, read blueprint.yaml and mark workspace as open
- ✅ runs browser repo scan from a mocked source directory and opens generated blueprints
- ✅ attaches TraceLens git hotspots when the picked folder has git history
- ✅ attaches TraceLens git hotspots when an in-tab CLI scan finishes
- ✅ cancels an in-flight browser lite scan without opening a workspace
- ✅ recovers when ZIP pick is cancelled after folder pick is unavailable
- ✅ runs browser repo scan from a ZIP and opens generated blueprints
- ✅ recovers when the ZIP is invalid without hanging the chooser
- ✅ should catalog all systems on open and lazy-load when selecting another

##### browser scan map persist

- ✅ writes scan YAML into a picked folder and then allows disk commit
- ✅ ignores a second persist while a folder save is already in flight
- ✅ leaves the map in memory when save is declined
- ✅ opens the persist prompt instead of writing when Save runs on a memory scan
- ✅ downloads YAML without attaching a folder workspace

##### loadSchema error handling

- ✅ should load content and return true on successful parsing
- ✅ should return false if loadSchema is cancelled by user
- ✅ should return false if loadSchema throws

##### openBundledSample

- ✅ opens from prebuilt catalog and only reads the entry YAML
- ✅ does not overwrite a folder workspace when sample load finishes after folder open
- ✅ keeps sample mode when the folder picker is cancelled
- ✅ does not apply sample ports when finalize loses to a newer folder open
- ✅ refreshes onto the revision loaded by the new remote session

##### openWorkspaceDirectory edge cases

- ✅ should fail if no files are returned from workspace
- ✅ should log/skip invalid schemas and continue if at least one schema is valid
- ✅ should fail if all schema files fail to parse
- ✅ discards IndexedDB drafts whose topology no longer matches disk YAML

##### saveActiveDiagram logic

- ✅ should delegate to saveSchema when workspace is not open
- ✅ should delegate to saveSchema for bundled sample workspaces
- ✅ finishes the pending-change check before a workspace save resolves
- ✅ should write to file successfully when workspace is open
- ✅ should return false if writeFile fails or throws when workspace is open

##### saveSchema error handling

- ✅ should return false if saveSchema port operation fails
- ✅ should return false and log error if saveSchema throws
- ✅ reloads the written YAML when no folder workspace is open
- ✅ writes a named blank canvas into a picked folder

### ioState.collabComments

#### ioState collab comments

- ✅ marks the room active after join so the comment thread can render
- ✅ marks the room active when presence arrives before join resolves
- ✅ passes persisted comments into the room and drops a room delete from the sidecar
- ✅ keeps a sidecar comment the room never had when leaving
- ✅ loads the sidecar for the diagram that was just opened
- ✅ does not seed a room-deleted comment back when the sidecar write is still stale
- ✅ does not write another diagram’s threads into the open sidecar
- ✅ writes a peer comment to its sidecar when the room switches files

### ioState.collabWorkspace

#### workspace collab room

- ✅ shares every open diagram and switches files without leaving the room
- ✅ keeps a joiner file that the room does not have and still lists the sibling

### isomorphicGitHistory

#### collectGitProvenanceFromFs

- ✅ reads origin URL, HEAD commit and current branch from the checkout

#### loadBrowserGitHistory

- ✅ reports missing only when the folder has no git checkout
- ✅ reports included when .git exists even if the lookback window is empty
- ✅ does not treat a gitdir file as a missing checkout
- ✅ includes origin provenance from the directory handle checkout

#### loadGitHistoryFromFs

- ✅ reads non-merge commits and changed paths the way CLI git log would

### LayoutEngineControls

#### LayoutEngineControls

- ✅ updates store and applies layout when an engine is picked without saved positions
- ✅ confirms before overwriting saved node positions
- ✅ shows the confirmation modal even when only some nodes have saved x/y positions

### layoutUtils

#### getAbsoluteNodePosition

- ✅ accumulates parent offsets for nested nodes

#### getClosestHandles

- ✅ uses the facing sides when the target sits beside the source
- ✅ uses top-to-bottom handles when the target is above the source
- ✅ supports LR routing when requested

#### isDesktopViewport

- ✅ returns true when the sm breakpoint matches
- ✅ returns false below the sm breakpoint

#### layoutGroupedDomainNodes

- ✅ keeps downstream externals below a multi-child system boundary on initial layout
- ✅ places a person above the system they use

#### layoutUtils forensics plumbing

- ✅ maps node forensics onto RF node data
- ✅ preserves forensics when rebuilding schema from canvas
- ✅ preserves git source provenance when rebuilding schema from canvas

#### mapDomainDepsToRFEdges

- ✅ drops duplicate from→to edges that would share a React key

#### mapDomainNodesToRFNodes

- ✅ gives a card a size before React Flow measures it
- ✅ maps group parents and nested children with parentId
- ✅ does not set React Flow parentId for diagram-membership parentEntityRef
- ✅ round-trips parentEntityRef through rebuildSchemaFromCanvas
- ✅ uses crypto.randomUUID when a mapped node has no entityRef

#### resolveDragGroupMembership

- ✅ parents a node when dragged into a group boundary
- ✅ unparents a node when dragged outside its group boundary
- ✅ selects innermost group (smallest area) when nested/overlapping
- ✅ does not re-parent group containers when dragged

#### shouldAutoLayoutOnLoad

- ✅ skips auto layout only when every node has saved coordinates
- ✅ runs auto layout when only some nodes have coordinates
- ✅ runs auto layout for grouped context when coordinates are absent
- ✅ runs auto layout when saved coordinates sit in one stack
- ✅ runs auto layout when multiple top-level nodes are stacked at (0, 0)
- ✅ runs auto layout when nodes are missing coordinates

### layoutUtils.direction

#### dependency edge direction visuals

- ✅ maps domain deps with a closed arrow marker toward the target
- ✅ paints relationship labels with the map surface and ink
- ✅ keeps publish-subscribe edges animated by default
- ✅ animates edges incident to the selected node
- ✅ animates all edges when selected-dependencies focus mode is on
- ✅ preserves already-animated edges
- ✅ disables all edge animation when preferReducedMotion is set
- ✅ caps liteCanvas animation to edges incident to the selection

### lazyLayoutEngine

#### lazyLayoutEngine

- ✅ does not call the loader until computeLayout runs
- ✅ reuses the loaded adapter on subsequent calls

### LeftWorkspacePanel

#### LeftWorkspacePanel

- ✅ switches between TraceLens and Schema tabs without closing the panel
- ✅ shows only TraceLens in the extension explorer, without ChaosLens, Schema, or worst offenders

### LensToolbarControls

#### LensToolbarControls

- ✅ does not render a TraceLens toolbar toggle
- ✅ does not render coupling lens in the toolbar
- ✅ toggles resilience mode from the toolbar
- ✅ shows guidance when resilience is unavailable on component diagrams

### LiteCanvasButton

#### LiteCanvasButton

- ✅ toggles lite canvas from the bottom toolbar

### liteScanLimits

#### liteScanLimits

- ✅ accepts CLI-supported source extensions and skips declarations
- ✅ limits lightweight import extraction to JS/TS
- ✅ treats package manifests and csproj as metadata
- ✅ recognizes Terraform and Pulumi as IaC inputs, not application sources

### liteScanProgress

#### liteScanProgress

- ✅ formats file counts against the cap and walking discovery separately
- ✅ formats the byte budget in decimal megabytes
- ✅ treats the byte budget as binding after the walk, not during discovery
- ✅ names each phase for accessible status copy

### LiveSchemaPreview

#### LiveSchemaPreview

- ✅ fetches latest schema and renders pretty JSON
- ✅ shows an error when the channel is invalid
- ✅ shows an error when fetch fails

### MarkdownView

#### MarkdownView

- ✅ shows a failure when the markdown libraries do not load

### materializeCouplingGhost

#### materializeCouplingGhostOnDiagram

- ✅ adds workspace entities as external dependencies
- ✅ materializes unmapped filepaths as new component nodes

### memoryScanWorkspace

#### createMemoryScanWorkspacePort

- ✅ serves YAML from memory and reports directory name

### mergeCollabWorkspaceSystems

#### mergeLoadedSystemsWithRoom

- ✅ adds a sibling from the room without replacing the open file
- ✅ keeps the joiner file when that path is absent from the room

### MermaidPreview

#### MermaidPreview Component

- ✅ initializes mermaid in strict mode so imported diagram HTML is sanitized
- ✅ renders loading state initially then displays rendered SVG
- ✅ displays visualization error when render fails
- ✅ opens and closes expanded portal view
- ✅ keeps the expanded pan surface out of the tab order because zoom uses buttons

### MobilePanelToggles

#### MobilePanelToggles

- ✅ opens the explorer panel from a labelled button
- ✅ opens the properties panel from a labelled button
- ✅ hides when explorer is open
- ✅ hides when properties panel is open

### modalBreadcrumbStack

#### modalBreadcrumbStack

- ✅ pushes a history entry on open and closes the modal on popstate without leaving the page
- ✅ pops the synthetic history entry when closed programmatically
- ✅ does not call history.back() when another route navigation already replaced history.state
- ✅ closes nested modals in LIFO order on successive back events
- ✅ supports closeTopModalBreadcrumb and closeAllModalBreadcrumbs

### ModalShell

#### ModalShell

- ✅ provides dialog semantics, Escape/backdrop dismissal, and Back-button closing
- ✅ stays open under React StrictMode without firing spurious history.back()

### MonteCarloControls

#### MonteCarloControls

- ✅ renders current config and reports changes

### NameBlankWorkspaceDialog

#### NameBlankWorkspaceDialog

- ✅ saves as a file with the typed name
- ✅ blocks continue unsaved until the risk is acknowledged
- ✅ disables folder save when the picker is unavailable

### navigateToWorkspaceEntity

#### navigateToWorkspaceEntity

- ✅ updates the URL and lets useUrlSync load the diagram
- ✅ uses the diagram entityRef in the URL when the target is a diagram
- ✅ returns false when the entity is not in the catalog

### navigationController

#### navigationController

- ✅ builds unified diagram and modal breadcrumb frames in order
- ✅ navigateBack closes the topmost modal before invoking diagram or history back
- ✅ navigateToPath closes open modals before calling setLocation

### NodeCommentsSection

#### NodeCommentsSection

- ✅ labels the comment field and renders bodies as text, not HTML
- ✅ shows read-only hint and hides the form in sandbox/sample mode
- ✅ adds, resolves, and deletes the local author comment

### nodeTypes

#### NODE_TYPES

- ✅ lists interface in the component catalog

### OfflineBanner

#### OfflineBanner

- ✅ is hidden when network status reports online
- ✅ shows when network status reports offline on mount
- ✅ toggles when the network status port notifies changes

### openChaosSpecOnCanvas

#### openChaosSpecOnCanvas

- ✅ navigates to the target diagram, selects it and applies the ChaosSpec
- ✅ runs simulation when requested
- ✅ fails when the diagram is missing from the workspace catalog
- ✅ surfaces apply errors after navigation

### openRefactorOnCanvas

#### openRefactorOnCanvas

- ✅ navigates to the offender with coupling and guided boundary highlights

### openSimulateFailureOnCanvas

#### openSimulateFailureOnCanvas

- ✅ navigates to the diagram and starts a ChaosLens simulation at the offender

### openWorkspaceFromCatalog

#### loadWorkspaceFromCatalog

- ✅ loads only the entry YAML and installs the prebuilt catalog
- ✅ throws when the entry path is missing from the catalog

### pages

#### docs link resolution

- ✅ resolves relative markdown links within the guide
- ✅ registers the BlueprintSpec and ChaosSpec guide pages
- ✅ names share, rooms and comments on a page you can send, with no video embed
- ✅ registers product CTAs for each product guide chapter
- ✅ resolves in-app AdviceLens entry link
- ✅ resolves absolute docs paths
- ✅ registers the privacy policy page without putting it in the Tech sidebar
- ✅ registers the editor on the Surfaces sidebar and the packaging how-to under Learn
- ✅ registers the editor parity roadmap on the Tech sidebar
- ✅ registers CI workflows and Tech sidebar pages
- ✅ groups docs nav into Start/Surfaces/Tech hubs and sidebar
- ✅ marks Start vs Surfaces vs Tech hubs active without colliding on CI workflows
- ✅ resolves the sidebar section for a docs path
- ✅ registers the AdviceLens engine reference page
- ✅ resolves feature report pages
- ✅ registers ADR index and detail pages with frontmatter intact
- ✅ registers the changelog next to ADRs in Tech docs
- ✅ presents YAML frontmatter as structured fields, not a code fence
- ✅ describes canvas IaC as coming from lite scan or the CLI with the same significance filter
- ✅ resolves current guide chapter paths
- ✅ resolves in-app TraceLens links
- ✅ resolves in-app workspace links
- ✅ maps screenshot assets under /docs-assets
- ✅ serves guide GIFs from the docs-media host when that base is set

#### stripHtmlComments

- ✅ removes HTML comments used as reporter placeholders

### parseTodayJobs

#### docs/today-jobs.md

- ✅ is the source for the landing-page jobs

#### parseTodayJobsMarkdown

- ✅ parses id, title, blurb, why, steps, command and actions
- ✅ skips headings without an id pipe
- ✅ treats in-app paths as start links

### partitionLayoutComponents

#### partitionLayoutComponents

- ✅ splits disconnected subgraphs

### planNodeNameUpdate

#### planNodeNameUpdate

- ✅ updates entityRef when the slug is unique
- ✅ keeps the name only when the slug collides
- ✅ keeps the name only when the slug is unchanged

### posthogConfig

#### resolvePostHogConfig

- ✅ disables capture when the project key is missing
- ✅ uses the shared reverse-proxy ingest host when the host env is unset
- ✅ honours POSTHOG_HOST
- ✅ reports the missing-key message in development without throwing
- ✅ does not report missing keys in production or tests

### prerenderHtml

#### injectPrerenderedPageHtml

- ✅ rewrites head tags and injects crawlable body content inside #root

### PropertyPanel

#### PropertyPanel UI Component

- ✅ should render External Dependencies section when no node is selected and workspace is loaded
- ✅ should render Workspace config when no node is selected, and Catalog when tab is clicked
- ✅ shows Catalog when the stored right panel tab is catalog
- ✅ should render Diagram C4 Level selector and trigger updateSchemaLevel on change
- ✅ does not offer Code Level when changing a diagram C4 level
- ✅ does not offer Code Module when changing a node type
- ✅ should render read-only Diagram entityRef from workspaceName or schema.name
- ✅ should trigger node creation when catalog component is clicked in Catalog tab
- ✅ should trigger group node creation when Group / Boundary component is clicked in Catalog tab
- ✅ always shows a labelled comment thread on the diagram when no node is selected
- ✅ always shows a labelled comment thread on a node, with live comments when the room is active
- ✅ shows the comment thread from live presence when the room-active flag lags
- ✅ shows resolve and delete for a sidecar comment outside a room
- ✅ keeps resolve and delete when the client id changes but the author key matches
- ✅ should display node attributes editor when a node is selected
- ✅ should rename node and metadata attributes when edited in node details
- ✅ should allow adding custom metadata attributes to the component
- ✅ should allow editing active connection descriptions
- ✅ shows child level externals when selected node has a child diagram with externals

### PropertyPanel.resilience

#### PropertyPanel resilience tabs

- ✅ shows simulation tab by default and switches to properties

### propertyPanelTitle

#### resolvePropertyPanelTitle

- ✅ labels ChaosLens while resilience mode is active
- ✅ labels Dependency when an edge is selected
- ✅ labels the selected node type when known
- ✅ falls back to Diagram for component/code canvas
- ✅ falls back to Canvas for higher-level diagrams

### rankOffenders

#### loadedSystemsHaveForensics

- ✅ returns true when any node has forensics
- ✅ returns false when no forensics blocks exist
- ✅ deduplicates repeated entityRefs and skips external-in-context proxies for owned nodes
- ✅ computes fanInCount, hiddenCouplingCount, and isBusFactorRisk and filters by bus-factor and coupled

#### offenderMatchesEntityScope

- ✅ matches descendants by entityRef prefix and containerId

#### rankForensicsOffenders

- ✅ ranks component hotspots by score and classification
- ✅ filters hotspots and silos
- ✅ ranks refactor candidates by complexity × churn with distributed-ownership boost
- ✅ boosts refactor ranking when ChaosLens shows critical-path exposure
- ✅ includes dependency count as structural context on ranked rows
- ✅ ranks container rollups and ignores component diagrams in containers scope
- ✅ filters heating offenders by churn acceleration
- ✅ filters prod and test offenders separately

### reactFlowGraphChangeAdapter

#### reactFlowGraphChangeAdapter

- ✅ applies React Flow 13 node and edge change lists without the removed helpers

### RecommendationsList

#### RecommendationsList

- ✅ renders ranked recommendations with source labels
- ✅ renders empty message when provided
- ✅ renders action buttons and handles clicks
- ✅ renders narration detail and AdviceLens label when present

### remoteCatalogRefresh

#### remote catalog refresh offer

- ✅ stays hidden until a newer revision exists
- ✅ offers a newer revision and hides it after the user keeps the current snapshot
- ✅ asks before refresh when drafts exist

#### runRemoteCatalogRefresh

- ✅ does not load a snapshot when drafts are unconfirmed
- ✅ loads the new snapshot on the current diagram after drafts are cleared
- ✅ keeps the canvas when the remote catalog falls back to bundled files
- ✅ returns failed when opening the refreshed catalog throws

### remoteCatalogWorkspace

#### Feature: Hosted sandbox reads remote catalog

- ✅ follows latest pointer → catalog → lazy YAML consume protocol
- ✅ rejects diagram paths that are not listed in the remote catalog
- ✅ checks latest without replacing the snapshot already on the canvas
- ✅ isolates catalog cache per createRemoteCatalogWorkspaceAdapter instance

### renderGuideHtml

#### renderGuideHtml

- ✅ paints the TraceLens guide from a sized still instead of the GIF
- ✅ numbers a repeated heading the same way the markdown view does
- ✅ leaves source-file links as written
- ✅ opens absolute http links in a new tab
- ✅ rewrites ADR and changelog markdown links to in-app routes
- ✅ rewrites the editor parity roadmap markdown link to an in-app route

### requestServiceWorkerUpdate

#### cacheBustingReloadPath

- ✅ returns a same-origin relative path so location.replace cannot open-redirect

#### cacheBustingReloadUrl

- ✅ adds a unique query param so the next navigation is not a cached shell

#### freshNavigationResponse

- ✅ follows the pretty-URL redirect and returns the final page
- ✅ serves the cached shell when the network fetch fails
- ✅ sends the browser to the same page without al_refresh when nothing else can load

#### navigationBody

- ✅ copies a redirected guide response so Chrome does not fail the navigation
- ✅ returns a direct shell response unchanged

#### pathWithoutRefreshParam

- ✅ removes the cache-bust param so a later deploy can wait for Refresh

#### refreshNetworkUrl

- ✅ fetches the site shell for an app route so the precache cannot answer Refresh
- ✅ fetches the website page itself so a guide refresh stays on that document
- ✅ fetches the site shell for client-only routes that are not prerendered
- ✅ fetches the prerendered ADR index instead of the shell

#### reloadWithoutServiceWorker

- ✅ unregisters every worker then reloads so the next document is not a stale shell
- ✅ clears Cache Storage before reload so a controlling worker cannot serve the old shell
- ✅ still reloads when skipWaiting throws because the waiting worker never installed
- ✅ still reloads when unregister rejects
- ✅ reloads when service worker cleanup never settles
- ✅ still reloads when listing registrations throws

#### requestServiceWorkerUpdate

- ✅ resolves without calling update when there is no registration
- ✅ asks the registration to check for an update
- ✅ swallows the AbortError Chrome raises when it cancels the update
- ✅ swallows a TypeError when the browser cannot fetch sw.js
- ✅ swallows a TypeError when service worker installation fails
- ✅ swallows a NetworkError from a transient update fetch
- ✅ swallows a Failed to fetch TypeError on the update request
- ✅ propagates a genuine update failure
- ✅ propagates a TypeError that is not a script-fetch failure
- ✅ propagates a Chrome ServiceWorker TypeError that is not a fetch failure

#### waitForControllerChange

- ✅ resolves when the waiting worker takes control
- ✅ resolves false when the waiting worker never takes control

### resetToEmptyWorkspace

#### resetToEmptyWorkspace

- ✅ clears sandbox systems and leaves a blank diagram
- ✅ drops sample systems and sample flags so the catalog cannot come back
- ✅ promotes the URL entity when the blank canvas is named

### resilienceState

#### resilienceState

- ✅ expands the property panel when entering resilience mode on desktop
- ✅ shows external callers and targets when entering resilience mode
- ✅ keeps the property panel collapsed when entering resilience mode on mobile
- ✅ keeps the property panel collapsed when a simulation completes on mobile
- ✅ does not expand the property panel when a simulation completes on desktop
- ✅ materializes unresolved externals when entering resilience mode
- ✅ rewires missing dependency edges when materializing resilience externals
- ✅ materializes connected external neighbors before simulating
- ✅ expands through an auth proxy into its home diagram when faulting session-db
- ✅ includes upstream transitive callers in the simulation scope
- ✅ runs simulation against the active workspace schema
- ✅ resets telemetry view when leaving resilience mode
- ✅ clears simulation when leaving resilience mode
- ✅ stores Monte Carlo settings for the next simulation run
- ✅ clamps Monte Carlo values to supported ranges
- ✅ defaults Monte Carlo config to engine-aligned values
- ✅ persists safeguard toggles to node properties for schema explorer and draft diff
- ✅ loads a ChaosSpec YAML scenario onto the active diagram
- ✅ rejects ChaosSpec YAML when diagramRef does not match
- ✅ runs simulation from configured faults without a selected node
- ✅ supports multiple faults in the scenario list
- ✅ removes a fault from the scenario list
- ✅ simulates a region outage at a specific node
- ✅ pins and clears a baseline simulation result for what-if comparison

### resolveCouplingEdges

#### findNodeIdByFilepath

- ✅ resolves normalized filepaths to canvas node ids
- ✅ resolves workspace catalog filepaths to on-canvas entity refs

#### resolveAllCanvasCouplingEdges

- ✅ collects coupling edges from every node on the diagram

#### resolveCouplingEdges

- ✅ returns empty when selected node has no coupled files
- ✅ maps coupledFiles paths to nodes on the canvas via properties.filepath
- ✅ resolves coupled peers from the workspace catalog when not on the active canvas
- ✅ normalizes path separators and leading ./ when matching
- ✅ returns empty when selected node is missing
- ✅ skips self-coupling if filepath matches the selected node

#### resolveImportPeerPaths

- ✅ maps importedFiles paths to nodes on the canvas

### resolveFileDependencies

#### resolveFileDependencies

- ✅ resolves direct and transitive upstream and downstream file dependencies with hop counts
- ✅ handles cycles without infinite loops and deduplicates by filepath
- ✅ filters out test nodes when showTests is false
- ✅ falls back to loadedSystems for cross-system provenance and filepaths
- ✅ returns empty lists when filepath is missing or unmatched

### resolveLiveSchemaUrl

#### parseLiveSchemaFence

- ✅ defaults empty body to blueprint latest
- ✅ accepts channel-only fences as blueprint
- ✅ accepts kind + channel fences
- ✅ rejects invalid fences

#### resolveLiveSchemaUrl

- ✅ defaults empty channel to latest blueprint under /
- ✅ accepts latest and versioned blueprint channels
- ✅ resolves chaos schema channels
- ✅ joins with Vite BASE_URL when not root
- ✅ rejects path traversal and unknown channels

### resolveSelectedNode

#### findSelectedEdge / isEdgeEndpointMissing

- ✅ finds selected edge by id
- ✅ detects dangling edge endpoints

#### resolveSelectedRfNode

- ✅ matches by react-flow id or entityRef

#### resolveSelectedSchemaNode

- ✅ resolves schema node from RF selection
- ✅ falls back to resolving schema node by selectedNodeId when RF node is undefined
- ✅ returns null when nothing is selected

### resolveTraceLensScopeDiagrams

#### resolveDiagramPathsForEntityScope

- ✅ collects home and child diagram paths from the workspace catalog
- ✅ collects descendant container and component diagrams in the scoped subtree

### restoreEmptyWorkspaceDraft

#### restoreEmptyWorkspaceDraft

- ✅ rehydrates an IndexedDB blank-canvas draft onto the empty workspace
- ✅ does not restore when a folder workspace is open
- ✅ does not restore when the in-memory canvas already has nodes
- ✅ does not restore immediately after an explicit blank start
- ✅ rehydrates a named saved draft for its workspace URL
- ✅ rehydrates the create-zoom child and its working copy for a child URL
- ✅ rehydrates an empty create-zoom child when that working copy has no nodes
- ✅ rehydrates a nested create-zoom when the URL is the grandchild diagram
- ✅ keeps a node URL on the create-zoom child instead of inventing an empty grandchild
- ✅ rehydrates an empty nested create-zoom when that diagram was saved

### rewriteDagreBrowserShims

#### rewriteDagreBrowserShim

- ✅ exports the real graphlib module from dagre’s browser shim
- ✅ loads dagre lodash helpers with require instead of window._

### rewritePrecacheHtmlUrls

#### dropPrecacheWasm

- ✅ drops tree-sitter and chaoslens wasm so Firefox install does not wait on 14MB binaries

#### prettyUrlForHtmlPrecache (Cloudflare Pages pretty-URLs)

- ✅ maps index.html shells to the directory URL that returns 200
- ✅ leaves non-HTML and already-pretty URLs unchanged

#### rewritePrecacheHtmlUrls

- ✅ rewrites globbed index.html entries so Workbox never fetches a 308
- ✅ rewrites the live generateSW HTML set to directory URLs
- ✅ dedupes rewritten index.html against an explicit / shell entry

#### sanitizePrecacheManifest

- ✅ rewrites HTML 308s and drops wasm from the live-style generateSW set

### robots

#### robots.txt

- ✅ allows Google-Extended and AI search/user agents, disallows bulk trainers

### runBrowserAnalysisWorker

#### runBrowserAnalysisWorker

- ✅ resolves with the worker result and terminates the worker
- ✅ asks the worker to score complexity from the syntax tree
- ✅ forwards worker log records to the caller logger
- ✅ cancels the worker when the scan is aborted
- ✅ rejects when the worker reports a failure
- ✅ stamps git origin onto YAML when the scan root has a checkout

### runResilienceSimulationAsync

#### runResilienceSimulationAsync

- ✅ uses WASM integrityHeat without merging TypeScript integrity
- ✅ does not hybrid-merge TypeScript when WASM returns empty integrityHeat
- ✅ falls back to the TypeScript engine when WASM is unavailable
- ✅ propagates WASM simulation errors instead of falling back
- ✅ logs WASM unavailability through the injected logger
- ✅ normalizes legacy WASM target-side SPOF advice to canonical caller-side recommendations

### safeguardHighlights

#### applySafeguardHighlights

- ✅ marks nodes with persisted or session safeguards when resilience mode is on
- ✅ clears safeguard styling when resilience mode is off

### sampleMapScanOffer

#### shouldOfferSampleMapScan

- ✅ offers a scan on the golden-journey map before Chaos
- ✅ keeps the offer on a diagram inside the golden-journey estate
- ✅ stays off other samples, a real workspace, and the Chaos lens

### SampleMapScanOffer

#### SampleMapScanOffer

- ✅ shows a keyboard-reachable scan control on the sample map and does not scan until used
- ✅ starts a folder scan from the control and leaves the sample when the picker is cancelled
- ✅ starts a ZIP scan from the upload control and opens the scanned map
- ✅ is hidden off the golden-journey sample

### SamplesDialog

#### SamplesDialog

- ✅ renders nothing when closed
- ✅ renders all configured samples with descriptions and tech stacks
- ✅ calls onSelectSample with the sample entityRef when a card is clicked
- ✅ calls onClose when the close button is clicked

### sampleWorkspaceLoader

#### loadSampleWorkspaceSession

- ✅ createSampleWorkspacePort uses bundled adapter when remote env is unset
- ✅ createSampleWorkspacePort prefers remote adapter when env is set
- ✅ uses bundled catalog when remote env is unset
- ✅ falls back to bundled catalog when remote manifest is unavailable
- ✅ uses remote catalog when manifest resolves and keeps that revision on the same port

### SandboxSection

#### SandboxSection

- ✅ renders the YAML preview label once

### sandboxWorkspace

#### sandboxWorkspace

- ✅ builds entity-ref workspace paths
- ✅ preserves AdviceLens when building breadcrumb links
- ✅ preserves TraceLens when building breadcrumb links
- ✅ preserves ChaosLens when building breadcrumb links

### SaveScanMapDialog

#### SaveScanMapDialog

- ✅ names save, download and keep-in-memory actions
- ✅ keeps the map in memory on Escape
- ✅ disables folder save when the picker is unavailable

### schemaCompare

#### schemaCompare

- ✅ treats position-only differences as equal topology
- ✅ detects extra / changed dependencies
- ✅ keeps matching draft (with positions) on open
- ✅ discards topologically stale draft in favor of disk
- ✅ uses disk when there is no draft
- ✅ detects parentEntityRef changes as topology drift

### Searchbar

#### Searchbar Component

- ✅ renders search input with placeholder
- ✅ renders matching results in a body portal above the toolbar
- ✅ filters and displays nodes matching search query
- ✅ lists matches from diagrams that are not open yet
- ✅ lists current-diagram matches before other diagrams
- ✅ respects showTests filtering state
- ✅ handles clearing search input
- ✅ navigates to the selected node when dropdown item is clicked
- ✅ navigates to nodes on other diagrams
- ✅ navigates dropdown using arrow keys and selects with Enter
- ✅ closes dropdown when Escape key is pressed

### searchWorkspaceNodes

#### searchWorkspaceNodes

- ✅ returns empty results for blank queries
- ✅ lists current-diagram matches before other diagrams
- ✅ continues through nodes on diagrams that are not loaded yet
- ✅ prefers the current diagram copy when the same entityRef exists elsewhere
- ✅ respects showTests and directional external filters

### selectBundledSampleEntryPath

#### resolveDemoLandingEntityRef

- ✅ returns ArchLens when the catalog includes it
- ✅ uses the opened diagram when ArchLens is absent
- ✅ falls back to golden-journey when nothing else is available

#### selectBundledSampleEntryPath

- ✅ prefers ArchLens context when present
- ✅ falls back to golden-journey when ArchLens is absent
- ✅ falls back to context then first entry
- ✅ throws when catalog is empty
- ✅ selects the requested sample entityRef when present in the catalog

### SelectedDependencySection

#### SelectedDependencySection

- ✅ shows from/to refs, description and dangling warning when endpoints missing
- ✅ lets the user edit dependency type
- ✅ offers implements as a dependency type

### selfLoopEdge

#### selfLoopEdgePath

- ✅ places the self-relationship label outside the node so the stroke is visible

### sessionLayoutCache

#### sessionLayoutCache

- ✅ stores and retrieves layouts by file path and schema fingerprint
- ✅ misses when the schema fingerprint changes

### shellPrecacheRequest

#### shellPrecacheRequest

- ✅ requests the navigation shell as HTML so Cloudflare can inject the Web Analytics beacon

### simulationScopeHighlights

#### applySimulationScopeHighlights

- ✅ marks nodes outside the simulation scope as out-of-scope
- ✅ clears out-of-scope styling when disabled
- ✅ keeps group frames visible when a child is in scope

### siteSeo

#### siteSeo catalog

- ✅ writes the homepage snippet as one sentence a search result can show whole
- ✅ repeats the homepage snippet in the HTML shell and the PWA manifest
- ✅ resolves distinctive homepage metadata with social share image
- ✅ gives each product surface a unique title and description
- ✅ covers every docs page path with an SEO record
- ✅ covers the ADR index in the SEO catalog
- ✅ covers the changelog in the SEO catalog
- ✅ covers the editor parity roadmap and keeps it out of the sitemap
- ✅ marks workspace routes as non-indexable with a workspace title
- ✅ builds a sitemap that lists indexable URLs and omits workspace
- ✅ builds JSON-LD graph with Organization, WebSite and SoftwareApplication nodes

### SourceCodeDialog

#### SourceCodeDialog

- ✅ renders nothing when closed
- ✅ shows loaded source content when open
- ✅ shows scan system name when present on provenance
- ✅ renders informative helper card when source preview is unavailable
- ✅ does not render a link when the viewer URL is a javascript: payload
- ✅ allows user to save PAT token for private repository access
- ✅ does not use a javascript: custom repo URL as a link href
- ✅ builds an https viewer link from a custom GitHub repo URL
- ✅ ignores javascript: viewer URLs returned by the loader
- ✅ allows navigating to upstream and downstream dependency files with Back/Forward history
- ✅ virtualizes huge dependency lists and filters instantly by search query
- ✅ supports keyboard navigation (ArrowDown, Enter, Escape) inside the dependency drawer

### SourceCodeSection

#### SourceCodeSection

- ✅ renders null when no filepath is provided
- ✅ renders source code section with direct link when filepath and source are provided
- ✅ opens in editor when extension handles the file, and falls back to dialog when not found

### StartupWorkspaceDialog

#### StartupWorkspaceDialog

- ✅ renders intent buckets with sample strip when open
- ✅ leaves the chooser on Escape
- ✅ renders nothing when closed
- ✅ invokes handlers from the embedded entry panel
- ✅ surfaces sandbox loading feedback while open is in progress

### store

#### Blueprint Store Integration Helper Actions

- ✅ should resolve relative path correctly

### summarizeWorkspaceForensics

#### summarizeWorkspaceForensics

- ✅ returns zeros for an empty workspace
- ✅ aggregates topology and forensics across diagrams without double-counting entityRefs
- ✅ counts topology even when no TraceLens blocks are present
- ✅ scopes complexity metrics to an entity subtree when scopeEntityRef is set

### TelemetryPanel

#### TelemetryPanel

- ✅ explains when SLA is unchanged but integrity degraded

### TodayJobs

#### TodayJobs

- ✅ shows steps under the selected job and names the action on each card

### ToolbarShareButton

#### ToolbarShareButton

- ✅ opens a session dialog with who is online instead of copying immediately
- ✅ shows how many people are in the session

### traceLensBrowserScanCopy

#### browserScanReadyMessage

- ✅ announces git hotspots when history was attached
- ✅ says this folder has no git history without claiming the tab cannot do git

#### traceLensMissingForensicsCopy

- ✅ tells a browser-scan workspace the folder has no git rather than that the tab cannot do git
- ✅ explains a failed git read without claiming CI publish
- ✅ keeps the CLI enrich hint for ordinary folders without TraceLens blocks

### TraceLensPanel

#### TraceLensPanel

- ✅ renders ranked offenders and filters to hotspots
- ✅ shows workspace complexity summary for the loaded estate
- ✅ scopes workspace complexity metrics to the entity scope
- ✅ shows guidance when no blueprints are in scope
- ✅ filters the ranking list from the page search
- ✅ opens refactor plan slide-over when an offender row is clicked
- ✅ filters offenders by entity scope in the URL path
- ✅ changes entity scope from the picker
- ✅ opens refactor plan from entity deep link
- ✅ opens source dialog from deep link with source=1
- ✅ shows chaos risk context when a ChaosLens simulation is active
- ✅ shows estate recommendations when the recommendations tab is selected
- ✅ does not tell a browser-scan workspace that the tab cannot do git
- ✅ auto-defaults to Containers when only container diagrams are loaded and shows Simulate only there
- ✅ filters by Bus factor and Coupled pills and shows Hidden badge without duplicate owner cards in slide-over
- ✅ paginates offender rows at 50 per page and loads more on click

### TraceLensScopePicker

#### TraceLensScopePicker

- ✅ shows all entities by default and opens searchable menu
- ✅ selects an entity scope and can clear it

### TraceLensSidePanel

#### TraceLensSidePanelContent

- ✅ renders worst offenders CTA and canvas lens controls
- ✅ shows empty selection hint when no node is selected
- ✅ does not claim git metrics exist for a browser lite scan
- ✅ navigates to full trace lens mode from worst offenders CTA
- ✅ keeps TraceLens on a selected leaf that has no git metrics
- ✅ shows readonly git forensics when the selected node is enriched
- ✅ shows coupling lens hint for a selected node with on-canvas peers

### traceLensUrl

#### traceLensUrl

- ✅ builds workspace lens URLs
- ✅ parses workspace lens URLs
- ✅ detects workspace TraceLens routes

### treeSitterHighlight

#### treeSitterHighlight

- ✅ maps tree-sitter capture names via theme config
- ✅ prefers shorter highlight spans when ranges overlap
- ✅ compresses painted classes into render spans

### uiState

#### uiState Actions & State Management

- ✅ should initialize with correct default UI state
- ✅ should set isDiffOpen value via setIsDiffOpen action
- ✅ should toggle showTests property via toggleShowTests action
- ✅ should toggle upstream and downstream external visibility
- ✅ promotes dependency focus to include externals when callers are turned on
- ✅ demotes focus-externals when both callers and targets are turned off
- ✅ keeps the dependency toggle when a node is selected or cleared
- ✅ should toggle dependency focus via toggleShowSelectedDependenciesOnly
- ✅ should set dependency view mode via setDependencyViewMode and sync external toggles
- ✅ should toggle showCoupling property via toggleShowCoupling action
- ✅ should toggle showHotspotHeatmap via toggleShowHotspotHeatmap action
- ✅ should toggle liteCanvas via toggleLiteCanvas action
- ✅ should manage leftCollapsed and rightCollapsed panel states
- ✅ should set showDesignSystem value via setShowDesignSystem action
- ✅ should automatically expand right panel when a node is selected on desktop
- ✅ should keep right panel collapsed when a node is selected on mobile
- ✅ should expand right panel on mobile when expandPanel is requested
- ✅ should initialize focusedCyclePath to null and set it via setFocusedCyclePath
- ✅ opens child level externals modal without leaving the diagram

### UpdateBanner

#### UpdateBanner

- ✅ is hidden when no update is pending
- ✅ asks the registered service worker to check for updates on mount
- ✅ shows refresh prompt when the service worker reports an update
- ✅ dismisses the banner when Later is clicked
- ✅ drops a stale service worker when Refresh is only from a remote build mismatch
- ✅ shows Refreshing and ignores a second click while the reload is in progress
- ✅ hard-reloads even when the waiting worker never takes control
- ✅ drops the cache-bust query after load so the next deploy can wait for Refresh
- ✅ does not navigate when the controlling worker changes, so Refresh cannot reload in a loop
- ✅ navigates the app with location.replace so a query-only reload cannot reuse the shell

### updateCheck

#### startPeriodicUpdateChecks

- ✅ runs a check immediately when the tab is visible
- ✅ does not check immediately when the tab is hidden
- ✅ re-checks on the interval while the tab stays visible
- ✅ skips interval ticks while the tab is hidden
- ✅ checks again when the tab becomes visible
- ✅ does not check when visibility fires while still hidden
- ✅ stops interval and visibility checks after unsubscribe

### useActiveDiagramEntity

#### useActiveDiagramEntity

- ✅ derives parent entityRef from the active diagram without loading the parent system

### useBlankCanvasUnloadGuard

#### useBlankCanvasUnloadGuard

- ✅ prevents unload when the blank canvas has nodes and no folder is open
- ✅ does not prevent unload on a truly empty canvas

### useBundledWorkspaceBootstrap

#### useBundledWorkspaceBootstrap

- ✅ opens the startup chooser on bare /workspace instead of auto-loading demo
- ✅ opens the startup chooser on /workspace/ trailing slash without looping
- ✅ auto-opens sandbox for deep-linked /workspace/<entityRef>
- ✅ does not reopen the chooser when a workspace is already open
- ✅ opens startup chooser instead of sandbox when refreshing a folder workspace URL
- ✅ does not auto-open sandbox for /workspace/empty-workspace
- ✅ restores the blank canvas for /workspace/super-amazing instead of opening Samples
- ✅ restores the blank canvas for /workspace/super-amazing/software-system-1204 instead of opening Samples
- ✅ restores the blank canvas for /workspace/empty-workspace/software-system-1204 instead of opening Samples
- ✅ still opens Samples for a nested catalog deep link outside the blank session
- ✅ does not restore an empty-workspace draft when a collab room is present
- ✅ does not auto-open sandbox when a collab room is in the query
- ✅ does not open the startup chooser when a collab room is on bare /workspace
- ✅ does not open the startup chooser or demo when new=1 is in the query

### useCanvasLoadLayout

#### useCanvasLoadLayout

- ✅ lays out an unpositioned diagram on load and fits the whole graph
- ✅ fits a diagram that already has positions when the file loads
- ✅ re-runs the dagre layout on every load when saved positions are stacked
- ✅ fits every node after layout while a file focus is still pending

### useChaosSpecDialog

#### useChaosSpecDialog

- ✅ previews a valid ChaosSpec and applies it on load
- ✅ generates export YAML from the active scenario

### useCollabDiskAutosave

#### useCollabDiskAutosave

- ✅ quietly commits pending folder changes after the debounce while a room is active
- ✅ does not auto-save when not in a live room
- ✅ does not auto-save sample workspaces
- ✅ reschedules when a quiet save fails and pending changes remain
- ✅ marks isCurrent false after Keep disk clears pending changes

### useCollabRoomSync

#### useCollabRoomSync

- ✅ does not join a room when there is no share link
- ✅ does not join an invalid room param
- ✅ waits for a display name before joining a share link
- ✅ joins after a display name is provided
- ✅ sends a guest secret when joining a protected room
- ✅ joins a named session from the URL on a blank canvas
- ✅ keeps joining while the room stays in the query
- ✅ leaves the room when the room query is removed
- ✅ strips the room from the URL when a guest cancels join and does not call leaveCollabRoom twice

### useCollabShareSession

#### useCollabShareSession

- ✅ opens the share dialog

### useFeatureFlag

#### useFeatureFlag

- ✅ re-renders when the flag is toggled in this tab

### useImportMermaidDialog

#### useImportMermaidDialog

- ✅ applies ELK layout after a successful Mermaid import

### useKeyboardNavigation

#### useKeyboardNavigation Hook

- ✅ should call onSearchOpen when ⌘K is pressed (not typing)
- ✅ should call onSearchOpen when Ctrl+K is pressed (not typing)
- ✅ should call onSearchOpen when / is pressed (not typing)
- ✅ should call onZoomOut when Escape is pressed (not typing)
- ✅ should call onZoomOut when Backspace is pressed (not typing)
- ✅ should not call onZoomOut when typing in INPUT
- ✅ should not call onZoomOut when the callback is omitted
- ✅ should not trigger shortcuts when typing in INPUT
- ✅ should not trigger shortcuts when typing in TEXTAREA
- ✅ should not trigger shortcuts when typing in contenteditable element
- ✅ should call onUndo when ⌘Z or Ctrl+Z is pressed (not typing)
- ✅ should call onRedo when ⌘Shift+Z, Ctrl+Shift+Z, ⌘Y or Ctrl+Y is pressed (not typing)
- ✅ should call onShortcutsOpen when ? is pressed (not typing)
- ✅ should cleanup event listener on unmount

### useModalBackNavigation

#### useModalBackNavigation

- ✅ registers while open and invokes onClose on popstate without leaving the route

### useModalFocusTrap

#### useModalFocusTrap

- ✅ names the surface, wraps Tab, and leaves on Escape
- ✅ leaves Escape and Tab to an open dialog above a side panel
- ✅ still leaves a side panel on Escape when the other dialog is closed

### useNavigation

#### useNavigation

- ✅ closes open modals when navigating with goTo or goToEntity
- ✅ back() closes the topmost modal before diagram or history back

### useSourceCodeDialog

#### useSourceCodeDialog

- ✅ loads source content when the dialog opens
- ✅ does not update state after unmount while a source fetch is in flight

### useSpotlightEdge

#### useSpotlightEdge

- ✅ frames the source and target nodes when the selected edge is present
- ✅ cancels pending retry timers when unmounted

### useSpotlightNode

#### useSpotlightNode

- ✅ frames every node once the focused node is on the diagram
- ✅ clears a focus request when the node is not on the graph
- ✅ stops spotlight retries when the canvas unmounts

### useTraceLensUrlSync

#### useTraceLensUrlSync

- ✅ opens a refactor plan only when ?plan= is present
- ✅ keeps the refactor plan closed after the user dismisses a ?plan= deep link

### useUrlSync

#### useUrlSync

- ✅ does not update the URL when the user selects a node on the canvas
- ✅ selects a node when the URL names a node on the loaded diagram
- ✅ loads the owning diagram when the URL names a node on another file
- ✅ selects the context diagram when the URL names a context but the canvas shows a child estate

### useWorkspaceLensSync

#### useWorkspaceLensSync

- ✅ enables ChaosLens and applies faults from the URL
- ✅ does not treat resilience=1 as ChaosLens
- ✅ writes ChaosLens query params when resilience mode is enabled
- ✅ keeps faults when the user adds one before the URL has caught up
- ✅ opens ChaosSpec picker from browse=chaosspecs and keeps it in the URL
- ✅ writes browse=chaosspecs when the ChaosSpec picker opens

### vite.config.pwa

#### PWA Workbox navigation fallback (Cloudflare Pages)

- ✅ falls back to / so Workbox never fetches /index.html (Pages pretty-URLs 308 that path)
- ✅ does not precache *.html — Pages pretty-URLs 308 those paths and fail Firefox install
- ✅ does not precache *.wasm — Workbox install exceeds Firefox cache quota
- ✅ rewrites any remaining precache HTML to pretty URLs so install does not cache a 308
- ✅ does not glob wasm — Firefox install waits on ~14MB of tree-sitter/chaoslens binaries

### wasmClient

#### wasmClient

- ✅ removes failed script tag on error and resets wasmReady so a retry can succeed
- ✅ removes timed-out script tag and resets wasmReady

### websocketCollabTransport

#### collab websocket frames

- ✅ round-trips a sync frame
- ✅ round-trips an update frame from ArrayBuffer

#### createWebsocketCollabTransport reconnect

- ✅ opens a new socket after close and re-sends sync plus awareness on reopen
- ✅ forwards local doc updates on the reconnected socket
- ✅ does not reconnect after dispose
- ✅ reconnects immediately on an online signal after a dead socket
- ✅ applies remote updates after reconnect using a stable origin
- ✅ does not sync the diagram or reconnect after a denied secret
- ✅ halts reconnect when need-secret is received
- ✅ halts reconnect when unclaimed is received
- ✅ ignores malformed awareness and Yjs update frames without throwing

### WorkspaceDisplayControls

#### WorkspaceDisplayControls

- ✅ exposes workspace-wide display toggles including selected-deps focus
- ✅ marks the summary when counts are scoped to the selected node
- ✅ keeps caller and target toggles enabled when dependency focus is active
- ✅ locks caller and target toggles on at C4 context level

### WorkspaceEntryPanel

#### WorkspaceEntryPanel

- ✅ renders the sample strip above Investigate / Collaborate / Ideate as a horizontal row
- ✅ hides Collaborate when no share handlers are provided
- ✅ shows a collapsed CLI panel that expands on toggle
- ✅ offers ZIP upload for lite scan when folder picker is missing
- ✅ keeps folder pick as the default and ZIP as a fallback when the picker exists
- ✅ recovers with a dismissible error when ZIP pick is cancelled or the archive is invalid
- ✅ keeps a single share handler as a full-width option
- ✅ invokes the matching handler for each choice
- ✅ shows loading feedback and disables actions while sandbox opens
- ✅ shows live scan progress and keeps cancel reachable while other actions are disabled
- ✅ shows that an in-tab CLI session is experimental, sandboxed, and may be slow when it starts
- ✅ keeps lite scan and CLI install after an in-tab CLI failure is dismissed
- ✅ stops the in-tab CLI session from the notice
- ✅ gives every chooser control an accessible name

### workspaceOpenSession

#### workspaceOpenSession

- ✅ invalidates older open generations
- ✅ blocks demo bootstrap after a folder is preferred
- ✅ allows demo bootstrap again after clearing a failed folder preference
- ✅ claims demo bootstrap only once until released

### WorkspacePage

#### WorkspacePage Component

- ✅ should render Explorer, Canvas and PropertyPanel
- ✅ should support expanding and collapsing left and right side panels
- ✅ should synchronize workspace system selection from URL params
- ✅ does not reopen the startup chooser when navigating within the workspace
- ✅ shows the startup chooser on bare workspace with no loaded systems
- ✅ opens the create blank workspace dialog when navigating to /workspace?new=1

### WorkspacePage.resilience

#### WorkspacePage resilience mode

- ✅ shows resilience controls in the property panel when mode is enabled
- ✅ runs simulation against the active diagram and shows SLA telemetry

### workspacePanelLayout

#### workspacePanelLayout

- ✅ assigns traceLens to the left slot by default
- ✅ lists mutually exclusive left-slot panels
- ✅ resolves active panel within a slot

### WorkspacePanelRail

#### WorkspacePanelRail

- ✅ uses a panel icon when collapsed and no visible Props label
- ✅ uses a collapse chevron when the panel is open

### WorkspaceStatusBadges

#### WorkspaceStatusBadges

- ✅ displays the C4 level badge
- ✅ displays a lite-scan badge when the workspace came from a browser scan
- ✅ displays valid status badge when validation is successful
- ✅ does not open the validation dialog from the valid status chip
- ✅ displays cycle warning validation status badge when cycle is present and opens modal on click
- ✅ displays schema version warning badge when loaded version mismatches app expectation

### workspaceSurfacePolicy

#### workspaceSurfacePolicy

- ✅ resolves the workspace host from the extension preview flag
- ✅ enables full editing, collaboration, ChaosLens, and header in the web app
- ✅ keeps the extension map editable and hides the read-only banner
- ✅ shows Schema authoring in the extension with the properties panel and keeps ChaosLens hidden

### WorkspaceToolbar

#### WorkspaceToolbar

- ✅ keeps TraceLens off the extension toolbar

### writeWorkspaceYamlFiles

#### downloadScanYamlFileName

- ✅ flattens nested blueprint paths for a download filename

#### writeWorkspaceYamlFiles

- ✅ writes every YAML file through the workspace port
- ✅ stops and reports the first path that the port cannot write

### yamlFileNameFromDiagramName

#### yamlFileNameFromDiagramName

- ✅ turns a display name into a yaml filename
- ✅ falls back when the name is empty

### yjsCollabSessionAdapter

#### createYjsCollabSession

- ✅ does not let a Loading boot placeholder poison an empty room before the host seeds
- ✅ recovers when the room only has a Loading placeholder and the host has real nodes
- ✅ hydrates a late joiner from the seeded room
- ✅ pushes a local node add to the other session
- ✅ broadcasts named cursors and connected count to the other session
- ✅ does not seed the diagram when the Worker never admits the socket
- ✅ broadcasts a node comment to the other session without changing the schema
- ✅ does not rematerialize the schema when only a comment changes
- ✅ clears an open comment for peers after resolve or delete
- ✅ seeds sidecar comments into the room without overwriting an existing id
- ✅ lets the same author resolve a comment after the Yjs client id changes
- ✅ publishes the stable author key on local presence
- ✅ does not join without a display name
- ✅ keeps a folder share in one room and scopes edits to the open diagram
- ✅ keeps comments on the diagram that owns them when the room switches files
- ✅ does not seed a comment the room has already deleted
- ✅ drops a nested comment when an older client deletes the flat row
- ✅ shows a nested-only comment to a client that still reads the flat map
- ✅ ignores stale join completion after overlapping join or leave
- ✅ destroys awareness instance on leave
- ✅ initializes lastByPath from lastLocal when transitioning to workspaceMode

### yjsCollabSessionHelpers

#### documentIsEmpty

- ✅ treats the boot Loading placeholder as empty even when meta.name is set
- ✅ treats a named blank diagram as non-empty so intentional empty shares stay seedable
- ✅ treats a true empty document as empty
- ✅ treats diagrams with nodes as non-empty

#### schemaIsSeedable

- ✅ refuses to seed the boot Loading placeholder into a room
- ✅ allows seeding a named blank or a diagram with nodes

#### waitForCollabAdmission

- ✅ resolves early when a remote update arrives before the sync timeout
- ✅ falls back to the sync timeout when no remote update arrives

### yjsCommentProjection

#### yjs comment projection

- ✅ copies a nested-only row onto the flat root older clients parse
- ✅ reads a flat comment row from an already-open room
- ✅ mirrors a nested comment onto the flat root older clients still parse
- ✅ keeps an unscoped flat comment visible beside a newer per-diagram thread
- ✅ follows an older client resolve and delete of the flat row
- ✅ removes the flat row when this client resolves or deletes

### yjsSchemaProjection

#### yjsSchemaProjection

- ✅ round-trips a schema through a Y.Doc
- ✅ merges concurrent node adds from two peers
- ✅ merges concurrent field edits on the same node without splitting position

### zipSourceWalker

#### pickZipArchive

- ✅ reports cancelled when the file chooser is dismissed

#### walkZipArchive

- ✅ collects the same sources, manifests and ignore rules as a folder scan
- ✅ strips a single shared archive root before applying caps
- ✅ prefers src/ over peripheral scripts when the source cap is hit
- ✅ stops and marks truncated once the cumulative byte budget is exhausted
- ✅ drops path-traversal entries instead of escaping the scan root
- ✅ rejects a file that is not a valid ZIP
- ✅ rejects an archive that exceeds the compressed size cap
- ✅ aborts when the scan signal is cancelled

## CLI

### architectureRun

#### executeArchitectureRun

- ✅ passes AbortSignal into forensics, preserves CancellationError, and always disposes scanCache

#### resolveArchitectureState

- ✅ defaults the scan output directory to .archlens/blueprints

### catalogArgv

#### parse catalog commands

- ✅ defaults compose key prefix from estate id and skips validation
- ✅ defaults publish-fragment path to .archlens/blueprints
- ✅ parses publish-fragment required flags
- ✅ defaults prune retention policy and key prefix
- ✅ routes catalog actions through parseArchlensCommand
- ✅ rejects missing required flags

### cliBanner

#### cliBanner

- ✅ renders banner without throwing
- ✅ formats success and spinner copy

### cliCancellation

#### createCliCancellation

- ✅ aborts the signal when SIGINT is received
- ✅ aborts the signal when SIGTERM is received

### cliHelp

#### cliHelp

- ✅ detects help flags
- ✅ resolves help topics
- ✅ knows valid subcommands
- ✅ suggests close subcommand names
- ✅ prints overview help without throwing
- ✅ exits on unknown subcommand

### collectFileMetrics

#### collectFileMetrics helpers

- ✅ normalizes paths for map keys

### composeCatalog

#### Feature: catalog compose with CAS on latest

- ✅ composes staged fragments and CAS-updates latest
- ✅ skips upload when latest already points at the composed revision
- ✅ retries transient storage errors then succeeds
- ✅ exposes capped exponential CAS backoff
- ✅ applies accepted suggestion overlays during compose
- ✅ retries when latest CAS fails then succeeds
- ✅ reloads fragments after a CAS conflict so a newer fragment is included

#### Feature: catalog publish-fragment

- ✅ stages a local tree as a fragment

### consoleLogger

#### ConsoleLogger

- ✅ should log info messages with correct icon styles
- ✅ should log warnings
- ✅ should log errors with stack trace or error details

### enrichRun

#### executeEnrichRun

- ✅ enriches .archlens/blueprints when the output directory is omitted

#### executeForensicsEnrichRun

- ✅ reads .archlens/blueprints when the output directory is omitted

### flagCatalog

#### CLI flag catalog

- ✅ accepts every flag printed in overview and scan help
- ✅ prints every architecture parse flag in overview or scan help
- ✅ reports an unknown flag on stderr

### formatArchitectureHealth

#### formatArchitectureHealthResult

- ✅ formats actionable findings in text mode
- ✅ includes regression deltas in json mode

### formatBlueprintOutput

#### formatBlueprintTreeDiff

- ✅ renders added nodes in text mode
- ✅ renders PR-ready markdown with TraceLens risk table

#### formatValidationResult

- ✅ renders json output
- ✅ renders human text for success

### formatEstateResilienceResult

#### formatEstateResilienceResult

- ✅ serializes JSON as a versioned AdviceLens artifact with plain heat maps
- ✅ serializes YAML as a versioned AdviceLens artifact
- ✅ keeps a human-readable text summary

### gitignoreFilter

#### gitignoreFilter

- ✅ honours gitignore patterns instead of hardcoded folder names
- ✅ loads .gitignore from a project directory

### gitLogHistory

#### GitLogHistoryAdapter

- ✅ passes AbortSignal to execFileFn and preserves CancellationError identity
- ✅ converts AbortError from execFileFn into CancellationError instead of wrapping in Error

#### parseGitLogOutput

- ✅ parses null-separated commit records with paths
- ✅ parses numstat lines with path list

#### relativizeCommitPaths

- ✅ maps git-root paths onto a nested scan root

### gitProvenance

#### collectGitProvenance

- ✅ collects remote, branch, commit and scanRoot offset
- ✅ returns undefined when not inside a git repository
- ✅ omits remoteUrl when origin is not configured

### includeGlobPattern

#### parseIncludeGlobPattern

- ✅ extracts brace-group extensions without a quantified `{...}` regex
- ✅ extracts a single trailing extension
- ✅ defaults when the pattern has no extension group
- ✅ does not hang on brace-like prefixes without a closing `}`

### interactiveGitChoice

#### applyInteractiveGitChoice

- ✅ disables git forensics when user selects none
- ✅ keeps forensics enrich when user selects full
- ✅ does not override an explicit CLI --git plan when choice is skipped
- ✅ accepts InteractiveGitChoice mode union

#### shouldPromptForGit

- ✅ prompts in interactive mode when git was not decided via flags
- ✅ does not prompt when headless
- ✅ does not prompt when --git already set
- ✅ does not prompt when --no-git already set

### interactiveMainMenu

#### interactiveMainMenu

- ✅ lists scan plus catalog actions
- ✅ shows the menu only for bare interactive runs
- ✅ defaults an empty interactive publish path to .archlens/blueprints
- ✅ defaults an empty interactive fragment path to .archlens/blueprints
- ✅ builds publish and fragment plans with dry-run defaults
- ✅ builds compose and overlay plans

### loadAnalysisConfig

#### loadAnalysisConfig

- ✅ returns defaults when no config file exists
- ✅ loads blueprint.config.json ignore and rollupModules
- ✅ loads blueprint.config.yml
- ✅ merges CLI ignore overrides onto file config

### nodeFileSystem

#### NodeFileSystemAdapter

- ✅ should verify file exists, write to files and delete files
- ✅ should create directories and handle package.json name reading
- ✅ should support path and directory lookups

### parseArchlensArgv

#### parseArchlensArgv (git options)

- ✅ defaults to architecture with git forensics enabled
- ✅ disables git forensics with --no-git
- ✅ keeps git forensics enabled with --git
- ✅ treats --git-only as headless architecture plus forensics enrich
- ✅ parses --git-since
- ✅ parses --max-coupling-commit-files
- ✅ keeps architecture interactive when only --git is set
- ✅ forces interactive mode when ARCHLENS_INTERACTIVE=1
- ✅ exposes architecture flag overrides and keeps git on by default

#### parseArchlensArgv plan shape

- ✅ returns a typed plan object
- ✅ enables publish-after-scan with --publish
- ✅ forwards --skip-validation to publish-after-scan
- ✅ opts into a publish validation gate with --validate
- ✅ forwards --key-prefix and --workspace-name to publish-after-scan
- ✅ parses --system-name for multi-repo products
- ✅ strips update subcommand before parsing analysis flags
- ✅ treats scan subcommand as headless with config defaults
- ✅ treats --scan flag as headless
- ✅ keeps scan headless even when ARCHLENS_INTERACTIVE=1
- ✅ treats enrich subcommand as externals-only pass
- ✅ enables git forensics refresh with enrich --git
- ✅ treats --enrich-only flag like enrich subcommand
- ✅ parses --fail-on-cycles on architecture scan

#### parseArchlensArgv update flags

- ✅ detects update subcommand and skip flag helpers

#### parseResilienceArgv

- ✅ parses resilience defaults and flags

### publishCatalog

#### Feature: Publish blueprint catalog from CI

- ✅ skips publish when blueprint validation fails
- ✅ publishes parseable files when --skip-validation is set
- ✅ returns a dry-run plan without touching object storage
- ✅ uploads through the storage port when dry-run is disabled
- ✅ reports when object storage is not configured

### publishRemoteCatalog

#### Feature: Resolve publish storage adapter

- ✅ returns null when only a read-only HTTP catalog is configured
- ✅ applies CLI bucket overrides on top of environment config

### remoteCatalogRevision

#### computeRemoteCatalogRevisionId

- ✅ is stable for the same content regardless of input order
- ✅ changes when file content changes
- ✅ returns a 16-character hex prefix

### resilienceRun

#### resolveAdviceLensArtifactFormat

- ✅ uses explicit --format for structured artifacts
- ✅ defaults text+output to JSON for CI, unless the path is .yaml

### resolveLocalSchemaUrl

#### resolveLocalSchemaUrl

- ✅ resolves a path-relative schema from this repo blueprints tree

### selfUpdate

#### releaseAssets

- ✅ maps darwin arm64 to macOS asset
- ✅ maps win32 x64 to windows zip

#### selfUpdate helpers

- ✅ resolves install dir from exec path
- ✅ adds --no-update-check and strips update subcommand
- ✅ matches runtime and language tree-sitter WASM filenames
- ✅ fails closed when checksums.txt fails to fetch or omits the asset
- ✅ strips leading * from sha256sum filenames and normalizes uppercase hex digests
- ✅ hardens quoteCmdArg and validateRelaunchArgs against cmd.exe metacharacters

### semver

#### semver

- ✅ parses v-prefixed tags
- ✅ compares patch versions
- ✅ detects newer versions

### settleCliRun

#### settleCliRun

- ✅ records a failing CLI run on the process exit code

### sourceFileLister

#### SourceFileListerAdapter

- ✅ lists multi-language source files from the configured glob

### sourceFileWalk

#### listFilesForGlob

- ✅ returns repo-relative paths for matching extensions
- ✅ honours shouldSkip callback

#### parseForensicsGlobPattern

- ✅ parses brace expansion into extensions
- ✅ falls back to common extensions when pattern has no brace block
- ✅ parses brace options in linear time even when the pattern never closes

### sourcePathFilter

#### sourcePathFilter

- ✅ skips structural noise paths by default
- ✅ applies extra config ignore globs
- ✅ honours include allow-lists when provided
- ✅ still honours .gitignore via the composite filter

### startupUpdate

#### maybePromptAndSelfUpdate

- ✅ skips check in headless mode
- ✅ prompts and updates when user accepts
- ✅ does not update when user declines

#### runUpdateCommand

- ✅ exits when not a compiled release
- ✅ reports up to date when no newer release
- ✅ runs self-update when a newer release exists

### treeSitterComplexity

#### TreeSitterComplexityAdapter

- ✅ computes cyclomatic complexity for TypeScript and Python
- ✅ skips missing files and logs a warning
- ✅ deletes the parser in finally even when aborted mid-analysis

### treeSitterForensics

#### collectFunctionComplexitySlices

- ✅ splits TypeScript methods into per-function AST slices
- ✅ splits Rust functions into per-function AST slices

#### extractRelativeImportsFromTree

- ✅ collects relative TypeScript import specifiers
- ✅ collects relative Python import_from specifiers
- ✅ collects relative Rust mod items and self/super use declarations

#### TreeSitterScanCache

- ✅ stores and retrieves parsed trees by normalized path

### treeSitterLoader

#### TreeSitterWasmLoader

- ✅ resets initPromise when Parser.init rejects so subsequent calls can retry

### treeSitterParser

#### TreeSitterParserAdapter

- ✅ should parse imports, instantiations and calls from TypeScript files
- ✅ should parse imports, instantiations and calls from Python files
- ✅ should parse imports, instantiations and calls from C# files
- ✅ should parse imports, package and calls from Java files
- ✅ should parse Kotlin files with the kotlin grammar, not Java node types
- ✅ should parse imports, package clause and calls from Go files
- ✅ records C# object creation and base types, not parameter or field type annotations

### treeSitterWasmPaths

#### treeSitterWasmPaths

- ✅ resolves c_sharp WASM from the installed tree-sitter-wasms package
- ✅ includes the compiled binary directory in search paths
- ✅ deduplicates search dirs
- ✅ returns null when no WASM exists for the language
- ✅ resolves runtime tree-sitter.wasm from the web-tree-sitter package

### tsMorphParser

#### TsMorphParserAdapter

- ✅ should parse imports, instantiations and calls from TypeScript files
- ✅ should identify test files correctly
- ✅ should include files under test directories and mark them as tests
- ✅ should parse export-from re-exports on barrel files
- ✅ records TypeScript interface declarations on declaredInterfaces
- ✅ records ts-morph class implements type names as simple base types

### updateCheck

#### checkForUpdate

- ✅ returns null when already on latest
- ✅ returns availability when newer release exists

#### resolveLatestTag

- ✅ uses cache when fresh
- ✅ refreshes stale cache

#### shouldCheckForUpdates

- ✅ checks only interactive release binaries
- ✅ skips dev builds and update subcommand

### validateDiffArgv

#### parseArchlensCommand

- ✅ routes validate and diff subcommands
- ✅ routes publish subcommand

#### parseDiffArgv

- ✅ defaults baseline and current to .archlens/blueprints when omitted
- ✅ accepts positional baseline and current paths
- ✅ accepts flag overrides
- ✅ parses markdown format flags

#### parsePublishArgv

- ✅ defaults to .archlens/blueprints with dry run enabled and validation skipped
- ✅ accepts workspace name and disables dry run
- ✅ keeps --skip-validation as an explicit allow even with --validate
- ✅ opts into a hard validation gate with --validate

#### parseValidateArgv

- ✅ defaults to .archlens/blueprints with health-only mode
- ✅ accepts positional path and json format
- ✅ enables contract mode and commit baseline flags
- ✅ defaults bare --since-commit to HEAD~1

### version

#### version

- ✅ returns embedded build version
- ✅ detects --version and -V

#### version (dev build)

- ✅ treats dev as non-release

### watchAndRerun

#### resolveWatchOptions

- ✅ reads output dir and debounce from plan
- ✅ defaults the watch output directory to .archlens/blueprints

#### watchAndRerun

- ✅ runs once then reruns on watcher events with frozen state
- ✅ passes output dir into watch ignore patterns via frozen state
- ✅ awaits aborted in-flight executeRun before starting the next run and removes SIGINT listener on stop
- ✅ serializes rerun queuing when two debounced triggers wait on the same in-flight run

### watchMode

#### buildWatchIgnorePatterns

- ✅ ignores blueprint output directory relative to scan root
- ✅ ignores absolute output outside scan root

#### createDebouncer

- ✅ coalesces rapid calls

#### parseArchlensArgv watch flags

- ✅ parses --watch and --watch-debounce

## collab

### frames

#### collab websocket frames

- ✅ round-trips a sync frame
- ✅ rejects empty payloads
- ✅ round-trips an update frame
- ✅ round-trips an awareness frame without treating it as durable state

### handleRoomControl

#### handleRoomControl

- ✅ admits after a host claim and refuses a later guest without the secret
- ✅ broadcasts ended when the host revokes the room

### health

#### collab health

- ✅ only matches GET /health
- ✅ returns ok and the deployed sha without caching
- ✅ uses local when the deploy sha is missing

### index

#### CollabRoom

- ✅ chunks Y.Doc updates exceeding 128 KiB across multiple KV keys and reloads cleanly
- ✅ ignores malformed binary Yjs update frames without crashing the room
- ✅ purges stored ydoc chunks when the host ends the room
- ✅ closes the socket after repeated failed secret attempts
- ✅ serializes concurrent loadDoc calls so only one Y.Doc is constructed
- ✅ chunks storage.put batches to <= 128 keys when persisting large docs
- ✅ continues broadcasting when a peer socket throws on send
- ✅ returns 400 for malformed percent-encoded room paths
- ✅ does not mutate in-memory doc or broadcast when persist fails
- ✅ swallows ws.send errors on control replies and snapshots
- ✅ skips rewriting policy or syncing alarm when control actions are rejected
- ✅ serializes persist and purgeDocStorage per room

### roomControl

#### roomControl

- ✅ parses a claim from the room creator
- ✅ preserves non-finite expiresAtMs so applyClaim rejects invalid-expiry
- ✅ rejects malformed control text

### roomPolicy

#### roomPolicy

- ✅ rejects a secret shorter than the minimum
- ✅ lets the first host claim an open room
- ✅ keeps the diagram off until a guest presents the matching secret
- ✅ does not store the plaintext secret
- ✅ lets the host rejoin with the host token and end the room
- ✅ expires a room so new joins fail and current guests must be told
- ✅ does not let a second host steal an already claimed room
- ✅ treats an unclaimed room as not joinable by a guest
- ✅ rejects past or invalid expiresAtMs values in applyClaim

### roomRoute

#### resolveCollabRoomPath

- ✅ returns not-found outside /room/:id
- ✅ rejects short or illegal room ids
- ✅ accepts uuid-shaped room ids

## Core

### adviceLensArtifact

#### evaluateAdviceLensGate

- ✅ passes when worst SLA meets the threshold
- ✅ fails when worst SLA is below the threshold
- ✅ fails on recommendations only when fail-on-recommendations is set

#### serializeEstateResilienceReport

- ✅ emits a versioned AdviceLens artifact with JSON-safe heat maps
- ✅ buildAdviceLensArtifact accepts recommendation-only UI exports
- ✅ formats the artifact as YAML for studio / human-readable export

### advicelensStressFixtures

#### advicelens-stress fixtures

- ✅ loads every scenario YAML from samples/advicelens-stress/
- ✅ composite-risk emits both chaos and tracelens recommendations with forensics
- ✅ knowledge-silo scenario includes refactor-oriented forensics without requiring chaos
- ✅ component drill-down carries code-level hotspot forensics

### architectureHealth

#### assessArchitectureHealth

- ✅ reports actionable direct-call cycles and ignores wiring-only broken refs
- ✅ does not fail health for cycles that only close via external proxies
- ✅ treats inter-container mutual edges as informational
- ✅ reports hotspot and knowledge-silo findings with remediation
- ✅ reports heating when short-window churn accelerates
- ✅ is healthy when there are no actionable cycles or forensics concerns

#### compareArchitectureHealth

- ✅ detects deterioration when new actionable cycles and hotspots appear
- ✅ does not treat new informational cycles as deterioration
- ✅ is not deteriorated when debt is unchanged or improved

### architectureRecommendations

#### buildArchitectureRecommendations

- ✅ detects dependency cycles without requiring forensics
- ✅ flags god hubs with high fan-in and fan-out, and volatile foundations with high churn
- ✅ flags untested high-complexity hotspots only when test nodes exist in the diagram

### archlensHome

#### ArchLens home

- ✅ defaults BlueprintSpec YAML to .archlens/blueprints
- ✅ accepts the nested default blueprints folder
- ✅ falls back to the default when the folder escapes with ..
- ✅ falls back to the default when the folder is absolute
- ✅ treats a file as inside the configured nested blueprints directory

### blastRadius

#### computeBlastRadius

- ✅ marks the faulted node at full severity and propagates upstream to callers
- ✅ decays heat with distance from the fault origin
- ✅ stops upstream propagation when a circuit breaker is enabled on an intermediate node
- ✅ reduces propagated severity when local cache is enabled on a caller
- ✅ returns empty impact when the faulted node is unknown

### buildRecommendations

#### buildRecommendations

- ✅ merges resilience and composite-risk recommendations for a simulated diagram
- ✅ rolls composite-risk recommendations up to the container for code-level nodes
- ✅ includes refactor boundary recommendations when provided

#### buildResilienceRecommendations

- ✅ emits caller-targeted circuit-breaker recommendations for structural SPOFs
- ✅ skips circuit-breaker recommendations on component-level diagrams
- ✅ skips circuit-breaker recommendations for in-process structural container/module targets
- ✅ caps timeout/fallback recommendation actions and skips nodes without outbound network dependencies

### buildWorkspaceCatalogFromYaml

#### buildWorkspaceCatalogFromYamlFiles

- ✅ parses YAML, resolves refs and emits navigation catalog entries
- ✅ reports skipped invalid files via onInvalid
- ✅ throws when no valid schemas remain

#### parseWorkspaceCatalogJson

- ✅ accepts a valid catalog payload
- ✅ rejects empty or malformed payloads

### catalogPrune

#### Feature: catalog prune planning

- ✅ groups snapshot and fragment keys and leaves latest/overlays alone
- ✅ always keeps the latest revision even when older than the day window
- ✅ keeps snapshots that are within the day window even beyond count
- ✅ keeps only the newest N fragment runs per fragmentKey
- ✅ never schedules latest or overlays for deletion

### chaoslensStressFixtures

#### chaoslens-stress external simulation scope

- ✅ loads the external-scope sandbox pair from samples/chaoslens-stress/
- ✅ materializes unresolved dependency endpoints from the workspace
- ✅ materializes workspace auth and propagates blast when faulting the external dependency
- ✅ materializes auth when simulating the API that depends on it
- ✅ expands through the auth proxy into its home diagram and faults session-db

#### chaoslens-stress fixtures

- ✅ loads every scenario YAML from samples/chaoslens-stress/
- ✅ e-commerce dual entry + preset API circ…
- ✅ shared hub fan-out with preset hub safe…
- ✅ safeguards bulkhead contains leaf fault
- ✅ group boundary expansion propagates to …
- ✅ deep chain bulkhead contains leaf fault
- ✅ diamond DAG merges parallel paths
- ✅ multi-domain cross-cutting payment
- ✅ large graph partial blast radius with B…
- ✅ runs all scenarios within the KR3 latency budget

### chaosRiskContext

#### buildChaosRiskContextMap

- ✅ returns empty map when simulation is missing
- ✅ marks high blast nodes as on critical path

### chaosSpecCatalog

#### mergeChaosSpecCatalogEntries

- ✅ dedupes by id with later sources winning

#### resolveChaosSpecCatalogAvailability

- ✅ is available when diagramRef resolves in the workspace catalog
- ✅ is diagram-missing when the target diagram is absent

#### sortChaosSpecCatalogEntries

- ✅ orders by name then id

#### toChaosSpecCatalogEntry

- ✅ maps document metadata and fault count onto a catalog row

### chaosSpecDocument

#### ChaosSpec document

- ✅ publishes JSON Schema with a versioned $id
- ✅ parses the payment-outage example spec
- ✅ maps a document to runtime ChaosSpec and Monte Carlo config
- ✅ runs simulation against the referenced ecommerce blueprint
- ✅ rejects invalid fault types
- ✅ validates diagramRef against the active diagram
- ✅ accepts fault targets on dependency endpoints not yet materialized as nodes
- ✅ round-trips the payment-outage example through serialize
- ✅ builds and serializes a scenario document
- ✅ rejects building a document with no faults

### chaosSpecs

#### chaos-specs fixtures

- ✅ loads every ChaosSpec YAML in chaos-specs/
- ✅ deep-chain-leaf-outage.yaml validates and converts against its target diagram
- ✅ diamond-cache-outage.yaml validates and converts against its target diagram
- ✅ ecommerce-api-latency.yaml validates and converts against its target diagram
- ✅ external-scope-auth-outage.yaml validates and converts against its target diagram
- ✅ golden-journey-payment-gateway-outage.yaml validates and converts against its target diagram
- ✅ group-boundary-db-outage.yaml validates and converts against its target diagram
- ✅ large-graph-orders-outage.yaml validates and converts against its target diagram
- ✅ multi-domain-payment-db-outage.yaml validates and converts against its target diagram
- ✅ payment-outage.yaml validates and converts against its target diagram
- ✅ safeguards-ledger-outage.yaml validates and converts against its target diagram
- ✅ shared-hub-inventory-outage.yaml validates and converts against its target diagram

### childZoom

#### buildChildZoomDiagram

- ✅ builds an empty child diagram whose identity matches the node
- ✅ names the child file from the selected node display name
- ✅ strips characters that are unsafe in a filename
- ✅ keeps a child of a component diagram at component level

### churnAcceleration

#### churnAccelerationRatio

- ✅ compares 30d churn to the long-window monthly average
- ✅ returns null when either window has no churn

#### churnAccelerationTone

- ✅ escalates tone for high acceleration

#### formatChurnAcceleration

- ✅ formats ratios for display

### classifyFile

#### classifyFile

- ✅ classifies hotspot when score meets threshold
- ✅ classifies knowledge silo for complex single-author files
- ✅ classifies knowledge silo when dominant author exceeds threshold
- ✅ does not treat never-touched files as silos
- ✅ can apply both classifications
- ✅ returns empty when neither applies

### collabComments

#### collab comment document

- ✅ lists only open comments for a node after resolve or delete

#### comment sidecar vs BlueprintSpec

- ✅ does not change YAML export when a session sidecar holds comments

#### commentPresence

- ✅ counts open comments on a node and keeps one mark per person
- ✅ assigns each person a stable highlight that differs from another person

#### createNodeComment

- ✅ attaches a text comment and author to a node
- ✅ keeps markup characters as text and rejects a blank body

### collabDocument

#### collabDependencyKey

- ✅ keys a dependency by from, to and type
- ✅ round-trips the dependency key
- ✅ round-trips identifiers containing | and optional descriptions

#### diffCollabDocuments

- ✅ adds and removes nodes relative to the previous local document only
- ✅ deletes only keys that disappeared from the previous local document
- ✅ treats objects with identical keys in different order as unchanged

#### emptyCollabDocument

- ✅ starts on the current schema contract, not legacy semver

#### schemaToCollabDocument / collabDocumentToSchema

- ✅ round-trips SystemSchema including position as one object and source
- ✅ preserves multi-edges with the same (from, to, type) and different descriptions
- ✅ omits undefined optional node fields instead of storing them as keys
- ✅ keeps last-write-wins position as a single {x,y} record, not split axes

### collabWorkspace

#### collab workspace room

- ✅ keeps an edit on diagram A from replacing diagram B
- ✅ gives a one-file joiner that file and does not drop or require siblings
- ✅ stays on the joiner file when the room has never seen it
- ✅ opens the alphabetically first room diagram when the joiner has no local file

### commentSidecar

#### commentSidecarPath

- ✅ replaces .yaml extension
- ✅ replaces .yml extension
- ✅ handles nested paths
- ✅ appends when no known extension

#### mergeCommentDocuments

- ✅ adds incoming comments absent from persisted
- ✅ last-write-wins: incoming wins when createdAtMs is higher
- ✅ keeps persisted when it has a higher createdAtMs
- ✅ incoming wins on tie (resolve/delete propagates)
- ✅ keeps all persisted comments not present in incoming

#### projectRoomComments

- ✅ drops a comment that was in the room and is now missing
- ✅ keeps a sidecar comment that was never in the room
- ✅ removes the last room comment when the live snapshot is empty

#### serializeCommentDocument + parseCommentDocument round-trip

- ✅ round-trips an open comment
- ✅ preserves resolved status for audit
- ✅ omits authorClientId from YAML (session-ephemeral)
- ✅ returns empty document for blank input
- ✅ returns empty document for malformed YAML
- ✅ round-trips multiple comments

### compareBlueprintTrees

#### compareBlueprintTrees

- ✅ reports added and removed files
- ✅ reports unchanged files when schemas match
- ✅ summarizes TraceLens risk for added and modified nodes in a tree diff

### compareByPriority

#### compareByPriorityDesc

- ✅ orders higher priority first without reading copy

### compareSystemSchemas

#### compareSystemSchemas

- ✅ returns empty diff for identical schemas
- ✅ detects added, modified and deleted nodes
- ✅ detects parentEntityRef and resilience changes on nodes

### compositeRisk

#### computeChaosRefactorMultiplier

- ✅ boosts nodes on critical paths with weak safeguards

#### computeCompositeRiskScore

- ✅ multiplies clamped hotspot and blast scores

#### computeEffectiveRefactorScore

- ✅ scales base refactor score by chaos multiplier

### containerDiagramScope

#### containerDiagramScope

- ✅ finds the app container diagram for a nested component diagram
- ✅ collects sibling app containers from parent container dependencies

#### forensics overview externals

- ✅ suggests app-level containers for the forensics component diagram
- ✅ classifies cli as a caller using workspace container dependencies
- ✅ groups overview externals into caller and target bands

### contextDeclaration

#### assembleContextDeclaration

- ✅ builds personas, system anchors and third-party externals with synthesized edges
- ✅ serializes a YAML seed with metadata description
- ✅ derives names from entityRef when omitted
- ✅ hydrates the committed ArchLens blueprints context seed

### contextHydration

#### context ownership helpers

- ✅ treats product personas and third-parties as author-owned
- ✅ classifies systems by contextOwnership, with sparse unmarked as author

#### hydrateContextSchema

- ✅ drops systems that belong to another landscape instead of keeping them as author anchors
- ✅ creates a context with scan systems and a fallback context actor when base is missing
- ✅ sticks a landscape-level author anchor onto the scan system leaf
- ✅ hydrates a sparse system anchor and preserves personas and third-parties
- ✅ prunes in-scope scan-owned orphans but not other repos or author anchors
- ✅ upserts proposed third-parties without removing declared ones
- ✅ drops dangling dependencies when an orphan is pruned
- ✅ does not draw fallback User Uses edges to third-party vendors

### csprojReferences

#### csprojReferences

##### csprojBasename

- ✅ strips directory and extension

##### parseCsprojProjectReferences

- ✅ extracts ProjectReference Include paths
- ✅ ignores PackageReference and other ItemGroup entries
- ✅ returns empty array when no project references exist

##### resolveCsprojReferencePath

- ✅ resolves relative paths from a csproj file location

### cyclomaticComplexity

#### countCyclomaticComplexity

- ✅ counts TypeScript decision points from a representative fixture
- ✅ counts Python control flow and boolean operators
- ✅ counts Java switch labels and ternary expressions
- ✅ counts Go cases and logical operators
- ✅ counts C# conditional expressions and case labels
- ✅ counts Rust control flow, match arms, try expressions, and logical operators
- ✅ returns base complexity for empty walks
- ✅ names the tree-sitter nodes that start a function for each language

### dependencyCycles

#### canonicalCycleKey

- ✅ normalizes rotations of the same cycle

#### collectDependencyCycles

- ✅ marks non-external direct-call cycles as actionable
- ✅ marks cycles through external proxies as informational
- ✅ marks inter-container / read-write-only cycles as informational
- ✅ dedupes the same cycle path across diagrams

#### findSimpleCycles

- ✅ finds a mutual direct-call cycle

### dependencySemantics

#### dependencySemantics

- ✅ maps every DependencyType to semantics
- ✅ identifies publish-subscribe as async-stream
- ✅ treats provisions as non-runtime provisioning (no availability propagation)

### describeChaosRiskContext

#### describeChaosRiskContext

- ✅ summarizes critical-path blast exposure
- ✅ includes SPOF and safeguard gaps

### displayName

#### displayNameFromEntityRef

- ✅ title-cases the entityRef leaf

#### preferDisplayName

- ✅ prefers explicit over derived and keeps the first explicit on conflict
- ✅ honors displayNameSource stamps when a curated name matches the derived form

#### resolveDisplayName

- ✅ keeps explicit names and derives when omitted

### entityRef

#### entityRef Rules

##### buildBreadcrumbSegments

- ✅ builds ancestor and current segments from entityRef prefixes
- ✅ assigns C4 levels from entityRef depth
- ✅ keeps nested component ancestors at component level
- ✅ appends a zoom preview segment when provided

##### deriveSharedContextNamespace

- ✅ returns the sole context entityRef when only one context diagram exists
- ✅ returns undefined when sibling contexts have no shared namespace prefix

##### entityRefParentPrefix

- ✅ returns the parent prefix for nested entityRefs
- ✅ returns the context root for top-level container entityRefs
- ✅ returns undefined for the context diagram itself

##### getSchemaEntityRef

- ✅ should return id/entityRef if it is set
- ✅ should fallback to workspaceName or schema.name when entityRef/id is default

##### isEntityRef

- ✅ should identify valid entity references and filter out file paths

##### NEXT_C4_LEVEL

- ✅ maps each C4 level to the next

##### resolveShortEntityRef

- ✅ should append short refs under a scoped systemId
- ✅ should not double-prefix when systemId is the context root
- ✅ should prefix with context when systemId is a local container slug
- ✅ should pass through existing FQNs

##### resolveWorkspaceEntityRefs

- ✅ should correctly resolve FQN references across container and component hierarchies
- ✅ should correctly resolve FQN references using schema entityRef parent linkage
- ✅ should prefix all levels with context slug when a context file is present
- ✅ should not double-prefix stale dependency refs on context diagrams
- ✅ keeps diagram-root group entityRef when only one context diagram is loaded

### entityRefIdentity

#### EntityRef identity parsing

##### getLevel()

- ✅ should throw an error if evaluated path exceeds 4 segments or has no segments

##### parse()

- ✅ should correctly parse and slugify a root context reference when parent is not provided
- ✅ should throw an error if the value input is missing or empty

### estateFragment

#### Feature: compose estate fragments into one YAML tree

- ✅ Scenario: keeps the freshest run per fragmentKey
- ✅ Scenario: selects freshest manifests without needing object bodies
- ✅ Scenario: later fragment wins for non-context paths
- ✅ Scenario: merges context.yaml by entityRef preferring explicit display names
- ✅ Scenario: keeps the first explicit name when two fragments disagree
- ✅ rejects empty input and mixed estates

#### Feature: estate fragment keys and paths

- ✅ sanitizes fragment key segments and builds storage keys
- ✅ detects context.yaml paths for entityRef merge
- ✅ round-trips fragment manifests

### estateScenarios

#### buildDefaultEstateScenarios

- ✅ includes region-outage scenarios for each service node
- ✅ includes a fan-in latency probe for the shared API dependency
- ✅ includes publisher outage scenarios for pub-sub publishers

### evidenceCitations

#### listEvidenceCitations

- ✅ lists stable keys for forensics and simulation evidence
- ✅ returns empty list for empty evidence

### executiveTelemetry

#### buildExecutiveTelemetrySummary

- ✅ describes unchanged availability when SLA is unaffected
- ✅ summarizes degraded availability without entity refs
- ✅ mentions structural SPOFs in plain language

#### riskLevelFromSla

- ✅ maps SLA bands to risk levels

### externalNodeLayout

#### externalNodeLayout

- ✅ classifies upstream and downstream externals from dependency direction
- ✅ places upstream externals above and downstream externals below internals
- ✅ lays out externals in one horizontal row even when the internal graph is narrow
- ✅ orders downstream externals by connected internal x (barycenter) to limit crossings
- ✅ updates only external nodes when positioning on a diagram
- ✅ leaves external-only diagrams alone so nodes stay freely movable
- ✅ places downstream externals below a packed group, not inside its children

### externalScope

#### externalScope

- ✅ resolves parent C4 display level for each diagram level
- ✅ rolls component refs up to container level using the workspace index
- ✅ suggests container-level neighbors only on component diagrams
- ✅ groups overview externals into caller and target bands
- ✅ computes aggregated hub edges to internal nodes only
- ✅ filters overview externals to 1-hop selection neighbors
- ✅ exposes stable hub ids per band

### functionComplexity

#### countCognitiveComplexity

- ✅ adds nesting penalty for nested control flow

#### summarizeFunctionComplexitySlices

- ✅ uses file fallback when no function slices exist
- ✅ tracks peak across function slices

### gitHistory

#### aggregateFileHistory

- ✅ computes churn, authorCount and topAuthorPercent
- ✅ includes churnByWeek when sinceDays is provided
- ✅ filters churn to a shorter window when windowDays is set
- ✅ passes effectiveCommits (bounded by windowDays) to churnByWeek
- ✅ aggregates lineChurn from commit numstat when present

#### computeChurnByWeek

- ✅ buckets commits into weekly counts oldest-first
- ✅ excludes commits after referenceDate

#### filterCommitsInWindow

- ✅ keeps only commits within the window
- ✅ excludes commits after referenceDate and includes commits at referenceDate

### goldenJourneyFixture

#### golden-journey estate fixture

- ✅ loads estate, platform and component YAML
- ✅ component diagrams expose richer internal graphs
- ✅ models temporal coupling on Payment Client for Coupling lens demos
- ✅ models product personas linked to each platform on the estate
- ✅ links product personas to the estate in context diagram
- ✅ models related product groups in one estate diagram
- ✅ ranks add-circuit-breaker on Checkout API after Payment Gateway outage
- ✅ does not target personas with circuit-breaker advice on the context diagram
- ✅ propagates blast through checkout group boundary to entry points
- ✅ estate resilience sweep includes the golden journey estate

### graph

#### dedupeDependencies

- ✅ keeps the first edge for each from→to pair

#### Graph Validation & Cycle Detection

- ✅ should validate a clean, acyclic graph
- ✅ should detect a direct cycle (A -> A)
- ✅ should detect a multi-node cycle (A -> B -> C -> A)
- ✅ should detect cycles in disconnected subgraphs

#### resilience graph

- ✅ walks group edges from topology without schema metadata
- ✅ expands group targets on dependency edges
- ✅ maps callers to expanded group children
- ✅ does not treat provisions edges as availability callers
- ✅ resolves group fault targets to child nodes
- ✅ propagates fault impact to callers through group boundaries

#### toSystemSchemaJsonSchema

- ✅ exports Draft-07 JSON Schema as a v4 object document with metadata
- ✅ allows a landscape description on metadata

#### YAML Schema Parsing and Serialization

- ✅ should parse valid v3 YAML into SystemSchema model
- ✅ should throw validation errors for YAML with invalid node types
- ✅ should throw validation errors for YAML with malformed node IDs
- ✅ should reject dependency endpoints that are not entityRefs
- ✅ should serialize SystemSchema model to a v4 object with metadata
- ✅ should round-trip metadata.source provenance in YAML
- ✅ should parse v4 YAML with metadata into SystemSchema
- ✅ rejects legacy object-root YAML without metadata
- ✅ rejects legacy sequence-root YAML
- ✅ should parse and serialize isTest flag
- ✅ should serialize SystemSchema model to valid Mermaid code and handle keyword conflicts
- ✅ serializes group children into subgraph blocks
- ✅ should accept container node type from CLI-generated schemas
- ✅ accepts interface nodes and implements relationships

##### C4 Model Validation & Serialization Extensions

- ✅ should parse C4 properties from valid v3 YAML schema
- ✅ ignores unknown fields at document root
- ✅ should reject path-style schema identity
- ✅ should serialize C4 properties to valid YAML and Mermaid
- ✅ should parse and round-trip node forensics
- ✅ should reject invalid forensics classifications

##### flat parentEntityRef wire format

- ✅ parses and serializes group children with parentEntityRef

### hotspotScoring

#### computeHotspotScores

- ✅ returns empty map for empty input
- ✅ scores the red-zone file highest
- ✅ uses structural-only scores when churn is flat zero
- ✅ prefers line churn over commit churn when present

### hotspotTrend

#### classifyHotspotScoreTrend

- ✅ returns null when there are fewer than two weeks
- ✅ labels the last up-to-4 weeks against the previous up-to-4 weeks

#### computeHotspotScoreByWeek

- ✅ returns an empty map when no weekly churn series exist
- ✅ recomputes relative hotspotScore for each week using current complexity
- ✅ pads missing later weeks with zero churn

#### formatHotspotScoreTrend

- ✅ uses practitioner labels for direction

### iacExternalSignificance

#### classifyIacResource

- ✅ classifies Cloudflare Pages as a primary product
- ✅ classifies Cloudflare R2 bucket as a primary product
- ✅ classifies DNS, Pages domains, CORS and custom domains as supporting
- ✅ classifies zone data sources as noise
- ✅ classifies GCP container clusters as a primary compute product
- ✅ classifies AWS Lambda, S3 and RDS as primary products
- ✅ classifies AWS IAM and networking helpers as supporting
- ✅ classifies Azure and GCP primaries
- ✅ returns null for providers outside known packs

#### infrastructureServesOf

- ✅ reads serves membership from an infrastructure spoke
- ✅ returns empty when role is not infrastructure

#### projectMeaningfulIacExternals

- ✅ projects container primaries and a single context vendor for Cloudflare
- ✅ projects multiple vendors from one Pulumi stack
- ✅ passes through resources outside known vendor packs
- ✅ dogfoods ArchLens Cloudflare Pulumi source into meaningful externals
- ✅ projects multi-provider Pulumi TypeScript in one stack

### iacImport

#### defaultIacPathForKind

- ✅ returns virtual paths for paste imports

#### detectIacSourceKind

- ✅ detects terraform hcl from path and content
- ✅ detects pulumi yaml from project file name
- ✅ detects pulumi typescript from imports
- ✅ detects pulumi python from path before import heuristics

#### inferPulumiRuntime

- ✅ reads nested runtime.name from project metadata

#### parseIacBatchToSchema

- ✅ merges multiple terraform files
- ✅ rejects mixed terraform and pulumi vendors
- ✅ uses pulumiRuntime to parse imperative stacks without project metadata
- ✅ infers pulumiRuntime from Pulumi.yaml when not passed explicitly

#### parseIacToSchema

- ✅ parses terraform hcl through the unified entrypoint
- ✅ parses pulumi yaml through the unified entrypoint
- ✅ parses pulumi python through the unified entrypoint

#### vendorForKind

- ✅ maps kinds to vendors

### iacResourceMap

#### mapProviderTypeToNodeType

- ✅ maps aws_rds_instance → relational-database
- ✅ maps azurerm_mssql_database → relational-database
- ✅ maps google_sql_database_instance → relational-database
- ✅ maps aws_dynamodb_table → database
- ✅ maps aws_elasticache_cluster → cache-store
- ✅ maps azurerm_redis_cache → cache-store
- ✅ maps aws_msk_cluster → event-broker
- ✅ maps aws_sns_topic → event-broker
- ✅ maps aws_sqs_queue → event-broker
- ✅ maps aws_lambda_function → serverless-function
- ✅ maps google_cloudfunctions_function → serverless-function
- ✅ maps azurerm_function_app → serverless-function
- ✅ maps aws_ecs_service → microservice
- ✅ maps azurerm_container_app → microservice
- ✅ maps aws_lb → gateway-api
- ✅ maps aws_api_gateway_rest_api → gateway-api
- ✅ maps aws_cloudfront_distribution → gateway-api
- ✅ maps cloudflare_pagesproject → gateway-api
- ✅ maps cloudflare_index_pagesproject → gateway-api
- ✅ maps cloudflare_r2bucket → rest-api
- ✅ maps cloudflare_index_r2bucket → rest-api
- ✅ maps cloudflare_dnsrecord → container
- ✅ maps cloudflare_r2customdomain → container
- ✅ defaults unknown types to container and marks unknown

### importCoupling

#### buildImportCoupling

- ✅ maps direct imports to resolved targets within the scan set
- ✅ deduplicates and skips self-imports

### importExtraction

#### extractRelativeImports

- ✅ extracts TypeScript relative imports
- ✅ extracts Python relative imports
- ✅ extracts Go relative imports
- ✅ extracts Java relative imports

### infraSchemaMap

#### addressToDisplayName

- ✅ formats Terraform addresses as hyphenated-type.local-name

#### infraIrToSchema display names

- ✅ uses the Terraform address as the node name

### integrityRadius

#### computeIntegrityRadius

- ✅ marks broker and peer subscribers when a publisher faults
- ✅ marks all pub-sub clients when the broker faults
- ✅ returns empty impact when the faulted node is unknown

### layoutMerge

#### hasCompleteSavedLayout

- ✅ is false when any node lacks coordinates
- ✅ is true only when every node is positioned
- ✅ keeps a saved layout when two nodes share a non-zero coordinate

#### hasFinitePosition

- ✅ requires finite x and y

#### nodesNeedingLayout

- ✅ returns nodes missing a finite position

#### positionsAreStacked

- ✅ treats a near-duplicate box as unplaced

#### seedPreservedPositions

- ✅ copies finite positions and strips coords from new nodes

### locMetrics

#### countLocAndSloc

- ✅ counts physical and source lines

### membership

#### componentsInContainer

- ✅ matches components by containerId leaf or parent entityRef
- ✅ returns no components for an empty graph

#### componentsInSystem

- ✅ matches components under the system prefix
- ✅ returns no components for an empty graph

### mermaidImport

#### extractMermaidFromMarkdown

- ✅ extracts the first mermaid fenced block
- ✅ is case-insensitive on the fence language tag
- ✅ returns trimmed input when no fence is found
- ✅ returns trimmed input when fence opener has non-whitespace junk
- ✅ skips an invalid mermaid-prefixed fence and uses a later valid one

#### parseMermaidToSchema - C4

- ✅ parses C4Context with Person, System and Rel
- ✅ parses C4Container with ContainerDb and external systems
- ✅ parses C4Component diagram
- ✅ parses directed Rel variants and ignores malformed Rel lines
- ✅ supports optional 4th technology argument in Rel and deduplicates nodes by id

#### parseMermaidToSchema - flowchart

- ✅ parses a simple graph TD with nodes and edges
- ✅ parses labeled edges with descriptions
- ✅ parses publish-subscribe edges from dotted arrows
- ✅ infers event-broker from diamond shape
- ✅ parses subgraph blocks into group nodes with parentEntityRef
- ✅ defaults component type at component level
- ✅ strips person emoji and (External) suffix from flowchart labels
- ✅ throws on unrecognised diagram type

### narrateRecommendations

#### narrateRecommendations

- ✅ returns input unchanged without a narrator
- ✅ attaches narration from a narrator without changing priority or evidence

### nodeOwnership

#### nodeOwnership

- ✅ treats C4 persons and product personas as human actors
- ✅ detects third-party classification
- ✅ treats workspace proxies separately from vendors

### nodeResilience

#### nodeResilience

- ✅ reads flat top-level node.resilience safeguards
- ✅ returns empty safeguards for missing resilience
- ✅ formats only enabled safeguards and omits empty payloads
- ✅ applies safeguard toggles and merges session overrides
- ✅ writes flat top-level resilience

### nodeRoles

#### nodeRole

- ✅ maps every NodeType to a role
- ✅ classifies user-facing and async roles
- ✅ ranks user-facing above data stores for merge precedence

### ownership

#### buildOwnershipBreakdown

- ✅ derives concentration from authors list
- ✅ classifies solo ownership

#### rollupForensicAuthors

- ✅ sums commits per email across children

### parentChildLayout

#### parentChildLayout

- ✅ topLevelNodes excludes nodes with parentEntityRef
- ✅ buildParentChildEdges maps parentEntityRef to layout edges
- ✅ converts between absolute and relative positions
- ✅ fitGroupBounds wraps children with padding
- ✅ applyRelativePositionsAfterLayout stores child coords relative to parent
- ✅ resolveGroupContentLayout packs children inside the frame
- ✅ packGroupChildren prefers balanced rows for five children
- ✅ packGroupChildren lays out multiple children in a row without overlap
- ✅ hasGroupedLayout detects group and parent-child nodes
- ✅ stripLayoutCoordinates removes position

### parts

#### Mermaid import parts

- ✅ parses C4 in the C4 module
- ✅ parses flowcharts in the flowchart module
- ✅ extracts fenced mermaid from the markdown module
- ✅ keeps canvas mermaid wizard as a core delegate

### path

#### Domain Path Utilities

##### getFileName

- ✅ should extract filename correctly from paths

##### resolveRelativePath

- ✅ should resolve standard relative files in same folder
- ✅ should resolve subfolders correctly
- ✅ should traverse up directories using ..
- ✅ should return absolute path if input is absolute or web url

### pulumiImport

#### extractPulumiFromMarkdown

- ✅ extracts the first yaml/yml/pulumi fenced block
- ✅ accepts bare fences and yml/pulumi language tags
- ✅ returns trimmed input when no fence is found

#### parsePulumiBatchToSchema

- ✅ merges resources across files and resolves cross-file refs
- ✅ fails on duplicate addresses across files

#### parsePulumiToSchema - Python

- ✅ maps gcp resources from Python source
- ✅ maps submodule imports like pulumi_gcp.compute.Network
- ✅ maps aws resources from aliased Python imports

#### parsePulumiToSchema - TypeScript

- ✅ maps new aws resources from TypeScript source

#### parsePulumiToSchema - YAML

- ✅ maps a single lambda resource to a scoped node
- ✅ creates an edge from a property reference
- ✅ creates an edge from dependsOn in options
- ✅ marks get resources as external data sources
- ✅ warns and defaults unknown resource types
- ✅ warns on unresolved refs without failing
- ✅ returns empty schema for project metadata only
- ✅ throws on invalid YAML

### refactorBoundary

#### buildRefactorBoundary

- ✅ expands a component seed via temporal coupling
- ✅ builds container rollup from high-refactor children
- ✅ flags cross-container members
- ✅ returns undefined when seed is missing

### refactorScore

#### computeRefactorScore

- ✅ weights complexity and churn with a distributed-ownership boost without zeroing solo code
- ✅ uses baseline 1x weight when ownership is missing
- ✅ boosts score for cognitive complexity, recency, fan-in, and bus-factor risk

### refactorSuggestions

#### buildRefactorSuggestions

- ✅ suggests extracting shared logic when files are highly coupled
- ✅ suggests splitting by container when boundary spans containers
- ✅ suggests adding a second owner for knowledge silos or solo ownership
- ✅ suggests coordinating ownership when ownership is distributed
- ✅ orders suggestions by priority descending
- ✅ adds function-complexity and import-cluster split hints for single-file hotspots

### remoteCatalogSnapshot

#### Feature: Atomic snapshot materialization

- ✅ places latest pointer last so upload can cut over safely
- ✅ marks snapshot objects immutable and latest short-lived for CDN cache

#### Feature: Parse published catalog manifests

- ✅ round-trips a valid snapshot manifest
- ✅ rejects invalid payloads

#### Feature: Remote catalog snapshot contract (ADR-0010)

##### Scenario: Invalid corpus is rejected before publish

- ✅ normalizes Windows-style paths and rejects duplicates

##### Scenario: Successful publish builds an immutable snapshot

- ✅ builds snapshot manifest, latest pointer and upload object keys

#### parseRemoteCatalogLatestPointer

- ✅ round-trips a valid latest pointer

#### remote catalog path helpers

- ✅ builds stable manifest keys

#### serializeWorkspaceCatalog

- ✅ emits trailing newline JSON

### resilienceAdviceEligibility

#### isEstateResilienceDiagramLevel

- ✅ includes context and container diagrams
- ✅ excludes component and code diagrams from estate resilience simulation

#### isResilienceAdviceTarget

- ✅ allows calling application services and workers
- ✅ excludes shared infrastructure and data stores
- ✅ excludes IaC-imported resources
- ✅ excludes structural component and code-module nodes
- ✅ excludes human actors and third-party vendors
- ✅ excludes external proxy nodes even when their node type is an application role

#### isResilienceSimulationDiagramLevel

- ✅ matches estate resilience diagram levels

#### resolveAdviceApplicability

- ✅ keeps eligible nodes as their own scope
- ✅ rolls code-level contributors up to the owning container

### resolveImportPath

#### resolveRelativeImport

- ✅ resolves exact paths and extension/index candidates
- ✅ returns null for package or unresolved imports
- ✅ normalizes parent directory segments
- ✅ resolves Python dot-style specifiers
- ✅ resolves Rust relative module and mod.rs paths

### rollupCoupledFiles

#### rollupTopCoupledFiles

- ✅ returns highest-scoring coupled peers across children

### runEstateResilience

#### runEstateResilience

- ✅ runs default scenarios and returns ranked recommendations for a stress fixture
- ✅ returns resilience recommendations for degraded SLAs on the e-commerce topology

#### runEstateResilience diagram level gating

- ✅ skips chaos scenarios for component-level diagrams but still returns forensics recommendations

#### runEstateResilience workspace enrichment

- ✅ uses loadedSystems to enrich simulations through proxy boundaries

### schema

#### End-to-End Schema Validation Test

- ✅ should naturally flow slugified strings through integrated dependency configurations

#### EntityRef Utilities with Unified Parsing

##### getImpactedDomainGroup()

- ✅ uses the prefix for two-segment refs
- ✅ uses the parent container segment for workspace-qualified refs

##### getLevel()

- ✅ should resolve C4 levels perfectly from slugified outputs
- ✅ should throw an error if evaluated path exceeds 4 segments or has no segments

##### leaf()

- ✅ should correctly retrieve the last segment from an EntityRef

##### parse()

- ✅ should correctly parse and slugify a root context reference when parent is not provided
- ✅ should correctly parse, slugify and nest under parent reference when parent is provided
- ✅ should throw an error if the value input is missing or empty

#### slugify Helper Utility

- ✅ should transform spaces to hyphens and drop special characters

### schemaMerge

#### applyImportMergePlan

- ✅ merges additions without touching existing nodes
- ✅ skips conflicting nodes by default
- ✅ overwrites conflicting nodes when resolution is overwrite
- ✅ preserves forensics and properties when overwriting
- ✅ prefers imported isTest over existing isTest when overwriting
- ✅ renames conflicting nodes when resolution is rename
- ✅ deduplicates identical edges
- ✅ retains edges touching conflicted nodes resolved with overwrite
- ✅ remaps and retains edges touching conflicted nodes resolved with rename
- ✅ uses deterministic numeric suffixes when rename candidates already exist

#### computeImportMergePlan

- ✅ identifies additions when imported nodes are new
- ✅ detects conflicts when entityRef matches but fields differ
- ✅ treats identical nodes as unchanged
- ✅ deduplicates imported.nodes by entityRef

### schemaVersion

#### schemaVersion

- ✅ builds versioned and latest public URLs
- ✅ parses schema contract majors from URLs and legacy semver
- ✅ assessSchemaVersion returns null when compatible
- ✅ assessSchemaVersion flags legacy semver and older majors
- ✅ assessSchemaVersion flags newer majors
- ✅ assessSchemaVersion flags unrecognized version strings
- ✅ builds a fetchable language-server URL and directive

### simulation

#### detectSpofCallSites

- ✅ returns callers for shared dependencies without circuit breakers

#### detectSpofs

- ✅ flags shared dependencies with multiple callers and no circuit breaker
- ✅ excludes nodes that already have a circuit breaker safeguard configured

#### runResilienceSimulation

- ✅ computes degraded SLA for entry points affected by blast radius
- ✅ reports full SLA when no faults are configured
- ✅ merges blast radius across multiple simultaneous faults
- ✅ keeps entry-point SLA healthy when a publisher faults but marks integrity on async peers
- ✅ groups workspace-qualified refs by parent diagram, not workspace root

### simulationProxyExpansion

#### buildSimulationSchema cross-boundary expansion

- ✅ materializes home-diagram neighbors and propagates faults across proxy boundaries
- ✅ rematerializes deep home-diagram callers so blast can cross a long proxy chain

#### expandSimulationSchemaThroughProxies

- ✅ merges home-diagram dependencies reachable through external proxies in scope
- ✅ is idempotent when home dependencies are already on the active diagram

### simulationSchema

#### buildSimulationSchema

- ✅ returns the active schema unchanged when no workspace is loaded
- ✅ materializes direct external neighbors missing from the active diagram
- ✅ is idempotent when external neighbors are already on the diagram
- ✅ enables blast-radius propagation through a materialized external fault target
- ✅ includes upstream transitive callers in the simulation scope

#### materializeUnresolvedSimulationEndpoints

- ✅ materializes unresolved dependency endpoints from the workspace

### slug

#### Slug utility tests

- ✅ should convert workspace names to clean URL slugs
- ✅ should treat dots as separators for namespaces and package-like ids

#### trimAffixRuns

- ✅ strips leading and trailing runs of the affix character

### sourceProvenance

#### buildSourceFileRawUrl

- ✅ builds a GitHub raw URL with scanRoot offset
- ✅ builds a GitLab raw URL

#### buildSourceFileUrl

- ✅ builds a GitHub blob URL pinned to scannedAtCommit
- ✅ builds a GitLab blob URL
- ✅ returns undefined when remoteUrl is missing

#### normalizeGitRemoteUrl

- ✅ converts SCP-style git@ URLs to HTTPS
- ✅ strips .git suffix from HTTPS remotes
- ✅ returns undefined for empty input
- ✅ returns undefined for javascript: and other non-http schemes

#### resolveRepoRelativeFilePath

- ✅ joins scanRoot with node filepath when scan root is a subdirectory
- ✅ returns filepath unchanged when scanRoot is root

#### safeHttpUrl

- ✅ allows http(s) URLs
- ✅ rejects javascript: and other non-http schemes

### stack

#### pulumiStack

- ✅ accepts real Pulumi project metadata and rejects marketplace docs named pulumi.yaml
- ✅ keeps only Python program files for python runtime
- ✅ keeps YAML resources for yaml runtime and skips stack config files
- ✅ parses imperative Python stacks without project metadata YAML

### suggestionOverlay

#### Feature: suggestion overlays

- ✅ round-trips overlay documents and builds storage keys
- ✅ Scenario: accepted add-dependent overlays merge into context.yaml
- ✅ Scenario: rejected overlays are skipped (tombstone)
- ✅ applies overlays in acceptedAt order
- ✅ rejects overlay dependency endpoints that are not entityRefs

### summarizeBlueprintForensics

#### summarizeBlueprintForensics

- ✅ counts file nodes classified as hotspots and treats missing forensics as none
- ✅ sums rolled-up hotspot counts instead of counting the parent once

### temporalCoupling

#### computeTemporalCoupling

- ✅ flags pairs above threshold with enough shared commits
- ✅ excludes pairs below shared-commit floor
- ✅ skips commits that exceed maxFilesPerCommitForCoupling
- ✅ does not cap commits when maxFilesPerCommitForCoupling is 0
- ✅ identifies and prioritizes hidden temporal coupling without direct imports

#### couplingScore

- ✅ uses Jaccard-style formula
- ✅ returns 0 when denominator is non-positive

### terraformImport

#### extractTerraformFromMarkdown

- ✅ extracts the first hcl/tf/terraform fenced block
- ✅ accepts bare fences and tf/terraform language tags
- ✅ returns trimmed input when no fence is found

#### parseTerraformBatchToSchema

- ✅ merges resources across files and resolves cross-file refs
- ✅ omits filepath for paste-only single-file parse without a real path
- ✅ fails on duplicate addresses across files

#### parseTerraformToSchema - HCL resources

- ✅ maps a single lambda resource to a scoped node
- ✅ creates an edge from depends_on
- ✅ creates an edge from an attribute reference
- ✅ marks data sources as external
- ✅ marks remote modules as external
- ✅ marks local modules as non-external
- ✅ warns and defaults unknown resource types
- ✅ warns on unresolved refs without failing
- ✅ emits one representative node for for_each
- ✅ returns empty schema for provider-only files
- ✅ throws on invalid HCL

#### parseTerraformToSchema - JSON

- ✅ maps .tf.json resources like HCL
- ✅ extracts dependency edges from ${...} interpolation strings in .tf.json

### traceLensIndex

#### traceLensIndex

- ✅ builds a compact index from YAML files while preserving forensics and dependencies
- ✅ returns null for invalid index payloads

### treeSitterLanguages

#### treeSitterLanguages

- ✅ maps common source extensions to language keys
- ✅ maps Kotlin source extensions to the kotlin grammar
- ✅ builds wasm filenames for all shipped languages

### treeSitterWasmCopy

#### treeSitterWasmCopy

- ✅ resolves installed web-tree-sitter and tree-sitter-wasms package dirs
- ✅ copies runtime + package language WASMs into a destination directory
- ✅ optionally copies HCL grammars when the package is installed

### trends

#### bucketAuthorActivity

- ✅ groups author counts into solo, pair and team bands

#### bucketComplexityCounts

- ✅ groups complexities into display bands

#### rollupChurnByWeek

- ✅ sums aligned weekly buckets across series
- ✅ pads shorter series with implicit zeros
- ✅ returns undefined when no series have data

#### rollupMaxByWeek

- ✅ keeps the peak aligned weekly value across series
- ✅ returns undefined when no series have data

### validateBlueprintWorkspace

#### validateBlueprintWorkspace

- ✅ passes a valid context + container workspace
- ✅ reports cycles and invalid connections
- ✅ reports broken parentEntityRef links
- ✅ reports broken child diagram linkage

### workspaceCatalog

#### workspaceCatalog

- ✅ treats sibling context diagrams as peers without a shared parent context
- ✅ builds ancestor chains from catalog parent links
- ✅ derives entityRef from schema name when missing

##### mergeWorkspaceCatalogEntries

- ✅ keeps path stubs when lazy load only has a subset of diagrams
- ✅ links a component diagram to its container ancestor by entityRef prefix even when container nodes are absent

##### resolveChildDiagramEntry

- ✅ returns the child diagram entry for a parent node entityRef
- ✅ returns undefined when only a context diagram shares the entityRef
- ✅ returns undefined when no child diagram exists
- ✅ lists external nodes on the child diagram
- ✅ returns an empty list when the child diagram has no externals

##### resolveEntityHome

- ✅ returns the diagram entry when entityRef is a diagram identity
- ✅ returns the owning diagram when entityRef is a native node
- ✅ prefers the context diagram when context and containers share an entityRef
- ✅ returns undefined when entityRef is not in the workspace
- ✅ ignores external proxy nodes when resolving the canonical home diagram

### workspaceExternals

#### workspaceExternals

##### buildWorkspaceEntityIndex

- ✅ indexes every node across workspace schemas

##### buildWorkspaceFilepathIndex

- ✅ indexes entities by normalized properties.filepath across workspace schemas

##### directional external layout

- ✅ assigns saved y positions when enriching a schema with externals

##### enrichSchemaWithExternals

- ✅ materializes suggested cross-container components and neighbor containers
- ✅ is idempotent when externals are already present
- ✅ on container diagrams only materializes container-level externals
- ✅ on context diagrams never materializes component-level noise
- ✅ unresolved mode only adds dangling dependency endpoints
- ✅ skips context schemas when enrichLevels excludes them

##### enrichWorkspaceWithExternals

- ✅ enriches every schema using a shared workspace index
- ✅ rolls component-level cross-container deps up onto the container diagram
- ✅ adds service-level coupling edges and external component proxies on container diagrams

##### listExternalCandidates

- ✅ lists sibling containers and cross-container components for a component diagram
- ✅ lists cross-container components on container diagrams
- ✅ filters by source schema level
- ✅ filters by node type and search text
- ✅ excludes entities already on the active diagram

##### materializeExternalNodes

- ✅ creates external proxy nodes with canonical refs and layout positions

##### suggestExternalDependencies

- ✅ suggests related containers from parent container diagram
- ✅ suggests cross-container components referenced from other diagrams
- ✅ suggests unresolved dependency endpoints in the active schema

## deploySmoke

### evaluate

#### cacheBustUrl

- ✅ appends a query so CDN caches cannot hide a stale version.json

#### evaluateCanvasSmoke

- ✅ passes when origin SHA, user path and build id match the promoted commit
- ✅ fails when the live SHA is a different commit
- ✅ fails when the user-visible path is not 200

#### evaluateCollabSmoke

- ✅ passes when health reports the promoted SHA
- ✅ fails when health SHA does not match

#### evaluateRestoredCanvasSmoke

- ✅ treats a different live SHA as a successful restore when the previous SHA was not captured

#### extractAppBuildId

- ✅ reads the injected meta tag from HTML
- ✅ returns null when the meta tag is missing

#### formatSmokeSummary

- ✅ writes a GitHub step summary for the smoke job

#### parseCollabHealth

- ✅ reads ok and sha from collab /health
- ✅ rejects a failed or sha-less health body

#### parseVersionDocument

- ✅ reads sha and buildId from live /version.json
- ✅ rejects a missing or empty sha

### previousIdentity

#### pickPreviousPagesDeploymentId

- ✅ takes the newest successful production deployment as the restore identity
- ✅ skips preview and failed production rows
- ✅ returns null when nothing is restorable

#### pickPreviousWorkerVersionId

- ✅ reads the 100% version from the newest deployment
- ✅ returns null when deployments are empty

#### rollbackPlan

- ✅ restores the captured identity when smoke fails and a previous identity exists
- ✅ does not restore when smoke passed
- ✅ fails loud when smoke failed and there is no previous identity
- ✅ does not restore when live production already serves a different commit
- ✅ still restores when the live SHA is the commit this run promoted
- ✅ still restores when the live SHA could not be read

## Editor

### blueprintDiagnostics

#### blueprint diagnostics

- ✅ publishes a cycle on open and clears it after the file is fixed
- ✅ adds nothing for YAML that is not a blueprint and nothing while untrusted

### blueprintsTree

#### SystemsTreeProvider

- ✅ lists systems while workspace search is still running
- ✅ labels a blueprint by name without a C4 level suffix
- ✅ describes diagrams by hotspot count
- ✅ opens a diagram in the map
- ✅ reveals the in-scope diagram without taking focus from the canvas

### catalog

#### editor host

- ✅ reads blueprints again after a yaml file changes on disk
- ✅ opens the architecture map while workspace search is still running
- ✅ shows a newly created child diagram while workspace search is still running
- ✅ reads blueprints in the folder that was right-clicked
- ✅ opens the YAML file that is already focused
- ✅ ignores a blueprint path outside the chosen folder
- ✅ does not resend unchanged blueprints when the open map shows another diagram
- ✅ does not open a stored copy that is missing from the workspace
- ✅ opens the workspace blueprint when the same path exists in extension storage

### clearGeneratedDiagrams

#### clearGeneratedDiagrams

- ✅ deletes generated system folder blueprints when confirmed
- ✅ keeps a hand-authored blueprint when clear removes generated system folders
- ✅ respects configured blueprintsFolder and keeps hand-authored newDiagram folders

### compare

#### compare with a fresh scan

- ✅ uses the interest prompt while generation is off and does not scan
- ✅ stops before a scan when the open blueprint is unsaved
- ✅ shows an added system in the same review and writes nothing until Write blueprint
- ✅ says there are no changes when the blueprint already matches

### compile

#### editor compile

- ✅ bakes POSTHOG_TOKEN into dist/extension.js

### domain

#### blueprint problems

- ✅ names both systems in a cycle and points at the dependency
- ✅ adds no problem for YAML that is not a blueprint
- ✅ reports the first failed check for a broken blueprint
- ✅ clears the cycle once the file no longer has one
- ✅ formats a three-system cycle without a serial comma

#### blueprint relative key

- ✅ keys stored and workspace blueprints by the path under the blueprints folder

#### copy diagram as mermaid

- ✅ copies a flowchart of the systems on screen
- ✅ copies nothing when the diagram has no systems

#### diagram navigation

- ✅ drills into the child diagram for the focused system
- ✅ opens the context diagram when zoom out names that system
- ✅ opens the child diagram the canvas catalog resolves when the file has no entityRef
- ✅ stays put when the focused system has no child diagram
- ✅ returns the parent diagram from the breadcrumb

#### editor tracking gates

- ✅ sends nothing while archlens.telemetry.enabled is off
- ✅ sends nothing while host telemetry is off even when the ArchLens setting is on
- ✅ sends nothing when the packaged build has no PostHog token
- ✅ sends nothing in Restricted Mode
- ✅ allows tracking only when the setting, host telemetry, token, and trust are all on

#### editor tracking payload

- ✅ drops paths, YAML, source, names, and secrets from an event
- ✅ reports file counts as buckets rather than an exact total
- ✅ reports duration as a bucket rather than an exact millisecond count
- ✅ counts languages without keeping file paths

#### generate diagram from workspace

- ✅ asks the engineer to open the discussion when generation is off
- ✅ opens the GitHub discussion and does not read source when they ask
- ✅ closes on Escape or Cancel and does not read source
- ✅ still does not read source when the setting is turned on
- ✅ does not offer the discussion while the workspace is untrusted
- ✅ names the languages in the folder and ignores dependency output
- ✅ rolls files in one package up to a single system
- ✅ does not invent container or component blueprints from source paths
- ✅ keeps a hand-authored blueprint when generate replaces the scanned system folder
- ✅ does not synthesize a duplicate root context.yaml when analyzed output already includes a context blueprint
- ✅ does not pour a Backstage scan into the Archlens context diagram
- ✅ does not add a second repository onto an existing Archlens context
- ✅ records an import as a call when the analyzers run
- ✅ leaves child diagrams out of the review
- ✅ reviews added, changed and removed systems without treating equal names as changes
- ✅ treats a half-edited file in the blueprints folder as unsaved
- ✅ writes the review into the blueprints folder and keeps a hand-written note

#### open architecture map

- ✅ opens a scan whose file name left a dot in the entity ref
- ✅ shows the systems and the link between them
- ✅ treats Windows and forward-slash paths as the same file
- ✅ prefers a context-level diagram over a file named context.yaml
- ✅ opens the workspace root that contains the focused file
- ✅ asks for a folder when several roots are open and none contains the hint
- ✅ prefers context.yaml over another blueprint in the folder
- ✅ reports an empty folder when nothing in blueprints validates
- ✅ ignores a leftover top-level blueprints folder when opening the default map
- ✅ leaves a selected file that is not a blueprint in the text editor
- ✅ ignores a blueprint folder name that could escape the workspace
- ✅ keeps the filepath a scan stored on the system

#### reveal node in ArchLens

- ✅ matches a workspace file to its non-external component node before external stubs
- ✅ returns not-found when no blueprint node owns the file

#### show hotspots

- ✅ marks a recorded hotspot with its most recent change count
- ✅ uses the rolled-up hotspot count when the scan stored one
- ✅ leaves the diagram unmarked when hotspots are off
- ✅ refuses a folder with no git history and an untrusted folder

### editorWasmDirs

#### resolveEditorTreeSitterDirs

- ✅ reads parsers from the directory packaged next to the extension

### extension

#### extension activate

- ✅ registers TraceLens and Workspace display without a Schema group
- ✅ opens the selected Files row when Open architecture map has no resource
- ✅ opens the selected Systems row when Files also has a selection
- ✅ registers archlens.refresh and reloads the open map on refresh
- ✅ opens the YAML file in the editor when Edit schema is invoked on a Systems row

### filesTree

#### files tree

- ✅ nests blueprint YAML under the folders that contain it
- ✅ keeps the system folder when every blueprint sits inside it

#### FilesTreeProvider

- ✅ opens the architecture map
- ✅ lists workspace blueprint YAML while workspace search is still running
- ✅ lists workspace blueprint YAML as the blueprints folder tree
- ✅ keeps the system folder in Files when every YAML sits inside it
- ✅ expands a Files folder to the YAML inside it
- ✅ lists only workspace blueprint YAML files
- ✅ parents a nested Files row so the view can reveal it
- ✅ reveals the in-scope blueprint file without taking focus from the canvas
- ✅ deduplicates concurrent getChildren calls while loading

### gitAuthor

#### readGitUserName

- ✅ reads git config user.name from the workspace
- ✅ returns undefined when workspaceRoot is missing

### handler

#### create child command

- ✅ writes a container diagram under a system
- ✅ names the parent map node after the child diagram
- ✅ writes a component diagram under a container
- ✅ writes a component diagram under a component

#### generate diagram command

- ✅ does not read the folder while the workspace is untrusted
- ✅ tells the user to open a folder when no workspace folder is open
- ✅ lists the workspace root that contains the focused file
- ✅ opens the discussion from Tell us you want this and lists no files
- ✅ writes nothing when the prompt is dismissed
- ✅ opens the scope menu before it lists source files
- ✅ closes the scope picker on Escape and does not scan
- ✅ keeps a nested git checkout out of the parent repository system
- ✅ writes a call edge when one source file imports another
- ✅ leaves gitignored and structural paths out of the review
- ✅ writes the generated blueprint without a confirm or review dialog
- ✅ writes the review and shows those systems
- ✅ leaves the previous files when the write fails
- ✅ reports an empty folder and writes nothing
- ✅ keeps existing files when the scan is cancelled
- ✅ reviews a nested folder against the workspace map
- ✅ does not scan a custom glob that was dismissed
- ✅ asks for the git lookback when forensics is on, using the settings default
- ✅ writes nothing when the git lookback prompt is dismissed
- ✅ does not ask for a git lookback when forensics is off
- ✅ records generate with language counts and buckets and no file paths

#### new diagram command

- ✅ writes a new diagram into the workspace blueprints folder
- ✅ creates a child when a diagram in the list is already selected
- ✅ does not open a diagram while the workspace is untrusted
- ✅ tells the user to open a folder when no workspace folder is open
- ✅ lets the user choose a parent diagram and C4 level from the plus button
- ✅ lets the user create a new top-level system at a chosen C4 level even when a row is selected
- ✅ lets the user search systems when Context is chosen, or pick None for a top-level system
- ✅ orders context parents at the top and preserves tree depth for containers and components
- ✅ cancels without writing when the C4 level or parent picker is dismissed

#### open architecture map command

- ✅ does not read a blueprint while the workspace is untrusted
- ✅ shows the systems from the blueprint in a trusted folder
- ✅ records a workspace map open without the blueprint path
- ✅ tells the user to open a folder when no workspace folder is open
- ✅ says there is no map when the trusted folder has no blueprint
- ✅ does not scan source when the architecture map opens
- ✅ does not merge several workspace folders into one map

#### open blueprint file command

- ✅ opens the YAML file for editing
- ✅ opens the map for that blueprint

### hostTelemetry

#### host telemetry binding

- ✅ does not load PostHog when the ArchLens setting is off

### listSelection

#### list selection for new diagram

- ✅ uses the selected Systems row when the plus command has no resource

### manifest

#### marketplace pre-release

- ✅ lists ArchLens as a Marketplace pre-release with the preview commands
- ✅ offers generate on an empty systems view and omits Open architecture map
- ✅ offers New diagram beside generate when the folder has no map
- ✅ puts New diagram on the systems and files view titles as a plus
- ✅ links the systems view title to ArchLens settings
- ✅ registers an Activity Bar container with an SVG icon
- ✅ opens the YAML file from the Files right-click menu
- ✅ offers Edit schema on the Systems right-click menu
- ✅ offers Open architecture map on the .archlens/blueprints folder
- ✅ reads BlueprintSpec files from .archlens/blueprints by default
- ✅ ships no generate-from-workspace setting and refuses to read an untrusted folder
- ✅ ships editor tracking off and tags the setting as telemetry
- ✅ ships git forensics on with a 90-day lookback
- ✅ labels the Marketplace listing as Free
- ✅ writes blueprint files only from the review host

### mapCommands

#### copy diagram command

- ✅ copies a flowchart and does not change the blueprint
- ✅ copies the diagram on screen when a blueprint YAML is focused
- ✅ copies Mermaid from the selected blueprint when the map is closed
- ✅ leaves the clipboard alone when the diagram has no systems
- ✅ does not copy while the workspace is untrusted

#### delete blueprint command

- ✅ deletes the selected blueprint file when confirmed

#### follow the active editor

- ✅ focuses the matching node on the open map and stays quiet otherwise

#### reveal node in ArchLens

- ✅ opens the diagram containing the matching node and passes focusEntityRef
- ✅ reports when there is no active file or it is outside the workspace
- ✅ reports when no node in workspace blueprints matches the file

#### show hotspots command

- ✅ does not look for git history while the workspace is untrusted
- ✅ leaves the diagram alone when the folder has no git history
- ✅ turns hotspot marks on when the folder has git history
- ✅ turns hotspot marks off without reading git again

### nextExtensionVersion

#### marketplace version

- ✅ stamps an odd patch from the workflow run for pre-release and the next even patch for stable
- ✅ advances the patch after the published 0.3.920
- ✅ keeps advancing one patch at a time
- ✅ publishes a higher major or minor from package.json as written
- ✅ follows the Marketplace line when package.json is behind it
- ✅ rejects a version that is not major.minor.patch
- ✅ reads published versions from a Marketplace gallery response
- ✅ refuses a gallery response with no versions
- ✅ publishes the next patch when this pre-release is still the highest
- ✅ skips stable when a newer pre-release is already published
- ✅ publishes the reserved stable patch when the gallery has not listed this pre-release yet
- ✅ picks the highest published patch when the gallery list is unsorted

#### package manifest path

- ✅ rejects a path that walks out of the working directory
- ✅ accepts a package.json inside the working directory
- ✅ rejects a file that is not named package.json

### openArchLensSettings

#### openArchLensSettings

- ✅ opens Settings filtered to the ArchLens extension

### panel

#### editor host

- ✅ opens an empty map panel when the trusted folder has no blueprint
- ✅ replaces the empty map with the diagram in the same panel slot
- ✅ opens the diagram beside the blueprint in a trusted folder
- ✅ opens a new map after the architecture panel is disposed
- ✅ closes the architecture map without reading a disposed webview
- ✅ opens the map after the sidebar webviews are disposed
- ✅ tells the open map to use a progress cursor while host work is in progress
- ✅ keeps the booting map page and sends the latest diagram once it is ready
- ✅ marks the open map busy before it reads the next diagram
- ✅ refreshes the diagram when the save path uses backslashes
- ✅ keeps the diagram when a save is no longer a blueprint
- ✅ refreshes the diagram when the blueprint is saved
- ✅ keeps the canvas page and posts the next diagram once the map is ready
- ✅ publishes the open canvas and the selected node for the systems tree
- ✅ opens a new diagram from the workspace file
- ✅ opens an existing architecture map for editing
- ✅ titles the map with the in-scope system name and system logo
- ✅ retitles the map with the container name and container logo after drill
- ✅ retitles the map when a diagram edit changes the in-scope name
- ✅ does not repaint the map when a canvas sync saves the open blueprint

### posthogEditorClient

#### editor PostHog adapter

- ✅ does not create a client when the packaged token is missing
- ✅ captures without identify and without session replay

### renderMap

#### architecture map panel

- ✅ hosts the workspace canvas and gives it the blueprint
- ✅ hosts the TraceLens section instead of the architecture map
- ✅ hosts the workspace display panel instead of the architecture map
- ✅ shows a wait cursor while the canvas script boots
- ✅ shows a loading status inside the canvas root until the canvas renders
- ✅ opens in light mode and can follow the system appearance
- ✅ paints sidebar panels with the IDE colour theme
- ✅ opens in the blueprint theme when dark is selected
- ✅ lets a canvas node move instead of starting a browser drag
- ✅ shows the empty sentence and no systems
- ✅ offers New diagram beside generate on an empty map

### session

#### editor telemetry session

- ✅ does not load PostHog while archlens.telemetry.enabled is off
- ✅ records generate with editor tags and no user content when both gates are on
- ✅ stops sending after host telemetry turns off

### snapEditorTrees

#### snapEditorTrees

- ✅ snaps Files to the in-scope diagram without taking focus from the canvas
- ✅ does not reveal Files while snapping the open map

### systemsTree

#### buildSystemsTree

- ✅ returns an empty tree when there are no files or only invalid YAML
- ✅ nests context, container, and component blueprints using breadcrumb catalog logic
- ✅ nests a component diagram under its owning context diagram when no container diagram exists
- ✅ skips invalid YAML files and keeps valid systems sorted at each level
- ✅ keeps measured files out of the systems tree
- ✅ nests component diagrams under their container diagram rather than skipping to context when container nodes are missing
- ✅ nests diagrams stored in a subfolder under their parent folder diagram even if level is context or entityRef matches

#### findScopedSystemNode

- ✅ reveals the open canvas when the selected node is drawn on that canvas
- ✅ reveals the child diagram when the selected node is that diagram
- ✅ reveals the deepest owning diagram when only a node is in scope
- ✅ matches the canvas path with or without a trailing slash
- ✅ prefers the node matching scope.path when two diagrams share an entityRef

### traceLensSection

#### trace lens section

- ✅ shows the in-scope component from the diagram that owns that node
- ✅ follows the node selected on the open diagram

### traceLensView

#### trace lens view

- ✅ posts the in-scope node to the TraceLens section
- ✅ sends the in-scope node again once the section is ready
- ✅ hosts workspace display as its own panel
- ✅ forwards workspace display toggles to the map and TraceLens
- ✅ pushes a theme change to the map and both sidebar panels

### vscodeHost

#### editor host

- ✅ does not read the folder when Open architecture map runs untrusted
- ✅ opens the selected YAML for editing
- ✅ focuses a node on the open diagram without reading the blueprints again
- ✅ copies the open diagram as Mermaid without writing the YAML
- ✅ marks a recorded hotspot when the folder has git history
- ✅ marks hotspots again after a broken blueprint save is fixed
- ✅ leaves the diagram unchanged when the folder has no git history
- ✅ generates without a review dialog when the old generate setting would say off
- ✅ asks for the git lookback with the settings default when generate runs
- ✅ does not ask for a git lookback when forensics is off
- ✅ uses the lookback days the user typed
- ✅ prefills the git lookback from archlens.forensics.sinceDays
- ✅ writes source files when generation is on without a review dialog
- ✅ writes the blueprint when the review is accepted and shows the new systems
- ✅ sends the regenerated blueprints to a map that was already open
- ✅ restores the previous blueprint when the write fails
- ✅ compares with a fresh scan when a generate setting would say off
- ✅ does not scan a compare while the open blueprint is unsaved
- ✅ does not scan a compare while a blueprints file is half edited
- ✅ says there are no changes when the compare matches the blueprint
- ✅ includes Terraform JSON in a default workspace scan
- ✅ does not scan when the scope picker is dismissed
- ✅ does not open the interest discussion when generating
- ✅ does not open the interest discussion when the scope picker is dismissed
- ✅ does not read the folder when Generate runs untrusted
- ✅ writes generated blueprints into the workspace blueprints folder
- ✅ reveals a matching node in an open or newly opened architecture map panel
- ✅ deletes the selected blueprint file from the workspace when confirmed
- ✅ writes a container child under the selected system diagram
- ✅ reuses the open architecture map when a child diagram is created
- ✅ defaults the New diagram parent picker to the selected diagram
- ✅ defaults the New diagram pickers to the selected nested component
- ✅ defaults the New diagram parent picker to the owning context when the selected nested diagram cannot parent that C4 level
- ✅ creates a child from the plus button when a list diagram is selected
- ✅ starts a new system from the plus button when the list has no selection
- ✅ writes a new diagram into the workspace blueprints folder

### workspaceForensics

#### collectWorkspaceFileMetrics

- ✅ counts lines from the source file instead of scaling call and type counts
- ✅ prefers in-memory source texts over a second disk read

#### parseLookbackDays

- ✅ accepts a whole number of days and rejects empty or fractional input

#### resolveForensicsSettings

- ✅ defaults forensics on with a 90-day lookback
- ✅ keeps forensics off when the setting is false
- ✅ turns forensics on and clamps lookback to whole days
- ✅ rejects non-positive lookbacks

### workspaceYamlSchema

#### workspace blueprint YAML schema

- ✅ keeps nested blueprints on the ArchLens schema when Cloud Code loads SchemaStore

### writes

#### editor host

- ✅ writes a diagram edit into the open blueprint without reloading the map
- ✅ writes a Create zoom child sync to the child file and leaves the parent blueprint
- ✅ does not overwrite the open parent when a child sync has no file path
- ✅ redraws the synced diagram when the map page loads again
- ✅ drills into a child diagram and returns with Alt+Left
- ✅ stays on the diagram when Enter has no child
- ✅ opens a workspace source file on openSource and reports opened=false when missing or outside workspace
- ✅ writes a Create zoom child into the workspace blueprints folder
- ✅ opens the blueprint YAML in the editor when Edit schema is requested
- ✅ writes nothing when a save is requested in an untrusted workspace
- ✅ does not mutate shown state when applyTextDocument fails during sync
- ✅ does not update shown state when saveTextDocument fails
- ✅ guards entityRef/level mismatch on new unsaved files without path

## Reporters

### vitestFeatureReporter

#### VitestFeatureReporter

- ✅ maps project names to package labels
- ✅ nests output as Package → File → describe
- ✅ embeds into an existing file between placeholders
- ✅ marks failed and skipped tests with the correct icons

### vitestWorkspaceWorkers

#### vitest workspace worker budget

- ✅ gives file projects the same CI maxWorkers as the workspace root

<!-- vitest-feature-reporter--end -->
