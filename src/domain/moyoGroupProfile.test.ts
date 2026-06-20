import { describe, expect, it } from 'vitest';
import { createMoyo, type Moyo, type PlaceMemory, type MemberPreference } from './moyo';
import {
  analyzeGroupProfile,
  detectGroupAnalysisText,
  detectTasteAwarePlaceText,
  formatGroupAnalysis
} from './moyoGroupProfile';

function moyoWith(placeMemories: PlaceMemory[], memberPreferences: MemberPreference[] = []): Moyo {
  return { ...createMoyo('room-1', '2026-06-20'), placeMemories, memberPreferences };
}

function visit(area: string, category: string, idx: number): PlaceMemory {
  return { id: `v${idx}`, name: `${area}-${idx}`, area, category, date: '2026-06-01' };
}

describe('analyzeGroupProfile', () => {
  it('단골(R) 카페러버(K) 조용(Q) 즉흥(F)을 누적 방문/취향으로 도출한다', () => {
    const moyo = moyoWith(
      [visit('성수', '카페', 1), visit('성수', '디저트', 2), visit('성수', '베이커리', 3), visit('강남', '한식', 4)],
      [{ member: '지현', tags: ['조용한 카페'] }, { member: '민수', tags: ['디저트 맛집'] }]
    );
    const profile = analyzeGroupProfile(moyo);

    expect(profile.visitCount).toBe(4);
    expect(profile.topAreas[0]).toEqual({ area: '성수', count: 3 });
    expect(profile.code).toBe('RKQF');
    expect(profile.typeName).toContain('성수');
    expect(profile.typeName).toContain('카페러버');
    expect(profile.tasteTags).toContain('조용한 곳');
    expect(profile.evidence.join(' ')).toContain('성수(3)');
  });

  it('지역이 다양하면 탐험(E), 미식이 많으면 미식가(G)로 판정한다', () => {
    const moyo = moyoWith([
      visit('성수', '고기', 1),
      visit('강남', '한식', 2),
      visit('홍대', '일식', 3),
      visit('이태원', '양식', 4)
    ]);
    const profile = analyzeGroupProfile(moyo);

    expect(profile.code[0]).toBe('E');
    expect(profile.code[1]).toBe('G');
    expect(profile.typeName).toContain('미식가');
  });

  it('단체/회식 취향이면 왁자(N)로 판정한다', () => {
    const moyo = moyoWith(
      [visit('강남', '고기', 1)],
      [{ member: '민수', tags: ['단체로 가기 좋은 곳', '회식'] }]
    );
    expect(analyzeGroupProfile(moyo).code[2]).toBe('N');
  });

  it('데이터가 없으면 빈약함을 그대로 드러낸다(지어내지 않음)', () => {
    const profile = analyzeGroupProfile(createMoyo('room-1', '2026-06-20'));
    expect(profile.visitCount).toBe(0);
    expect(profile.topAreas).toHaveLength(0);
    expect(profile.chemistry).toHaveLength(0);
    expect(profile.period).toBeNull();
  });

  it('방문 0건·취향만 있는 방은 단골/탐험을 단정하지 않고 "취향파"로 미리보기한다', () => {
    const moyo = moyoWith([], [{ member: '지현', tags: ['조용한 카페'] }]);
    const profile = analyzeGroupProfile(moyo);
    expect(profile.visitCount).toBe(0);
    expect(profile.typeName).toContain('취향파');
    expect(profile.typeName).not.toContain('단골형');
    expect(profile.code[0]).toBe('-'); // 탐험/단골 축은 미확정
    expect(profile.blurb).toContain('미리보기');
  });

  it('공통 취향을 가진 멤버 짝을 케미로 도출한다', () => {
    const moyo = moyoWith([], [
      { member: '지현', tags: ['조용한 카페', '디저트'] },
      { member: '민수', tags: ['조용한 곳', '디저트 맛집'] },
      { member: '철수', tags: ['단체로 가기 좋은 곳'] }
    ]);
    const profile = analyzeGroupProfile(moyo);
    expect(profile.chemistry.length).toBeGreaterThan(0);
    // 지현·민수는 조용한 곳·디저트를 공유 → 케미 짝
    const top = profile.chemistry[0];
    expect(top.members).toEqual(expect.arrayContaining(['지현', '민수']));
    expect(top.shared.length).toBeGreaterThanOrEqual(2);
  });

  it('결산 기간·멤버수·한줄정의를 채운다', () => {
    const moyo = moyoWith(
      [visit('성수', '카페', 1), visit('성수', '디저트', 2)],
      [{ member: '지현', tags: ['조용한 카페'] }]
    );
    const profile = analyzeGroupProfile(moyo);
    expect(profile.period).toEqual({ first: '2026-06-01', last: '2026-06-01' });
    expect(profile.memberCount).toBeGreaterThanOrEqual(1);
    expect(profile.oneLiner.length).toBeGreaterThan(0);
  });
});

describe('detectGroupAnalysisText', () => {
  it.each(['단톡방분석해줘', '우리단톡방mbti', '우리결산보여줘', '우리입맛어때', '단톡방유형알려줘'])(
    '"%s"는 단톡방 분석 의도로 인식한다',
    (text) => {
      expect(detectGroupAnalysisText(text.replace(/\s/gu, ''))).toBe(true);
    }
  );

  it('일반 맛집 호출은 분석 의도가 아니다', () => {
    expect(detectGroupAnalysisText('강남맛집추천해줘')).toBe(false);
  });
});

describe('detectTasteAwarePlaceText', () => {
  it('"우리가 좋아할 만한 맛집"은 취향 맞춤 추천이다', () => {
    expect(detectTasteAwarePlaceText('우리가좋아할만한맛집추천해줘')).toBe(true);
  });

  it('"우리 취향 카페"도 취향 맞춤이다', () => {
    expect(detectTasteAwarePlaceText('우리취향카페추천')).toBe(true);
  });

  it('그냥 "맛집 추천해줘"는 취향 맞춤이 아니다(일반 추천 유지)', () => {
    expect(detectTasteAwarePlaceText('강남맛집추천해줘')).toBe(false);
  });

  it('취향 단서만 있고 장소 단서가 없으면 발동하지 않는다', () => {
    expect(detectTasteAwarePlaceText('우리취향어때')).toBe(false);
  });
});

describe('formatGroupAnalysis', () => {
  it('유형명·코드·근거·반영 안내를 모두 담는다', () => {
    const moyo = moyoWith(
      [visit('성수', '카페', 1), visit('성수', '디저트', 2)],
      [{ member: '지현', tags: ['조용한 카페'] }]
    );
    const text = formatGroupAnalysis(analyzeGroupProfile(moyo));
    expect(text).toContain('우리 단톡방은');
    expect(text).toContain('RKQF');
    expect(text).toContain('자주 간 동네');
    expect(text).toContain('우리가 좋아할 만한');
  });

  it('데이터가 없으면 등록을 유도하는 안내를 보여준다', () => {
    const text = formatGroupAnalysis(analyzeGroupProfile(createMoyo('room-1', '2026-06-20')));
    expect(text).toContain('아직');
    expect(text).toContain('취향');
  });
});
