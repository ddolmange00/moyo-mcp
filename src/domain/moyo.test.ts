import { describe, expect, it } from 'vitest';
import {
  addBirthday,
  addEvent,
  applyRoomTimePassage,
  askMemory,
  createMoyo,
  equipDecoration,
  gainExperience,
  getCelebrations,
  performCareAction
} from './moyo';
import { talkToMoyo, type Moyo } from './moyo';

describe('MOYO domain', () => {
  it('creates one default MOYO for a group room', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    expect(moyo).toMatchObject({
      roomId: 'room-1',
      name: 'MOYO',
      level: 1,
      experience: 0,
      hunger: 100,
      happiness: 100,
      cleanliness: 100,
      createdAt: '2026-08-01'
    });
  });

  it('adds MVP experience amounts and calculates one level per 100 XP', () => {
    let moyo = createMoyo('room-1', '2026-08-01');

    moyo = gainExperience(moyo, 'chat');
    moyo = gainExperience(moyo, 'photo');
    moyo = gainExperience(moyo, 'event');
    moyo = gainExperience(moyo, 'birthday');
    moyo = gainExperience(moyo, 'play');
    moyo = gainExperience(moyo, 'play');
    moyo = gainExperience(moyo, 'play');
    moyo = gainExperience(moyo, 'play');

    expect(moyo.experience).toBe(116);
    expect(moyo.level).toBe(2);
    expect(moyo.stage).toBe('새싹 모요');
  });

  it('applies each care action once per day and blocks duplicate daily use', () => {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = { ...moyo, hunger: 45, happiness: 40, cleanliness: 50 };

    const fed = performCareAction(moyo, 'feed', '2026-08-02');
    const duplicate = performCareAction(fed.moyo, 'feed', '2026-08-02');
    const walked = performCareAction(fed.moyo, 'walk', '2026-08-02');
    const washed = performCareAction(walked.moyo, 'wash', '2026-08-02');

    expect(fed.allowed).toBe(true);
    expect(fed.moyo.hunger).toBe(75);
    expect(fed.moyo.experience).toBe(10);
    expect(duplicate.allowed).toBe(false);
    expect(duplicate.moyo).toEqual(fed.moyo);
    expect(walked.moyo.happiness).toBe(60);
    expect(washed.moyo.cleanliness).toBe(80);
  });

  it('supports water, pet, and sleep care actions for chat-driven care', () => {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = { ...moyo, thirst: 35, happiness: 50, energy: 25 };

    const watered = performCareAction(moyo, 'water', '2026-08-02');
    const petted = performCareAction(watered.moyo, 'pet', '2026-08-02');
    const slept = performCareAction(petted.moyo, 'sleep', '2026-08-02');

    expect(watered.moyo.thirst).toBe(70);
    expect(petted.moyo.happiness).toBe(65);
    expect(slept.moyo.energy).toBe(75);
    expect(slept.moyo.experience).toBe(25);
  });

  it('decays room condition over passed days so MOYO needs care again', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = applyRoomTimePassage(moyo, '2026-08-04');

    expect(result.daysPassed).toBe(3);
    expect(result.moyo.hunger).toBe(76);
    expect(result.moyo.thirst).toBe(70);
    expect(result.moyo.cleanliness).toBe(79);
    expect(result.moyo.energy).toBe(82);
    expect(result.moyo.happiness).toBe(91);
    expect(result.moodText).toContain('목이 말라요');
    expect(result.moodText).toContain('밥도 조금 생각나요');
  });

  it('does not decay room condition twice on the same condition date', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const first = applyRoomTimePassage(moyo, '2026-08-04');
    const second = applyRoomTimePassage(first.moyo, '2026-08-04');

    expect(first.daysPassed).toBe(3);
    expect(second.daysPassed).toBe(0);
    expect(second.moyo.hunger).toBe(first.moyo.hunger);
    expect(second.moyo.thirst).toBe(first.moyo.thirst);
    expect(second.moyo.cleanliness).toBe(first.moyo.cleanliness);
    expect(second.moyo.energy).toBe(first.moyo.energy);
    expect(second.moyo.lastConditionDate).toBe('2026-08-04');
  });

  it('stores memories and answers a natural-language memory question', () => {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = addEvent(moyo, {
      id: 'busan-2026',
      title: '부산 여행',
      date: '2026-08-12',
      type: 'trip',
      participants: 8,
      photoCount: 42
    });

    const answer = askMemory(moyo, '우리 첫 여행 언제였어?');

    expect(answer).toContain('2026.08.12');
    expect(answer).toContain('부산 여행');
  });

  it('recalls from remembered place visits, not only events (regression: 추억 회상)', () => {
    const moyo = {
      ...createMoyo('room-1', '2026-08-01'),
      placeMemories: [
        { id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-08-10' },
        { id: 'v2', name: '광안리', area: '부산', category: '여행', date: '2026-08-05' }
      ]
    };

    expect(askMemory(moyo, '우리 첫 여행 언제였어?')).toContain('광안리');
    expect(askMemory(moyo, '우리 마지막으로 어디 갔었지?')).toContain('어니언');
  });

  it('stores birthday registration as a remembered event without adding event XP', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const updated = addBirthday(moyo, { id: 'minsu', name: '민수', date: '2026-08-12' });

    expect(updated.experience).toBe(20);
    expect(updated.birthdays).toContainEqual({ id: 'minsu', name: '민수', date: '2026-08-12' });
    expect(updated.memories).toContainEqual({
      id: 'birthday-minsu',
      title: '민수 생일',
      date: '2026-08-12',
      type: 'birthday',
      participants: 1,
      photoCount: 0
    });
  });

  it('generates birthday, room creation, and event anniversary celebration messages', () => {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = addBirthday(moyo, { id: 'minsu', name: '민수', date: '2026-08-12' });
    moyo = addEvent(moyo, {
      id: 'busan-2026',
      title: '부산 여행',
      date: '2026-08-12',
      type: 'trip',
      participants: 8,
      photoCount: 42
    });

    const messages = getCelebrations(moyo, '2027-08-12');

    expect(messages).toContain('오늘은 민수님의 생일이에요.');
    expect(messages).toContain('부산 여행 1주년이에요. 모요가 그날의 추억을 기억하고 있어요.');
  });

  it('equips only the three MVP decorations', () => {
    let moyo = createMoyo('room-1', '2026-08-01');

    moyo = equipDecoration(moyo, 'ribbon');

    expect(moyo.equippedDecoration).toBe('ribbon');
    expect(() => equipDecoration(moyo, 'crown' as never)).toThrow('MVP decoration only');
  });

  it('routes place recommendation chats and rewards base plus place XP', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 강남 근처 맛집 추천해줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.xpDelta).toBe(6);
    expect(result.updatedMoyo.experience).toBe(6);
    expect(result.bubbleText).toContain('추천 장소');
    expect(result.cards?.[0].title).toBe('강남역 말랑식당');
  });

  it('routes building lookups as place searches instead of water care', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 성수동 디올 건물 찾아줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.xpDelta).toBe(6);
    expect(result.bubbleText).not.toContain('물 주기 완료');
  });

  it('routes nearby meal searches as place searches instead of feed care', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 정자역 근처 밥 동선 좋은거 찾아줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.xpDelta).toBe(6);
    expect(result.bubbleText).toContain('추천 장소');
    expect(result.bubbleText).not.toContain('밥 주기 완료');
  });

  it('routes date-qualified cafe searches as place searches instead of schedule drafts', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 오늘 정자역 근처 카페 추천해줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.bubbleText).toContain('추천 장소');
    expect(result.bubbleText).not.toContain('약속 초안');
  });

  it('routes birthday cake searches as place searches instead of birthday registration', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 민수 생일 케이크 살만한 빵집 찾아줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.bubbleText).toContain('추천 장소');
    expect(result.bubbleText).not.toContain('오늘은 민수님의 생일이에요');
  });

  it('routes common group-room errand and activity searches as place searches', () => {
    const moyo = createMoyo('room-1', '2026-08-01');
    const inputs = [
      '모요야 정자역 근처 술집 추천해줘',
      '모요야 정자역 근처 꽃집 찾아줘',
      '모요야 정자역 근처 약국 찾아줘',
      '모요야 정자역 근처 편의점 찾아줘',
      '모요야 정자역 근처 산책할 공원 추천해줘',
      '모요야 정자역 근처 전시 볼만한 곳 찾아줘',
      '모요야 정자역 근처 회식 장소 추천해줘'
    ];

    for (const userText of inputs) {
      const result = talkToMoyo(moyo, {
        roomId: 'room-1',
        userText,
        today: '2026-08-12'
      });

      expect(result.intent, userText).toBe('place_recommendation');
      expect(result.bubbleText, userText).toContain('추천 장소');
      expect(result.bubbleText, userText).not.toContain('약속 초안');
    }
  });

  it('routes themed exploration requests (회식·데이트·자전거·산책코스) to place recommendation', () => {
    const moyo = createMoyo('room-1', '2026-08-01');
    const themed = [
      '모요야 강남 회식 장소 추천해줘',
      '모요야 성수 데이트 코스 추천해줘',
      '모요야 여의도 자전거 코스 추천해줘',
      '모요야 남산 둘레길 산책코스 추천해줘'
    ];

    for (const userText of themed) {
      const result = talkToMoyo(moyo, { roomId: 'room-1', userText, today: '2026-08-12' });
      expect(result.intent, userText).toBe('place_recommendation');
    }

    // 펫 산책(care)은 그대로 유지돼야 한다.
    expect(talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 산책 가자', today: '2026-08-12' }).intent).toBe('care');
  });

  it('routes natural single-turn utterances to the right intent', () => {
    const moyo = createMoyo('room-1', '2026-08-01');
    const intentOf = (userText: string) => talkToMoyo(moyo, { roomId: 'room-1', userText, today: '2026-08-12' }).intent;

    expect(intentOf('모요야 강남역 스타벅스 어디있어')).toBe('place_recommendation');
    expect(intentOf('모요야 성수 어니언 어디야')).toBe('place_recommendation');
    expect(intentOf('모요야 강남 회의실 빌릴데')).toBe('place_recommendation');
    expect(intentOf('모요야 뭐 먹을지 모르겠어')).toBe('decision_help');
    expect(intentOf('모요야 안녕')).toBe('smalltalk');
    expect(intentOf('모요야 고마워')).toBe('smalltalk');
    expect(intentOf('모요야 강남에서 회의할 카페 추천')).toBe('place_recommendation');
  });

  it('keeps care and customization distinct from similarly worded place searches', () => {
    const moyo = createMoyo('room-1', '2026-08-01');
    const careCases = [
      '모요야 산책 추천해줘',
      '모요야 밥 주는 시간 추천해줘'
    ];
    const placeCases = [
      '모요야 성수 안경점 추천해줘',
      '모요야 홍대 선물 살만한 곳 찾아줘',
      '모요야 빈티지 스타일 카페 추천해줘'
    ];

    for (const userText of careCases) {
      const result = talkToMoyo(moyo, { roomId: 'room-1', userText, today: '2026-08-12' });

      expect(result.intent, userText).toBe('care');
      expect(result.bubbleText, userText).toContain('완료');
    }

    for (const userText of placeCases) {
      const result = talkToMoyo(moyo, { roomId: 'room-1', userText, today: '2026-08-12' });

      expect(result.intent, userText).toBe('place_recommendation');
      expect(result.bubbleText, userText).toContain('추천 장소');
    }

    const customization = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 안경 쓰고 후드티 입은 스타일로 꾸며줘',
      today: '2026-08-12'
    });
    expect(customization.intent).toBe('customization');
  });

  it('routes mixed schedule, celebration, and travel wording to places when the user asks for venues', () => {
    const moyo = createMoyo('room-1', '2026-08-01');
    const cases = [
      '모요야 오늘 회식 장소 추천해줘',
      '모요야 다음주 MT 숙소 추천해줘',
      '모요야 토요일 홍대 카페에서 보자 자리 추천해줘',
      '모요야 내일 강남에서 점심 먹자 맛집 추천해줘',
      '모요야 민수 생일파티 할 식당 추천해줘',
      '모요야 지현이 합격 축하 회식 장소 추천해줘',
      '모요야 제주 1박2일 숙소 근처 맛집 추천해줘',
      '모요야 강릉 당일여행 갈만한 카페 추천해줘'
    ];

    for (const userText of cases) {
      const result = talkToMoyo(moyo, { roomId: 'room-1', userText, today: '2026-08-12' });

      expect(result.intent, userText).toBe('place_recommendation');
      expect(result.bubbleText, userText).toContain('추천 장소');
      expect(result.bubbleText, userText).not.toContain('약속 초안');
    }

    const itinerary = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 부산 당일 여행 코스 짜줘',
      today: '2026-08-12'
    });

    expect(itinerary.intent).toBe('travel_itinerary');
  });

  it('routes nearby theater requests as place searches', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 회기역 근처 극장 추천해줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.xpDelta).toBe(6);
    expect(result.bubbleText).toContain('추천 장소');
  });

  it('does not mistake cafe refinement text containing 다시 for a schedule draft', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 조용하고 콘센트 있는 카페 위주로 다시 찾아줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.bubbleText).toContain('추천 장소');
    expect(result.bubbleText).not.toContain('약속 초안');
  });

  it('routes midpoint recommendation chats with practical cards', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '강남이랑 홍대 중간에서 어디서 만나는게 좋을까?',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.bubbleText).toContain('합정');
    expect(result.cards).toHaveLength(3);
  });

  it('routes birthday, care, and memory recall chats', () => {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = addEvent(moyo, {
      id: 'busan-2026',
      title: '부산 여행',
      date: '2026-08-12',
      type: 'trip',
      participants: 8,
      photoCount: 42
    });

    const birthday = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 민수 생일 8월 12일로 기억해줘',
      today: '2026-08-12'
    });
    const fed = talkToMoyo(birthday.updatedMoyo, {
      roomId: 'room-1',
      userText: '밥 먹자',
      today: '2026-08-12'
    });
    const memory = talkToMoyo(fed.updatedMoyo, {
      roomId: 'room-1',
      userText: '우리 첫 여행 언제였어?',
      today: '2026-08-12'
    });

    expect(birthday.intent).toBe('birthday');
    expect(birthday.xpDelta).toBe(21);
    expect(fed.intent).toBe('care');
    expect(fed.xpDelta).toBe(11);
    expect(memory.intent).toBe('memory_recall');
    expect(memory.bubbleText).toContain('부산 여행');
  });

  it('turns group meetup messages into a schedule draft instead of a generic place search', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 토요일 저녁 정자역에서 영화 보고 밥 먹자',
      today: '2026-08-12',
      participants: ['민수', '지현', '대표님']
    });

    expect(result.intent).toBe('schedule');
    expect(result.xpDelta).toBe(11);
    expect(result.bubbleText).toContain('약속 초안');
    expect(result.bubbleText).toContain('토요일 저녁');
    expect(result.bubbleText).toContain('정자역');
    expect(result.bubbleText).toContain('영화');
    expect(result.bubbleText).toContain('밥');
    expect(result.bubbleText).toContain('참석자');
    expect(result.bubbleText).toContain('아직 미정');
    expect(result.bubbleText).toContain('투표 문안');
    expect(result.bubbleText).toContain('다음 행동');
  });

  it('celebrates birthdays directly in group chat without drafting three message options', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 민수 생일 8월 12일로 기억해줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('birthday');
    expect(result.xpDelta).toBe(21);
    expect(result.bubbleText).toContain('민수님');
    expect(result.bubbleText).toContain('생일');
    expect(result.bubbleText).toContain('모요가 기억하고 있었어요');
    expect(result.bubbleText).not.toContain('3안');
    expect(result.bubbleText).not.toContain('말풍선도 준비');
    expect(result.bubbleText).not.toContain('후보');
  });

  it('routes custom styling requests into a MOYO customization concept', () => {
    const moyo = createMoyo('room-1', '2026-08-01');

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 안경 쓰고 후드티 입은 스타일로 꾸며줘',
      today: '2026-08-12'
    });

    expect(result.intent).toBe('customization');
    expect(result.xpDelta).toBe(11);
    expect(result.updatedMoyo.customLook?.items).toEqual(['안경', '후드티']);
    expect(result.bubbleText).toContain('커스터마이징 시안');
    expect(result.bubbleText).toContain('안경');
    expect(result.bubbleText).toContain('후드티');
    expect(result.updatedMoyo.customLook?.imagePrompt).toContain('MOYO');
  });

  it('routes "단톡방 분석/MBTI" into a group_analysis built from registered visits', () => {
    const moyo: Moyo = {
      ...createMoyo('room-1', '2026-06-20'),
      placeMemories: [
        { id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-06-01' },
        { id: 'v2', name: '대림창고', area: '성수', category: '디저트', date: '2026-06-05' },
        { id: 'v3', name: '소문난집', area: '강남', category: '한식', date: '2026-06-10' }
      ],
      memberPreferences: [{ member: '지현', tags: ['조용한 카페'] }]
    };

    const result = talkToMoyo(moyo, {
      roomId: 'room-1',
      userText: '모요야 우리 단톡방 MBTI 분석해줘',
      today: '2026-06-20'
    });

    expect(result.intent).toBe('group_analysis');
    expect(result.bubbleText).toContain('우리 단톡방은');
    expect(result.bubbleText).toContain('성수');
  });
});
