import { describe, expect, it } from 'vitest';
import { createMoyo, talkToMoyo, type Moyo } from './moyo';
import {
  buildMemoryReferenceLine,
  detectMemoryMapText,
  detectRememberVisitText,
  findRelatedVisits,
  parsePlaceVisit,
  rememberPlaceVisit,
  summarizeMemoryMap
} from './moyoMemory';

const today = '2026-08-12';

describe('parsePlaceVisit', () => {
  it('extracts name, area, and category from a casual report', () => {
    const visit = parsePlaceVisit('모요야 우리 어제 성수 블루보틀 카페 갔었어', today);
    expect(visit.name).toContain('성수');
    expect(visit.name).toContain('블루보틀');
    expect(visit.area).toBe('성수');
    expect(visit.category).toBe('카페');
    expect(visit.date).toBe(today);
  });

  it('parses an explicit visit date', () => {
    const visit = parsePlaceVisit('모요야 우리 8월 3일에 강남 맛집 다녀왔어', today);
    expect(visit.area).toBe('강남');
    expect(visit.category).toBe('맛집');
    expect(visit.date).toBe('2026-08-03');
  });
});

describe('intent detection', () => {
  it('detects visit reports but not future recommendation requests', () => {
    expect(detectRememberVisitText('우리어제성수카페갔었어')).toBe(true);
    expect(detectMemoryMapText('우리추억지도보여줘')).toBe(true);
  });

  it('routes a visit report to remember_visit and stores it', () => {
    const result = talkToMoyo(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 우리 어제 성수 블루보틀 카페 갔었어',
      today
    });
    expect(result.intent).toBe('remember_visit');
    expect(result.updatedMoyo.placeMemories).toHaveLength(1);
    expect(result.updatedMoyo.placeMemories?.[0].area).toBe('성수');
  });

  it('does not mistake a recommendation request for a visit report', () => {
    const result = talkToMoyo(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 성수 갈만한 카페 추천해줘',
      today
    });
    expect(result.intent).not.toBe('remember_visit');
  });

  it('treats "X 먹었어" with a place/category signal as a visit report', () => {
    expect(detectRememberVisitText('우리그제강남소문난집한식먹었어')).toBe(true);
    const result = talkToMoyo(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 우리 그제 강남 소문난집 한식 먹었어',
      today
    });
    expect(result.intent).toBe('remember_visit');
    expect(result.updatedMoyo.placeMemories?.[0].area).toBe('강남');
    expect(result.updatedMoyo.placeMemories?.[0].category).toBe('맛집');
  });

  it('does NOT treat a bare "밥 먹었어" (no place signal) as a visit report', () => {
    expect(detectRememberVisitText('밥먹었어')).toBe(false);
  });

  it('rolls a "12월 31일 갔었어" reported in January back to the previous year (no future visits)', () => {
    const visit = parsePlaceVisit('모요야 우리 12월 31일에 성수 어니언 갔었어', '2026-01-05');
    expect(visit.date).toBe('2025-12-31');
  });

  it('ignores an impossible date (2월 30일) and falls back to today', () => {
    const visit = parsePlaceVisit('모요야 우리 2월 30일에 강남 갔었어', '2026-06-21');
    expect(visit.date).toBe('2026-06-21');
  });
});

describe('memory-aware recommendation', () => {
  function moyoWithVisits(): Moyo {
    const base = createMoyo('room-1', '2026-08-01');
    return rememberPlaceVisit(base, parsePlaceVisit('우리 성수 어니언 카페 갔었어', '2026-08-01'));
  }

  it('finds visits related to a recommendation location', () => {
    const related = findRelatedVisits(moyoWithVisits(), '성수');
    expect(related).toHaveLength(1);
  });

  it('builds a memory reference line only when there is shared history', () => {
    const moyo = moyoWithVisits();
    expect(buildMemoryReferenceLine(moyo, '성수')).toContain('🧭');
    expect(buildMemoryReferenceLine(moyo, '부산')).toBeNull();
  });
});

describe('confirm_place (추천 → 추억 저장 루프)', () => {
  it('saves a chosen recommended place as a memory and grows', () => {
    const result = talkToMoyo(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 1번으로 하자',
      today,
      previousCards: [{ title: '메가커피 성수역점', subtitle: '성수동', meta: '290m · 음식점 > 카페' }],
      previousPlaceQuery: { detectedLocation: '성수', categoryLabel: '카페' }
    });

    expect(result.intent).toBe('confirm_place');
    expect(result.bubbleText).toContain('정했어요');
    expect(result.updatedMoyo.placeMemories?.[0]).toMatchObject({ name: '메가커피 성수역점', area: '성수', category: '카페' });
    expect(result.xpDelta).toBeGreaterThan(0);
  });

  it('asks for a recommendation first when there is nothing to confirm', () => {
    const result = talkToMoyo(createMoyo('room-1', '2026-08-01'), { roomId: 'room-1', userText: '모요야 거기로 하자', today });
    expect(result.intent).toBe('confirm_place');
    expect(result.bubbleText).toContain('아직 고를 추천이 없어요');
  });
});

describe('summarizeMemoryMap', () => {
  it('guides the user when empty', () => {
    expect(summarizeMemoryMap(createMoyo('room-1', '2026-08-01'))).toContain('아직');
  });

  it('counts and lists recent visits', () => {
    const moyo = rememberPlaceVisit(createMoyo('room-1', '2026-08-01'), parsePlaceVisit('우리 강남 맛집 갔었어', today));
    const summary = summarizeMemoryMap(moyo);
    expect(summary).toContain('1곳');
    expect(summary).toContain('강남');
  });
});
