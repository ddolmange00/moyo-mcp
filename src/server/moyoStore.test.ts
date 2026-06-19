import { describe, expect, it } from 'vitest';
import { createMoyo, gainExperience } from '../domain/moyo';
import {
  InMemoryMoyoStore,
  createKeyValueMoyoStore,
  isMoyoSnapshot,
  parseMoyoSnapshot,
  type MoyoKeyValueClient
} from './moyoStore';

function fakeRedisClient(): MoyoKeyValueClient & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, value) {
      store.set(key, value);
      return 'OK';
    }
  };
}

describe('MoyoStore', () => {
  it('InMemoryMoyoStore round-trips a moyo by roomId', async () => {
    const store = new InMemoryMoyoStore();
    const moyo = gainExperience(createMoyo('room-1', '2026-06-19'), 'play');

    await store.save(moyo);
    const loaded = await store.load('room-1');

    expect(loaded).toEqual(moyo);
  });

  it('InMemoryMoyoStore returns null for an unknown room', async () => {
    const store = new InMemoryMoyoStore();
    expect(await store.load('missing')).toBeNull();
  });

  it('createKeyValueMoyoStore persists JSON under a namespaced key', async () => {
    const client = fakeRedisClient();
    const store = createKeyValueMoyoStore(client);
    const moyo = createMoyo('room-2', '2026-06-19');

    await store.save(moyo);

    expect(client.store.has('moyo:room-2')).toBe(true);
    expect(await store.load('room-2')).toEqual(moyo);
  });

  it('createKeyValueMoyoStore returns null for missing and corrupt values', async () => {
    const client = fakeRedisClient();
    const store = createKeyValueMoyoStore(client);

    expect(await store.load('nope')).toBeNull();

    client.store.set('moyo:broken', '{not valid json');
    expect(await store.load('broken')).toBeNull();
  });

  it('stays resilient when the backing client throws (no 500, degrades gracefully)', async () => {
    const failingClient = {
      async get(): Promise<string | null> {
        throw new Error('MemStore unreachable');
      },
      async set(): Promise<unknown> {
        throw new Error('MemStore unreachable');
      }
    };
    const store = createKeyValueMoyoStore(failingClient);

    await expect(store.load('room-x')).resolves.toBeNull();
    await expect(store.save(createMoyo('room-x', '2026-06-19'))).resolves.toBeUndefined();
  });

  it('parseMoyoSnapshot rejects snapshots whose roomId does not match', () => {
    const moyo = createMoyo('room-a', '2026-06-19');
    expect(parseMoyoSnapshot(JSON.stringify(moyo), 'room-b')).toBeNull();
    expect(parseMoyoSnapshot(JSON.stringify(moyo), 'room-a')).toEqual(moyo);
  });

  it('isMoyoSnapshot guards against partial objects', () => {
    expect(isMoyoSnapshot({ roomId: 'x', name: 'MOYO' }, 'x')).toBe(false);
    expect(isMoyoSnapshot(createMoyo('x', '2026-06-19'), 'x')).toBe(true);
  });
});
