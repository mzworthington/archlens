# Cloudflare infrastructure (Pulumi)

Pages project, custom domains, catalog R2 and the collab Worker hostname for [archlens.dev](https://archlens.dev). The SPA is built in CI and deployed with `wrangler pages deploy`. The collab script ships with `wrangler deploy` from `@archlens/collab`.

## Resources

| Resource                                | Purpose                                                             |
| --------------------------------------- | ------------------------------------------------------------------- |
| `PagesProject`                          | Direct-upload project (`archlens`)                                  |
| `DnsRecord` (`apex-pages`, `www-pages`) | Proxied CNAMEs → `pagesProject.subdomain`                           |
| `PagesDomain`                           | Attaches apex + `www` to the Pages project (SSL / hostname binding) |
| `WebAnalyticsSite`                      | Zone RUM / Web Analytics (`autoInstall`)                            |
| `ObservatoryScheduledTest`              | Synthetic Speed test for the apex hostname                          |
| `R2Bucket`                              | Published blueprint catalog corpus (`archlens-blueprint-catalog`)   |
| `R2BucketCors`                          | Browser GET/HEAD from `archlens.dev` and local dev                  |
| `R2CustomDomain`                        | Public read at `blueprints.archlens.dev`                            |
| `R2Bucket` (`docs-media`)               | Guide GIFs (`archlens-docs-media`), separate from the catalog       |
| `R2CustomDomain` (`docs-media`)         | Public read at `media.archlens.dev`                                 |
| `WorkersCustomDomain`                   | `collab.archlens.dev` → Worker `archlens-collab` (DNS + cert)       |

Collab **script** content is not updated by Pulumi. CI job `deploy-collab` runs `pnpm --filter @archlens/collab run deploy` on `main`. Custom domains need that deployment before the first attach — if Pulumi apply races ahead, re-run **Pulumi Cloudflare** after the Worker job is green.

If Web Analytics or Observatory was enabled in the dashboard first, import before `pulumi up`:

```bash
pulumi import 'cloudflare:index/webAnalyticsSite:WebAnalyticsSite' web-analytics '<account_id>/<site_id>'
pulumi import 'cloudflare:index/observatoryScheduledTest:ObservatoryScheduledTest' observatory-apex '<zone_id>/<url>'
```

Catalog objects follow ADR-0010 under `estates/samples/` for the hosted samples estate (ADR-0014): hand-authored samples, ArchLens scan and batch demos each publish a fragment with a distinct `productId`, then compose. Production Canvas uses `https://blueprints.archlens.dev/estates/samples/`.

Compose/publish writes `Cache-Control: public, max-age=31536000, immutable` on `snapshots/{rev}/…`. Cloudflare does **not** cache `.json`/`.yaml` unless a Cache Rule marks them eligible — this stack owns a zone `http_request_cache_settings` ruleset on `blueprints.*` that sets Eligible for cache (long edge TTL under `/snapshots/`, 60s under `/latest/`). Together, cold Incognito loads can `HIT` the multi‑MB catalog at the edge.

Guide GIFs are a separate bucket so they do not share the catalog contract or cache. **Refresh docs & media** and the production CI upload `docs/screenshots/*.gif` to `guides/<name>.gif` on `media.archlens.dev` before Pages deploy. Set `DOCS_MEDIA_PUBLISH` to `false` to skip that upload. Production Canvas builds use `VITE_DOCS_MEDIA_BASE_URL=https://media.archlens.dev/guides` and leave the GIFs out of the Pages dist.

## Quick setup

See [docs/cloudflare-secrets.md](../../docs/cloudflare-secrets.md), then from the repo root:

```bash
export BWS_ACCESS_TOKEN=... BWS_PROJECT_ID=...
export PULUMI_STACK=prod DOMAIN=archlens.dev
setup-cloudflare-hosting   # edge-dns/cmd on PATH
bin/setup-r2-catalog.sh
```

Then apply infrastructure:

```bash
cd infra/cloudflare
pulumi up
```

Or merge to `main` - `.github/workflows/pulumi-cloudflare.yml` calls the reusable edge-dns workflow (preview → **pulumi-prod** approval → `up`).

**Manual gate:** GitHub → Settings → Environments → create **`pulumi-prod`** with **Required reviewers**.

**Manual run:** GitHub → Actions → **Pulumi Cloudflare** → Run workflow.

## Local Pulumi commands

```bash
cd infra/cloudflare
pnpm install
pulumi stack select prod
pulumi preview
pulumi up
```

## Token permissions

`CLOUDFLARE_API_TOKEN` needs Pages, Workers Scripts, Workers Routes, R2, DNS, Account Settings (Read + Edit), Zone Settings Edit, **Cache Rules Edit**, Account Rulesets Edit, and Account Filter Lists Edit (catalog Cache Rule). Full list: [docs/cloudflare-secrets.md](../../docs/cloudflare-secrets.md).

## Stack config

`Pulumi.prod.yaml` is **gitignored**. The account id, zone id, catalog bucket, and catalog domain are committed in `hosting.yaml`. CI sets the API token from the `CLOUDFLARE_API_TOKEN` secret on each run.

## Related files

| Path                                              | Purpose                                                                           |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `wrangler.toml`                                   | Pages project name + output directory                                             |
| `app/packages/canvas/public/_redirects`           | www→apex, asset 404s, `/index.html` 200 (Pages default SPA has no `404.html`)     |
| `.github/workflows/pulumi-cloudflare.yml`         | Thin caller → edge-dns reusable workflow                                          |
| `.github/workflows/ci.yml`                        | Build + Pages deploy + collab Worker deploy; manual `workflow_dispatch` on `main` |
| `.github/workflows/publish-catalog-fragment.yml`  | Shared job: credentials, optional scan, publish-fragment, compose, prune         |
| `.github/workflows/publish-blueprint-catalog.yml` | Caller: scan → fragment → compose `estates/samples/` (product `archlens`)         |
| `.github/workflows/publish-demo-catalog.yml`      | Caller: matrix demos → fragment; one final compose `estates/samples/`             |
| `.github/workflows/publish-samples.yml`           | Caller: `samples/` → fragment → compose `estates/samples/`                        |
| `.github/workflows/compose-catalog.yml`           | Caller: hourly safety-net compose for `estates/samples/`                          |
| `.github/actions/setup-archlens-cli`              | Install CLI from GitHub Releases for catalog workflows                            |

Workflow index (all triggers): [docs/guide/ci-workflows.md](../../docs/guide/ci-workflows.md).

| `Pulumi.prod.yaml.example` | Committed stack defaults (local `Pulumi.prod.yaml` is gitignored) |
| `bin/setup-r2-catalog.sh` | Catalog publish credentials, after `setup-cloudflare-hosting` |
