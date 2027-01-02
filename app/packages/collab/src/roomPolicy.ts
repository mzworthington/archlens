export const COLLAB_SECRET_MIN_LENGTH = 8;

export type RoomAccess = 'open' | 'secret' | 'ended';

export type RoomPolicy = {
  access: 'open' | 'secret' | 'ended';
  secretHash: string | null;
  hostTokenHash: string;
  expiresAtMs: number | null;
};

export type ClaimInput = {
  hostToken: string;
  access: 'open' | 'secret';
  secret?: string;
  expiresAtMs?: number | null;
};

export type AdmitInput = {
  secret?: string;
  hostToken?: string;
};

export type ClaimResult =
  | { ok: true; policy: RoomPolicy }
  | {
      ok: false;
      reason: 'invalid-secret' | 'already-claimed' | 'invalid-token' | 'invalid-expiry';
    };

export type AdmitResult =
  | { ok: true; access: 'open' | 'secret' }
  | { ok: false; reason: 'need-secret' | 'denied' | 'ended' | 'unclaimed' };

export type EndResult = { ok: true; policy: RoomPolicy } | { ok: false; reason: 'denied' };

export function parseStoredPolicy(value: unknown): RoomPolicy | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (record.access !== 'open' && record.access !== 'secret' && record.access !== 'ended') {
    return null;
  }
  if (typeof record.hostTokenHash !== 'string') return null;
  if (record.secretHash !== null && typeof record.secretHash !== 'string') return null;
  if (record.expiresAtMs !== null && typeof record.expiresAtMs !== 'number') return null;
  return {
    access: record.access,
    secretHash: record.secretHash,
    hostTokenHash: record.hostTokenHash,
    expiresAtMs: record.expiresAtMs,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

const SECRET_KDF_ID = 'pbkdf2';
const SECRET_KDF_ITERATIONS = 100_000;
const SECRET_KDF_SALT_BYTES = 16;

async function pbkdf2Hex(secret: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

async function hashRoomSecret(secret: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SECRET_KDF_SALT_BYTES));
  const hash = await pbkdf2Hex(secret, salt, SECRET_KDF_ITERATIONS);
  return `${SECRET_KDF_ID}$${SECRET_KDF_ITERATIONS}$${bytesToHex(salt)}$${hash}`;
}

async function verifyRoomSecret(secret: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts[0] === SECRET_KDF_ID && parts.length === 4) {
    const iterations = Number(parts[1]);
    const saltHex = parts[2] ?? '';
    const hash = parts[3] ?? '';
    if (
      !Number.isFinite(iterations) ||
      iterations < 1 ||
      saltHex.length === 0 ||
      hash.length === 0
    ) {
      return false;
    }
    const expected = await pbkdf2Hex(secret, hexToBytes(saltHex), iterations);
    return digestEquals(hash, expected);
  }
  return digestEquals(stored, await sha256Hex(secret));
}

/** Constant-time compare for equal-length hex digests. */
export function digestEquals(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) {
    mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return mismatch === 0;
}

export function effectiveAccess(policy: RoomPolicy, nowMs: number): RoomAccess {
  if (policy.access === 'ended') return 'ended';
  if (policy.expiresAtMs != null && nowMs >= policy.expiresAtMs) return 'ended';
  return policy.access;
}

/** Persistable ended policy when the clock has passed expiry. Null if still live or already ended. */
export function expirePolicyIfDue(policy: RoomPolicy, nowMs: number): RoomPolicy | null {
  if (policy.access === 'ended') return null;
  if (effectiveAccess(policy, nowMs) !== 'ended') return null;
  return { ...policy, access: 'ended', expiresAtMs: null };
}

function normalizeSecret(secret: string | undefined): string | null {
  const trimmed = secret?.trim() ?? '';
  if (trimmed.length < COLLAB_SECRET_MIN_LENGTH) return null;
  return trimmed;
}

function normalizeToken(token: string | undefined): string | null {
  const trimmed = token?.trim() ?? '';
  return trimmed.length >= 8 ? trimmed : null;
}

export async function applyClaim(
  current: RoomPolicy | null,
  input: ClaimInput,
  nowMs = Date.now()
): Promise<ClaimResult> {
  const hostToken = normalizeToken(input.hostToken);
  if (!hostToken) return { ok: false, reason: 'invalid-token' };
  if (current) return { ok: false, reason: 'already-claimed' };
  if (
    input.expiresAtMs !== undefined &&
    input.expiresAtMs !== null &&
    (typeof input.expiresAtMs !== 'number' ||
      !Number.isFinite(input.expiresAtMs) ||
      input.expiresAtMs <= nowMs)
  ) {
    return { ok: false, reason: 'invalid-expiry' };
  }

  if (input.access === 'secret') {
    const secret = normalizeSecret(input.secret);
    if (!secret) return { ok: false, reason: 'invalid-secret' };
    return {
      ok: true,
      policy: {
        access: 'secret',
        secretHash: await hashRoomSecret(secret),
        hostTokenHash: await sha256Hex(hostToken),
        expiresAtMs: input.expiresAtMs ?? null,
      },
    };
  }

  return {
    ok: true,
    policy: {
      access: 'open',
      secretHash: null,
      hostTokenHash: await sha256Hex(hostToken),
      expiresAtMs: input.expiresAtMs ?? null,
    },
  };
}

export async function admitClient(
  current: RoomPolicy | null,
  input: AdmitInput,
  nowMs: number
): Promise<AdmitResult> {
  if (!current) return { ok: false, reason: 'unclaimed' };
  const access = effectiveAccess(current, nowMs);
  if (access === 'ended') return { ok: false, reason: 'ended' };

  const hostToken = normalizeToken(input.hostToken);
  if (hostToken && digestEquals(current.hostTokenHash, await sha256Hex(hostToken))) {
    return { ok: true, access };
  }

  if (access === 'open') return { ok: true, access: 'open' };

  const secret = normalizeSecret(input.secret);
  if (!secret) return { ok: false, reason: 'need-secret' };
  if (!current.secretHash || !(await verifyRoomSecret(secret, current.secretHash))) {
    return { ok: false, reason: 'denied' };
  }
  return { ok: true, access: 'secret' };
}

export async function applyEnd(current: RoomPolicy | null, hostToken: string): Promise<EndResult> {
  if (!current) return { ok: false, reason: 'denied' };
  const token = normalizeToken(hostToken);
  if (!token || !digestEquals(current.hostTokenHash, await sha256Hex(token))) {
    return { ok: false, reason: 'denied' };
  }
  return { ok: true, policy: { ...current, access: 'ended', expiresAtMs: null } };
}
