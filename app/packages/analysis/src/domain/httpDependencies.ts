import type { SystemDependency, SystemNode } from '@archlens/core';
import { EntityRef } from '@archlens/core';
import { isCSharpSourcePath } from './csharpGrouping';
import {
  componentMapKey,
  resolveContainerFromPath,
  type ResolveContainerOptions,
} from './containerGrouping';
import { resolveComponentIdentity } from './componentResolver';
import { componentEntityRef, pushUniqueDependency } from './modelExtractorHelpers';
import { isTypeScriptSourcePath } from './typescriptGrouping';
import type { ParsedSourceFile } from './types';

const OUTBOUND_HTTP_ID = 'outbound-http';
const HTTP_EDGE_DESCRIPTION = 'HTTP';

const TYPESCRIPT_HTTP_CALLEES = new Set([
  'fetch',
  'window.fetch',
  'global.fetch',
  'globalThis.fetch',
  'axios',
  'axios.request',
  'axios.get',
  'axios.post',
  'axios.put',
  'axios.patch',
  'axios.delete',
  'axios.head',
  'got',
  'got.get',
  'got.post',
  'got.put',
  'got.patch',
  'got.delete',
  'got.head',
  'ky',
  'ky.get',
  'ky.post',
  'ky.put',
  'ky.patch',
  'ky.delete',
  'ky.head',
  'ofetch',
  'http.get',
  'http.request',
  'https.get',
  'https.request',
]);

const TYPESCRIPT_HTTP_VERBS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'request']);

const CSHARP_HTTP_METHODS = new Set([
  'GetAsync',
  'PostAsync',
  'PutAsync',
  'PatchAsync',
  'DeleteAsync',
  'GetStringAsync',
  'GetStreamAsync',
  'GetByteArrayAsync',
  'GetFromJsonAsync',
  'PostAsJsonAsync',
  'PutAsJsonAsync',
  'PatchAsJsonAsync',
  'DeleteFromJsonAsync',
]);

function calleeMethod(call: string): string {
  const dot = call.lastIndexOf('.');
  return dot === -1 ? call : call.slice(dot + 1);
}

function calleeReceiver(call: string): string {
  const dot = call.lastIndexOf('.');
  return dot === -1 ? '' : call.slice(0, dot);
}

function isTypeScriptInstanceHttpCall(call: string): boolean {
  const method = calleeMethod(call);
  if (!TYPESCRIPT_HTTP_VERBS.has(method)) return false;
  const receiver = calleeReceiver(call).toLowerCase();
  return (
    receiver === 'http' ||
    receiver === 'https' ||
    receiver.endsWith('.http') ||
    receiver.endsWith('.https') ||
    receiver.endsWith('httpclient')
  );
}

function isCSharpHttpCall(call: string): boolean {
  const method = calleeMethod(call);
  if (CSHARP_HTTP_METHODS.has(method)) return true;
  if (method !== 'SendAsync' && method !== 'Send') return false;
  return calleeReceiver(call).toLowerCase().includes('http');
}

function isOutboundHttpCall(call: string): boolean {
  const trimmed = call.trim();
  if (trimmed.length === 0) return false;
  if (TYPESCRIPT_HTTP_CALLEES.has(trimmed)) return true;
  if (isTypeScriptInstanceHttpCall(trimmed)) return true;
  return isCSharpHttpCall(trimmed);
}

function isHttpSourcePath(relativePath: string): boolean {
  return isTypeScriptSourcePath(relativePath) || isCSharpSourcePath(relativePath);
}

function ensureHttpComponentNode(
  parentRef: string,
  containerId: string,
  componentNodesMap: Map<string, SystemNode>
): SystemNode {
  const mapKey = componentMapKey(containerId, OUTBOUND_HTTP_ID);
  const existing = componentNodesMap.get(mapKey);
  if (existing) return existing;

  const node: SystemNode = {
    entityRef: componentEntityRef(parentRef, containerId, OUTBOUND_HTTP_ID),
    type: 'rest-api',
    name: 'HTTP',
    external: true,
    isTest: false,
    properties: {
      containerId,
      technology: 'HTTP',
      protocol: 'http',
    },
  };
  componentNodesMap.set(mapKey, node);
  return node;
}

function ensureHttpContainerNode(
  parentRef: string,
  containerNodesMap: Map<string, SystemNode>
): SystemNode {
  const existing = containerNodesMap.get(OUTBOUND_HTTP_ID);
  if (existing) return existing;

  const node: SystemNode = {
    entityRef: EntityRef.child(parentRef, OUTBOUND_HTTP_ID),
    type: 'rest-api',
    name: 'HTTP',
    external: true,
    isTest: false,
    properties: {
      technology: 'HTTP',
      protocol: 'http',
    },
  };
  containerNodesMap.set(OUTBOUND_HTTP_ID, node);
  return node;
}

export function appendOutboundHttpDependencies(
  parentRef: string,
  sourceFiles: readonly ParsedSourceFile[],
  componentNodesMap: Map<string, SystemNode>,
  containerNodesMap: Map<string, SystemNode>,
  componentDependencies: SystemDependency[],
  containerDependencies: SystemDependency[],
  resolveOptions: ResolveContainerOptions
): void {
  for (const file of sourceFiles) {
    if (file.isTestFile || !isHttpSourcePath(file.relativePath)) continue;
    if (!file.callExpressions.some(isOutboundHttpCall)) continue;

    const identity = resolveComponentIdentity(file);
    if (!identity) continue;

    const { containerId } = resolveContainerFromPath(file.relativePath, resolveOptions);
    const fromComponent = componentNodesMap.get(componentMapKey(containerId, identity.componentId));
    if (!fromComponent) continue;

    const httpComponent = ensureHttpComponentNode(parentRef, containerId, componentNodesMap);
    if (fromComponent.entityRef !== httpComponent.entityRef) {
      pushUniqueDependency(componentDependencies, {
        from: fromComponent.entityRef,
        to: httpComponent.entityRef,
        type: 'direct-call',
        description: HTTP_EDGE_DESCRIPTION,
      });
    }

    const httpContainer = ensureHttpContainerNode(parentRef, containerNodesMap);
    const fromContainerRef = EntityRef.child(parentRef, containerId);
    if (fromContainerRef === httpContainer.entityRef) continue;

    pushUniqueDependency(containerDependencies, {
      from: fromContainerRef,
      to: httpContainer.entityRef,
      type: 'direct-call',
      description: HTTP_EDGE_DESCRIPTION,
    });
  }
}
