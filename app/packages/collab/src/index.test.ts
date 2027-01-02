import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { COLLAB_MSG_AWARENESS, COLLAB_MSG_UPDATE, encodeCollabFrame } from './frames';
import {
  CollabRoom,
  MAX_AUTH_FAILURES,
  STORAGE_PUT_BATCH_SIZE,
  YDOC_CHUNK_BYTES,
  type Env,
} from './index';
import worker from './index';

class FakeStorage {
  readonly data = new Map<string, unknown>();
  readonly putBatchSizes: number[] = [];

  async get<T = unknown>(key: string): Promise<T | undefined> {
    return this.data.get(key) as T | undefined;
  }

  async put(keyOrEntries: string | Record<string, unknown>, value?: unknown): Promise<void> {
    if (typeof keyOrEntries === 'string') {
      if (value instanceof ArrayBuffer && value.byteLength > 128 * 1024) {
        throw new RangeError('Value exceeds 128 KiB Durable Object KV limit');
      }
      this.data.set(keyOrEntries, value);
      return;
    }
    const entries = Object.entries(keyOrEntries);
    this.putBatchSizes.push(entries.length);
    if (entries.length > STORAGE_PUT_BATCH_SIZE) {
      throw new RangeError(`Batch size ${entries.length} exceeds ${STORAGE_PUT_BATCH_SIZE} keys`);
    }
    for (const [k, v] of entries) {
      if (v instanceof ArrayBuffer && v.byteLength > 128 * 1024) {
        throw new RangeError(`Key ${k} exceeds 128 KiB Durable Object KV limit`);
      }
      this.data.set(k, v);
    }
  }

  async delete(keyOrKeys: string | string[]): Promise<boolean> {
    const keys = Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys];
    for (const k of keys) {
      this.data.delete(k);
    }
    return true;
  }

  async setAlarm(): Promise<void> {}
  async deleteAlarm(): Promise<void> {}
}

function createFakeSocket() {
  let attachment: unknown = null;
  const sent: Array<string | ArrayBuffer | Uint8Array> = [];
  const close = vi.fn();
  const ws = {
    send: (msg: string | ArrayBuffer | Uint8Array) => {
      sent.push(msg);
    },
    close,
    serializeAttachment: (value: unknown) => {
      attachment = value;
    },
    deserializeAttachment: () => attachment,
  } as unknown as WebSocket;
  return { ws, sent, close };
}

function createHarness() {
  const storage = new FakeStorage();
  const sockets: WebSocket[] = [];
  const state = {
    storage,
    getWebSockets: () => sockets,
    acceptWebSocket: (ws: WebSocket) => {
      sockets.push(ws);
    },
  } as unknown as DurableObjectState;
  const env = {} as Env;
  return {
    storage,
    sockets,
    state,
    createRoom: () => new CollabRoom(state, env),
  };
}

describe('CollabRoom', () => {
  it('chunks Y.Doc updates exceeding 128 KiB across multiple KV keys and reloads cleanly', async () => {
    const harness = createHarness();
    const room1 = harness.createRoom();
    const host = createFakeSocket();
    harness.sockets.push(host.ws);

    await room1.webSocketMessage(
      host.ws,
      JSON.stringify({
        v: 1,
        op: 'claim',
        hostToken: 'host-token-123456',
        access: 'open',
      })
    );

    const largeDoc = new Y.Doc();
    largeDoc.getText('diagram').insert(0, 'x'.repeat(YDOC_CHUNK_BYTES * 3));
    const update = Y.encodeStateAsUpdate(largeDoc);
    expect(update.byteLength).toBeGreaterThan(128 * 1024);

    const frame = encodeCollabFrame(COLLAB_MSG_UPDATE, update);
    await room1.webSocketMessage(host.ws, frame.slice().buffer);

    expect(harness.storage.data.get('ydoc:chunks')).toBeGreaterThanOrEqual(3);
    expect(harness.storage.data.has('ydoc')).toBe(false);

    // Reload in a fresh CollabRoom instance sharing the same storage
    const room2 = harness.createRoom();
    const guest = createFakeSocket();
    harness.sockets.push(guest.ws);

    await room2.webSocketMessage(guest.ws, JSON.stringify({ v: 1, op: 'join' }));
    expect(guest.sent.length).toBeGreaterThanOrEqual(2);
  });

  it('ignores malformed binary Yjs update frames without crashing the room', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    harness.sockets.push(host.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({
        v: 1,
        op: 'claim',
        hostToken: 'host-token-123456',
        access: 'open',
      })
    );

    const malformed = new Uint8Array([COLLAB_MSG_UPDATE, 255, 255, 255, 128, 99]);
    await expect(room.webSocketMessage(host.ws, malformed.slice().buffer)).resolves.toBeUndefined();
  });

  it('purges stored ydoc chunks when the host ends the room', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    harness.sockets.push(host.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({
        v: 1,
        op: 'claim',
        hostToken: 'host-token-123456',
        access: 'open',
      })
    );

    const doc = new Y.Doc();
    doc.getText('diagram').insert(0, 'hello');
    const frame = encodeCollabFrame(COLLAB_MSG_UPDATE, Y.encodeStateAsUpdate(doc));
    await room.webSocketMessage(host.ws, frame.slice().buffer);
    expect(harness.storage.data.get('ydoc:chunks')).toBe(1);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({
        v: 1,
        op: 'end',
        hostToken: 'host-token-123456',
      })
    );

    expect(harness.storage.data.has('ydoc:chunks')).toBe(false);
    expect(harness.storage.data.has('ydoc:0')).toBe(false);
  });

  it('closes the socket after repeated failed secret attempts', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    const attacker = createFakeSocket();
    harness.sockets.push(host.ws, attacker.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({
        v: 1,
        op: 'claim',
        hostToken: 'host-token-123456',
        access: 'secret',
        secret: 'correct-horse-battery',
      })
    );

    for (let i = 0; i < MAX_AUTH_FAILURES; i++) {
      await room.webSocketMessage(
        attacker.ws,
        JSON.stringify({
          v: 1,
          op: 'join',
          secret: `wrong-attempt-${i}`,
        })
      );
    }

    expect(attacker.close).toHaveBeenCalledWith(1008, 'denied');
  });

  it('serializes concurrent loadDoc calls so only one Y.Doc is constructed', async () => {
    const harness = createHarness();
    const seeded = new Y.Doc();
    seeded.getText('diagram').insert(0, 'seeded');
    const encoded = Y.encodeStateAsUpdate(seeded);
    harness.storage.data.set('ydoc:chunks', 1);
    harness.storage.data.set(
      'ydoc:0',
      encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength)
    );

    let getCalls = 0;
    const origGet = harness.storage.get.bind(harness.storage);
    harness.storage.get = async <T = unknown>(key: string): Promise<T | undefined> => {
      if (key === 'ydoc:chunks') getCalls += 1;
      await Promise.resolve();
      return origGet<T>(key);
    };

    const room = harness.createRoom();
    const peerA = createFakeSocket();
    const peerB = createFakeSocket();
    harness.sockets.push(peerA.ws, peerB.ws);

    await Promise.all([
      room.webSocketMessage(
        peerA.ws,
        JSON.stringify({ v: 1, op: 'claim', hostToken: 'host-token-123456', access: 'open' })
      ),
      room.webSocketMessage(
        peerB.ws,
        JSON.stringify({ v: 1, op: 'join', hostToken: 'host-token-123456' })
      ),
    ]);

    expect(getCalls).toBe(1);
  });

  it('chunks storage.put batches to <= 128 keys when persisting large docs', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    harness.sockets.push(host.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({ v: 1, op: 'claim', hostToken: 'host-token-123456', access: 'open' })
    );

    const hugeDoc = new Y.Doc();
    const text = hugeDoc.getText('diagram');
    // Send multiple updates under MAX_COLLAB_FRAME_BYTES so the accumulated doc exceeds 128 chunks
    for (let i = 0; i < 18; i++) {
      const updateDoc = new Y.Doc();
      Y.applyUpdate(updateDoc, Y.encodeStateAsUpdate(hugeDoc));
      const chunk = String.fromCharCode(65 + (i % 26)).repeat(500_000);
      const before = Y.encodeStateVector(updateDoc);
      updateDoc.getText('diagram').insert(text.length, chunk);
      const delta = Y.encodeStateAsUpdate(updateDoc, before);
      Y.applyUpdate(hugeDoc, delta);
      await room.webSocketMessage(
        host.ws,
        encodeCollabFrame(COLLAB_MSG_UPDATE, delta).slice().buffer
      );
    }

    expect(harness.storage.data.get('ydoc:chunks')).toBeGreaterThan(128);
    expect(harness.storage.putBatchSizes.some(size => size === STORAGE_PUT_BATCH_SIZE)).toBe(true);
    expect(harness.storage.putBatchSizes.every(size => size <= STORAGE_PUT_BATCH_SIZE)).toBe(true);
  });

  it('continues broadcasting when a peer socket throws on send', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    const broken = createFakeSocket();
    const healthy = createFakeSocket();
    harness.sockets.push(host.ws, broken.ws, healthy.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({ v: 1, op: 'claim', hostToken: 'host-token-123456', access: 'open' })
    );
    await room.webSocketMessage(broken.ws, JSON.stringify({ v: 1, op: 'join' }));
    await room.webSocketMessage(healthy.ws, JSON.stringify({ v: 1, op: 'join' }));

    (broken.ws as unknown as { send: () => void }).send = () => {
      throw new Error('socket closed');
    };
    healthy.sent.length = 0;

    await expect(
      room.webSocketMessage(
        host.ws,
        encodeCollabFrame(COLLAB_MSG_AWARENESS, Uint8Array.from([1, 2, 3])).slice().buffer
      )
    ).resolves.toBeUndefined();
    expect(healthy.sent).toHaveLength(1);

    const doc = new Y.Doc();
    doc.getText('diagram').insert(0, 'ok');
    healthy.sent.length = 0;
    await expect(
      room.webSocketMessage(
        host.ws,
        encodeCollabFrame(COLLAB_MSG_UPDATE, Y.encodeStateAsUpdate(doc)).slice().buffer
      )
    ).resolves.toBeUndefined();
    expect(healthy.sent).toHaveLength(1);
  });

  it('rejects a websocket upgrade from a foreign Origin', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const response = await room.fetch(
      new Request('https://collab.archlens.dev/room/abcd1234', {
        headers: { Origin: 'https://evil.example', Upgrade: 'websocket' },
      })
    );
    expect(response.status).toBe(403);
  });

  it('returns 400 for malformed percent-encoded room paths', async () => {
    const response = await worker.fetch(
      new Request('https://collab.test/room/%E0%A4%A'),
      {} as Env
    );
    expect(response.status).toBe(400);
  });

  it('does not mutate in-memory doc or broadcast when persist fails', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    const guest = createFakeSocket();
    harness.sockets.push(host.ws, guest.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({ v: 1, op: 'claim', hostToken: 'host-token-123456', access: 'open' })
    );
    await room.webSocketMessage(guest.ws, JSON.stringify({ v: 1, op: 'join' }));
    guest.sent.length = 0;

    const origPut = harness.storage.put.bind(harness.storage);
    let failNextPut = true;
    harness.storage.put = async (keyOrEntries, value) => {
      if (failNextPut) {
        failNextPut = false;
        throw new Error('storage write failed');
      }
      return origPut(keyOrEntries, value);
    };

    const doc = new Y.Doc();
    doc.getText('diagram').insert(0, 'unpersisted');
    await expect(
      room.webSocketMessage(
        host.ws,
        encodeCollabFrame(COLLAB_MSG_UPDATE, Y.encodeStateAsUpdate(doc)).slice().buffer
      )
    ).rejects.toThrow('storage write failed');

    expect(guest.sent).toHaveLength(0);

    // A newly joining peer should still see an empty doc (no unpersisted update in snapshot)
    const lateGuest = createFakeSocket();
    harness.sockets.push(lateGuest.ws);
    await room.webSocketMessage(lateGuest.ws, JSON.stringify({ v: 1, op: 'join' }));
    const syncFrame = lateGuest.sent[1];
    expect(syncFrame).toBeInstanceOf(Uint8Array);
    const lateDoc = new Y.Doc();
    Y.applyUpdate(lateDoc, (syncFrame as Uint8Array).slice(1));
    expect(lateDoc.getText('diagram').toString()).toBe('');
  });

  it('swallows ws.send errors on control replies and snapshots', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    harness.sockets.push(host.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({ v: 1, op: 'claim', hostToken: 'host-token-123456', access: 'open' })
    );
    const doc = new Y.Doc();
    doc.getText('diagram').insert(0, 'hello');
    await room.webSocketMessage(
      host.ws,
      encodeCollabFrame(COLLAB_MSG_UPDATE, Y.encodeStateAsUpdate(doc)).slice().buffer
    );

    const flaky = createFakeSocket();
    (flaky.ws as unknown as { send: () => void }).send = () => {
      throw new Error('closed');
    };
    harness.sockets.push(flaky.ws);

    await expect(room.webSocketMessage(flaky.ws, 'not-json')).resolves.toBeUndefined();
    await expect(
      room.webSocketMessage(flaky.ws, JSON.stringify({ v: 1, op: 'join' }))
    ).resolves.toBeUndefined();
  });

  it('skips rewriting policy or syncing alarm when control actions are rejected', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    const guest = createFakeSocket();
    harness.sockets.push(host.ws, guest.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({
        v: 1,
        op: 'claim',
        hostToken: 'host-token-123456',
        access: 'secret',
        secret: 'correct-horse-battery',
      })
    );

    const putSpy = vi.spyOn(harness.storage, 'put');
    const deleteAlarmSpy = vi.spyOn(harness.storage, 'deleteAlarm');

    await room.webSocketMessage(
      guest.ws,
      JSON.stringify({ v: 1, op: 'join', secret: 'wrong-secret' })
    );
    await room.webSocketMessage(
      guest.ws,
      JSON.stringify({ v: 1, op: 'claim', hostToken: 'other-token-1234', access: 'open' })
    );

    expect(putSpy).not.toHaveBeenCalled();
    expect(deleteAlarmSpy).not.toHaveBeenCalled();
  });

  it('serializes persist and purgeDocStorage per room', async () => {
    const harness = createHarness();
    const room = harness.createRoom();
    const host = createFakeSocket();
    harness.sockets.push(host.ws);

    await room.webSocketMessage(
      host.ws,
      JSON.stringify({ v: 1, op: 'claim', hostToken: 'host-token-123456', access: 'open' })
    );

    const origPut = harness.storage.put.bind(harness.storage);
    harness.storage.put = async (keyOrEntries, value) => {
      await new Promise(resolve => setTimeout(resolve, 10));
      return origPut(keyOrEntries, value);
    };

    const doc = new Y.Doc();
    doc.getText('diagram').insert(0, 'concurrent');
    await Promise.all([
      room.webSocketMessage(
        host.ws,
        encodeCollabFrame(COLLAB_MSG_UPDATE, Y.encodeStateAsUpdate(doc)).slice().buffer
      ),
      room.webSocketMessage(
        host.ws,
        JSON.stringify({ v: 1, op: 'end', hostToken: 'host-token-123456' })
      ),
    ]);

    expect(harness.storage.data.has('ydoc:chunks')).toBe(false);
    expect(harness.storage.data.has('ydoc:0')).toBe(false);
  });
});
