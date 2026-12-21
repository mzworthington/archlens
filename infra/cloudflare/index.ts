import * as cloudflare from '@pulumi/cloudflare';
import * as pulumi from '@pulumi/pulumi';

const config = new pulumi.Config();
const accountId = config.require('accountId');
const zoneId = config.require('zoneId');
const pagesProjectName = config.require('pagesProjectName');
const apexDomain = config.require('apexDomain');
const wwwDomain = config.require('wwwDomain');
const catalogBucketName = config.require('catalogBucketName');
const catalogDomain = config.require('catalogDomain');
const docsMediaBucketName = config.get('docsMediaBucketName') ?? 'archlens-docs-media';
const docsMediaDomain = config.get('docsMediaDomain') ?? `media.${apexDomain}`;
const collabWorkerName = config.get('collabWorkerName') ?? 'archlens-collab';
const collabDomain = config.get('collabDomain') ?? `collab.${apexDomain}`;

const pagesProject = new cloudflare.PagesProject('archlens', {
  accountId,
  name: pagesProjectName,
  productionBranch: 'main',
});

const apexDns = new cloudflare.DnsRecord(
  'apex-pages',
  {
    zoneId,
    name: apexDomain,
    type: 'CNAME',
    content: pagesProject.subdomain,
    proxied: true,
    ttl: 1,
    comment: 'ArchLens Cloudflare Pages',
  },
  { deleteBeforeReplace: true }
);

const wwwDns = new cloudflare.DnsRecord(
  'www-pages',
  {
    zoneId,
    name: wwwDomain,
    type: 'CNAME',
    content: pagesProject.subdomain,
    proxied: true,
    ttl: 1,
    comment: 'ArchLens Cloudflare Pages',
  },
  { deleteBeforeReplace: true }
);

new cloudflare.PagesDomain(
  'apex',
  {
    accountId,
    projectName: pagesProject.name,
    name: apexDomain,
  },
  { dependsOn: [apexDns] }
);

new cloudflare.PagesDomain(
  'www',
  {
    accountId,
    projectName: pagesProject.name,
    name: wwwDomain,
  },
  { dependsOn: [wwwDns] }
);

const zone = cloudflare.getZoneOutput({ zoneId });

const webAnalytics = new cloudflare.WebAnalyticsSite('web-analytics', {
  accountId,
  zoneTag: zoneId,
  autoInstall: true,
  enabled: true,
});

new cloudflare.ObservatoryScheduledTest('observatory-apex', {
  zoneId,
  url: apexDomain,
});

const catalogBucket = new cloudflare.R2Bucket('blueprint-catalog', {
  accountId,
  name: catalogBucketName,
  location: 'enam',
});

const stack = pulumi.getStack();
const isLocalOrDev = stack === 'local' || stack === 'dev' || stack === 'development';
const corsOrigins = [
  `https://${apexDomain}`,
  `https://${wwwDomain}`,
  ...(isLocalOrDev ? ['http://localhost:5173', 'http://localhost:5188'] : []),
];

new cloudflare.R2BucketCors('blueprint-catalog-cors', {
  accountId,
  bucketName: catalogBucket.name,
  rules: [
    {
      allowed: {
        origins: corsOrigins,
        methods: ['GET', 'HEAD'],
        headers: ['*'],
      },
      id: 'archlens-canvas-read',
      maxAgeSeconds: 3600,
    },
  ],
});

const catalogCustomDomain = new cloudflare.R2CustomDomain('blueprint-catalog-domain', {
  accountId,
  bucketName: catalogBucket.name,
  domain: catalogDomain,
  zoneId,
  enabled: true,
});

/**
 * Cloudflare does not cache .json / .yaml by default (DYNAMIC). Mark the
 * blueprint catalog host eligible for cache so ADR-0010 snapshot objects
 * (and origin Cache-Control) can HIT at the edge. Override TTL on
 * /snapshots/ so existing objects without headers still cache until republish.
 */
new cloudflare.Ruleset('blueprint-catalog-cache', {
  zoneId,
  name: 'Blueprint catalog edge cache',
  description:
    'Eligible-for-cache for blueprints.* ADR-0010 snapshots (json/yaml) and short TTL for latest/',
  kind: 'zone',
  phase: 'http_request_cache_settings',
  rules: [
    {
      ref: 'catalog-snapshots-immutable',
      description: 'Cache immutable ADR-0010 snapshot objects (catalog.json + YAML)',
      expression: `(http.host eq "${catalogDomain}" and starts_with(http.request.uri.path, "/snapshots/"))`,
      action: 'set_cache_settings',
      actionParameters: {
        cache: true,
        edgeTtl: {
          mode: 'override_origin',
          default: 31536000,
        },
      },
      enabled: true,
    },
    {
      ref: 'catalog-latest-short',
      description: 'Short edge TTL for ADR-0010 latest/manifest.json pointer',
      expression: `(http.host eq "${catalogDomain}" and starts_with(http.request.uri.path, "/latest/"))`,
      action: 'set_cache_settings',
      actionParameters: {
        cache: true,
        edgeTtl: {
          mode: 'override_origin',
          default: 60,
        },
      },
      enabled: true,
    },
  ],
});

const docsMediaBucket = new cloudflare.R2Bucket('docs-media', {
  accountId,
  name: docsMediaBucketName,
  location: 'enam',
});

new cloudflare.R2BucketCors('docs-media-cors', {
  accountId,
  bucketName: docsMediaBucket.name,
  rules: [
    {
      allowed: {
        origins: corsOrigins,
        methods: ['GET', 'HEAD'],
        headers: ['*'],
      },
      id: 'archlens-docs-media-read',
      maxAgeSeconds: 3600,
    },
  ],
});

const docsMediaCustomDomain = new cloudflare.R2CustomDomain('docs-media-domain', {
  accountId,
  bucketName: docsMediaBucket.name,
  domain: docsMediaDomain,
  zoneId,
  enabled: true,
});

/**
 * Collab share-link rooms. Script + Durable Object ship via Wrangler
 * (`app/packages/collab`); this stack attaches the hostname. Cloudflare
 * creates DNS + cert. The Worker must already have a deployed version —
 * CI `deploy-collab` on main, or `pnpm --filter @archlens/collab run deploy`
 * before the first apply that creates WorkersCustomDomain.
 */
new cloudflare.WorkersCustomDomain('collab-domain', {
  accountId,
  zoneId,
  zoneName: zone.name,
  hostname: collabDomain,
  service: collabWorkerName,
});

export const pagesProjectNameOut = pagesProject.name;
export const pagesSubdomain = pagesProject.subdomain;
export const zoneName = zone.name;
export const webAnalyticsSiteTag = webAnalytics.siteTag;
export const webAnalyticsSiteToken = webAnalytics.siteToken;
export const blueprintCatalogBucketName = catalogBucket.name;
export const blueprintCatalogDomain = catalogCustomDomain.domain;
export const docsMediaBucketNameOut = docsMediaBucket.name;
export const docsMediaDomainOut = docsMediaCustomDomain.domain;
export const collabWorkerNameOut = collabWorkerName;
export const collabDomainOut = collabDomain;
