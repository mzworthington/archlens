const ALLOWED_COLLAB_ORIGINS = new Set([
  'https://archlens.dev',
  'https://www.archlens.dev',
  'http://localhost:5173',
  'http://localhost:5188',
]);

export function isAllowedCollabOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  return ALLOWED_COLLAB_ORIGINS.has(origin);
}
