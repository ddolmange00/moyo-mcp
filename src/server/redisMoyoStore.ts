import Redis from 'ioredis';
import { InMemoryMoyoStore, createKeyValueMoyoStore, type MoyoStore } from './moyoStore.js';

/**
 * 환경에 맞는 MoyoStore를 만든다.
 * - `redisUrl`(카카오 클라우드 MemStore 등)이 있으면 Redis 영속 저장소.
 * - 없으면 프로세스 메모리 저장소(로컬/테스트/클라우드 미지원 fallback).
 *
 * MemStore는 TLS 시 `rediss://` 스킴을 쓰면 ioredis가 자동 처리한다.
 */
export function createMoyoStoreFromEnv(redisUrl: string | undefined): MoyoStore {
  if (!redisUrl) {
    return new InMemoryMoyoStore();
  }

  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true
  });

  // 연결 오류로 프로세스가 죽지 않게 한다. 저장소가 잠시 끊겨도 서버는 계속 응답해야 한다.
  client.on('error', (error: unknown) => {
    console.warn('[moyo-store] MemStore connection error:', error instanceof Error ? error.message : String(error));
  });

  return createKeyValueMoyoStore(client);
}
