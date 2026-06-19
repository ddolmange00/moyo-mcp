import { type Moyo } from '../domain/moyo.js';

/**
 * MOYO 영속 저장소. roomId를 키로 모요의 성장 상태(레벨/XP/스탯/추억/생일)를
 * 호출 간에 보존한다. MCP `talk_to_moyo`가 매 호출 새 모요를 만들던 버그를 막는
 * P0 기반 레이어다.
 */
export interface MoyoStore {
  load(roomId: string): Promise<Moyo | null>;
  save(moyo: Moyo): Promise<void>;
}

/**
 * 카카오 클라우드 MemStore(Redis 호환) 또는 ioredis 인스턴스가 만족하는 최소 인터페이스.
 * 이 좁은 계약 덕에 실제 Redis 없이도 가짜 클라이언트로 테스트할 수 있다.
 */
export interface MoyoKeyValueClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
}

const keyPrefix = 'moyo:';

function storeKey(roomId: string): string {
  return `${keyPrefix}${roomId}`;
}

/** 프로세스 메모리 저장소. Redis 미설정 시 기본값이며 상시구동 VM 한 프로세스 안에서는 유지된다. */
export class InMemoryMoyoStore implements MoyoStore {
  private readonly rooms = new Map<string, Moyo>();

  async load(roomId: string): Promise<Moyo | null> {
    return this.rooms.get(roomId) ?? null;
  }

  async save(moyo: Moyo): Promise<void> {
    this.rooms.set(moyo.roomId, moyo);
  }
}

/**
 * MemStore/Redis 같은 키-값 클라이언트를 MoyoStore로 감싼다.
 * 회복탄력성: 저장소 일시 장애(연결 끊김 등)에도 도구 호출이 500으로 죽지 않도록
 * load 실패는 "기억 없음(null)"으로, save 실패는 경고 로그 후 무시한다.
 * 모요가 잠깐 기억을 못 떠올릴지언정 대화 자체는 계속된다 — 안정성 우선.
 */
export function createKeyValueMoyoStore(client: MoyoKeyValueClient): MoyoStore {
  return {
    async load(roomId: string): Promise<Moyo | null> {
      let raw: string | null;
      try {
        raw = await client.get(storeKey(roomId));
      } catch (error) {
        console.warn(`[moyo-store] load failed for ${roomId}, serving as fresh:`, errorMessage(error));
        return null;
      }
      if (!raw) {
        return null;
      }
      return parseMoyoSnapshot(raw, roomId);
    },
    async save(moyo: Moyo): Promise<void> {
      try {
        await client.set(storeKey(moyo.roomId), JSON.stringify(moyo));
      } catch (error) {
        console.warn(`[moyo-store] save failed for ${moyo.roomId}, continuing:`, errorMessage(error));
      }
    }
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 저장된 JSON 문자열을 Moyo로 복원한다. 손상/형식 불일치/roomId 불일치면 null. */
export function parseMoyoSnapshot(raw: string, roomId: string): Moyo | null {
  try {
    const value: unknown = JSON.parse(raw);
    return isMoyoSnapshot(value, roomId) ? value : null;
  } catch {
    return null;
  }
}

/** Moyo 형태 검증. 신뢰할 수 없는 저장 데이터를 그대로 쓰지 않도록 막는다. */
export function isMoyoSnapshot(value: unknown, roomId: string): value is Moyo {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<Moyo>;
  return candidate.roomId === roomId
    && candidate.name === 'MOYO'
    && typeof candidate.level === 'number'
    && typeof candidate.experience === 'number'
    && typeof candidate.hunger === 'number'
    && typeof candidate.thirst === 'number'
    && typeof candidate.happiness === 'number'
    && typeof candidate.cleanliness === 'number'
    && typeof candidate.energy === 'number'
    && typeof candidate.createdAt === 'string'
    && Array.isArray(candidate.memories)
    && Array.isArray(candidate.birthdays)
    && typeof candidate.dailyActions === 'object';
}
