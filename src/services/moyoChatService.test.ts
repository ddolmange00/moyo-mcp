import { describe, expect, it, vi } from 'vitest';
import { createMoyo } from '../domain/moyo';
import { talkToMoyoWithRecommendations } from './moyoChatService';

describe('MOYO chat service with Kakao recommendations', () => {
  it('enhances place recommendation chats with Kakao Local cards while preserving XP rules', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '합정 실제맛집',
            road_address_name: '서울 마포구 양화로 10',
            address_name: '서울 마포구 합정동 10',
            distance: '320',
            place_url: 'https://place.map.kakao.com/10',
            category_name: '음식점 > 한식',
            x: '126.9131',
            y: '37.5501'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 강남이랑 홍대 중간 맛집 추천해줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.xpDelta).toBe(6);
    expect(result.placeSource).toBe('kakao-local');
    expect(result.cards?.[0].title).toBe('합정 실제맛집');
    expect(result.bubbleText).toContain('합정 실제맛집');
  });

  it('uses the parent category instead of a brand-name leaf in the recommendation reason', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '메가MGC커피 성수역점',
            road_address_name: '서울 성동구 아차산로 113',
            address_name: '서울 성동구 성수동 1',
            distance: '44',
            place_url: 'https://place.map.kakao.com/1195513446',
            category_name: '음식점 > 카페 > 커피전문점 > 메가MGC커피',
            x: '127.0563',
            y: '37.5446'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 성수 카페 추천해줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.bubbleText).toContain('업종은 커피전문점 계열이에요');
    expect(result.bubbleText).not.toContain('업종은 메가MGC커피 계열');
  });

  it('actually excludes already-visited places from memory-aware recommendations (not just a sentence)', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          { place_name: '어니언 성수', road_address_name: '서울 성동구 아차산로 5', address_name: '서울 성동구 성수동', distance: '40', place_url: 'https://place.map.kakao.com/1', category_name: '음식점 > 카페', x: '127.05', y: '37.54' },
          { place_name: '대림창고', road_address_name: '서울 성동구 성수이로 78', address_name: '서울 성동구 성수동', distance: '120', place_url: 'https://place.map.kakao.com/2', category_name: '음식점 > 카페', x: '127.05', y: '37.54' },
          { place_name: '센터커피 성수', road_address_name: '서울 성동구 연무장길 7', address_name: '서울 성동구 성수동', distance: '200', place_url: 'https://place.map.kakao.com/3', category_name: '음식점 > 카페', x: '127.05', y: '37.54' },
          { place_name: '카페할아버지공장', road_address_name: '서울 성동구 성수이로7길', address_name: '서울 성동구 성수동', distance: '260', place_url: 'https://place.map.kakao.com/4', category_name: '음식점 > 카페', x: '127.05', y: '37.54' }
        ]
      })
    });

    const moyo = {
      ...createMoyo('room-1', '2026-08-01'),
      placeMemories: [{ id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-08-10' }]
    };

    const result = await talkToMoyoWithRecommendations(moyo, {
      roomId: 'room-1',
      userText: '모요야 성수 카페 추천해줘',
      today: '2026-08-12'
    }, { restApiKey: 'server-only-key', fetcher });

    const titles = (result.cards ?? []).map((card) => card.title);
    // 다녀온 "어니언"은 결과에서 빠져야 한다.
    expect(titles.some((title) => title.includes('어니언'))).toBe(false);
    // 새로운 곳들은 남아야 한다.
    expect(titles.length).toBeGreaterThanOrEqual(2);
    expect(titles).toContain('대림창고');
    // 기억 참조 멘트도 함께 나온다.
    expect(result.bubbleText).toContain('🧭 우리 기억');
  });

  it('injects group taste into the cafe search query so the candidates actually match (not just re-rank)', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          { place_name: '성수 북카페 책방', road_address_name: '서울 성동구 성수일로 1', distance: '50', place_url: 'https://place.map.kakao.com/1', category_name: '음식점 > 카페 > 북카페', x: '127.05', y: '37.54' },
          { place_name: '센터커피', road_address_name: '서울 성동구 연무장길 7', distance: '120', place_url: 'https://place.map.kakao.com/2', category_name: '음식점 > 카페 > 커피전문점', x: '127.05', y: '37.54' }
        ]
      })
    });

    const moyo = {
      ...createMoyo('room-1', '2026-08-01'),
      memberPreferences: [{ member: '지현', tags: ['조용한 분위기'] }]
    };

    const result = await talkToMoyoWithRecommendations(moyo, {
      roomId: 'room-1',
      userText: '모요야 성수 카페 추천해줘',
      today: '2026-08-12'
    }, { restApiKey: 'server-only-key', fetcher });

    // 1) 취향이 검색 쿼리 자체에 주입됐다("조용").
    expect(result.placeQuery?.query).toContain('조용');
    const calledUrl = fetcher.mock.calls[0][0] as string;
    expect(decodeURIComponent(calledUrl)).toContain('조용');
    // 2) 그룹 취향 블록이 지현을 충족 멤버로 표시한다(북카페가 조용 단서와 매칭).
    expect(result.bubbleText).toContain('👥 그룹 취향 반영');
    expect(result.bubbleText).toContain('지현');
  });

  it('taste-aware "우리가 좋아할 만한" fills in the room\'s top area and adds a why-block', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          { place_name: '성수 새로운맛집', road_address_name: '서울 성동구 성수일로 9', distance: '60', place_url: 'https://place.map.kakao.com/9', category_name: '음식점 > 카페', x: '127.05', y: '37.54' }
        ]
      })
    });

    const moyo = {
      ...createMoyo('room-1', '2026-08-01'),
      placeMemories: [
        { id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-08-01' },
        { id: 'v2', name: '대림창고', area: '성수', category: '디저트', date: '2026-08-03' }
      ],
      memberPreferences: [{ member: '지현', tags: ['조용한 카페'] }]
    };

    const result = await talkToMoyoWithRecommendations(moyo, {
      roomId: 'room-1',
      // 지역을 안 말했지만 "우리가 좋아할 만한"이라 누적 동네(성수)로 채워져야 한다.
      userText: '모요야 우리가 좋아할 만한 맛집 추천해줘',
      today: '2026-08-12'
    }, { restApiKey: 'server-only-key', fetcher });

    expect(result.placeSource).toBe('kakao-local');
    expect(result.placeQuery?.detectedLocation).toContain('성수');
    expect(result.bubbleText).toContain('🎯 우리 취향 저격 추천');
    expect(result.bubbleText).toContain('성수');
  });

  it('plain "맛집 추천" stays generic and does NOT trigger the taste-aware block', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          { place_name: '강남 식당', road_address_name: '서울 강남구 테헤란로 1', distance: '60', place_url: 'https://place.map.kakao.com/8', category_name: '음식점 > 한식', x: '127.02', y: '37.49' }
        ]
      })
    });

    const moyo = {
      ...createMoyo('room-1', '2026-08-01'),
      placeMemories: [{ id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-08-01' }]
    };

    const result = await talkToMoyoWithRecommendations(moyo, {
      roomId: 'room-1',
      userText: '모요야 강남 맛집 추천해줘',
      today: '2026-08-12'
    }, { restApiKey: 'server-only-key', fetcher });

    expect(result.bubbleText).not.toContain('🎯 우리 취향 저격 추천');
  });

  it('does not call Kakao Local for non-place chats', async () => {
    const fetcher = vi.fn();

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 지금 기분 어때?',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('status');
    expect(result.placeSource).toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('asks for location details instead of inventing a place when area is missing', async () => {
    const fetcher = vi.fn();

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 맛집 추천해줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.placeSource).toBe('needs-clarification');
    expect(result.cards).toEqual([]);
    expect(result.bubbleText).toContain('어느 지역 근처로 찾을까요?');
    expect(result.bubbleText).toContain('강남역 맛집');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('formats recommendations with candidates, addresses, reason, and next prompt', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: 'CGV 왕십리',
            road_address_name: '서울 성동구 왕십리광장로 17',
            address_name: '서울 성동구 행당동 168-151',
            distance: '120',
            place_url: 'https://place.map.kakao.com/2',
            category_name: '문화,예술 > 영화관',
            x: '127.0384',
            y: '37.5615'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 동대문구 정자 사이 중간지점에서 영화 볼만한 곳 알려줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.placeSource).toBe('kakao-local');
    expect(result.bubbleText).toContain('추천 장소');
    expect(result.bubbleText).toContain('CGV 왕십리');
    expect(result.bubbleText).toContain('서울 성동구 왕십리광장로 17');
    expect(result.bubbleText).toContain('선택 포인트');
    expect(result.bubbleText).toContain('다음 조건');
    expect(result.bubbleText).not.toContain('Kakao Local 기준');
  });

  it('does not render an empty recommendation template when Kakao Local returns no places', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ documents: [] })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 정자역 근처 예약 되는 조용한 카페 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.placeSource).toBe('kakao-local');
    expect(result.cards).toEqual([]);
    expect(result.bubbleText).toContain('후보가 바로 나오지 않았어요');
    expect(result.bubbleText).toContain('정자역');
    expect(result.bubbleText).toContain('조건을 하나 줄이거나');
    expect(result.bubbleText).not.toContain('추천 장소\n\n\n선택 포인트');
  });

  it('formats real place recommendations with per-place reasons instead of fixed provider wording', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '정자 조용콘센트카페',
            road_address_name: '경기 성남시 분당구 정자일로 1',
            address_name: '경기 성남시 분당구 정자동',
            distance: '230',
            place_url: 'https://place.map.kakao.com/quiet-cafe',
            category_name: '음식점 > 카페 > 커피전문점',
            x: '127.1081',
            y: '37.3672'
          },
          {
            place_name: '워크라운지 정자',
            road_address_name: '경기 성남시 분당구 느티로 10',
            address_name: '경기 성남시 분당구 정자동',
            distance: '410',
            place_url: 'https://place.map.kakao.com/work-lounge',
            category_name: '음식점 > 카페 > 테마카페',
            x: '127.1091',
            y: '37.3682'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 정자역 근처 조용하고 콘센트 있는 카페 위주로 다시 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.bubbleText).toContain('조용한 콘센트 카페');
    expect(result.bubbleText).toContain('추천 이유: 정자역에서 230m 거리');
    expect(result.bubbleText).toContain('커피전문점');
    expect(result.bubbleText).toContain('테마카페');
    expect(result.bubbleText).not.toContain('있어요예요');
    expect(result.bubbleText).not.toContain('Kakao Local 기준으로 실제 후보');
    expect(result.bubbleText).not.toContain('Kakao Local 카테고리 검색으로 탐색합니다');
    expect(result.bubbleText).not.toContain('대표님,');
    expect(result.bubbleText).not.toContain('조건에 맞춰 바로 비교할 수 있는 후보');
  });

  it('keeps generic midpoint movie requests on movie places instead of restaurant fallbacks', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 동대문구 정자 사이 중간지점에서 영화 볼만한 곳 알려줘',
      today: '2026-08-12'
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.bubbleText).toContain('영화');
    expect(result.cards?.[0].title).toContain('CGV');
    expect(result.cards?.map((card) => card.title).join(' ')).not.toContain('말랑식당');
  });

  it('hides internal provider and fallback wording from demo place recommendations', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 판교 근처 주차장 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: ''
    });

    expect(result.placeSource).toBe('demo-fallback');
    expect(result.bubbleText).toContain('판교 공영주차장');
    expect(result.bubbleText).not.toContain('fallback');
    expect(result.bubbleText).not.toContain('데모 후보');
    expect(result.bubbleText).not.toContain('Kakao Local');
  });

  it('explains the detected area and category for category-based place searches', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '판교역 공영주차장',
            road_address_name: '경기 성남시 분당구 판교역로 160',
            address_name: '경기 성남시 분당구 백현동',
            distance: '210',
            place_url: 'https://place.map.kakao.com/parking',
            category_name: '교통,수송 > 주차장',
            x: '127.1112',
            y: '37.3947'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 판교 근처 주차장 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.placeSource).toBe('kakao-local');
    expect(result.bubbleText).toContain('판교 주변 주차장');
    expect(result.bubbleText).toContain('판교역 공영주차장');
    expect(result.bubbleText).toContain('모요야 주차 가능한 카페나 밥집도 같이 찾아줘');
  });

  it('uses a natural Korean object particle for category search scopes', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '커피앤시가렛',
            road_address_name: '서울 중구 서소문로 116',
            address_name: '서울 중구 서소문동',
            distance: '',
            place_url: 'https://place.map.kakao.com/cafe',
            category_name: '음식점 > 카페',
            x: '126.9732',
            y: '37.5638'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 을지로입구역 근처 조용한 카페 추천해줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.bubbleText).toContain('을지로입구역 주변 카페를 기준으로 찾았어요.');
    expect(result.bubbleText).not.toContain('카페을');
  });

  it('answers bakery requests with real bakery candidates instead of the fallback help text', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '소금과빛',
            road_address_name: '경기 성남시 분당구 정자로76번길 11',
            address_name: '경기 성남시 분당구 정자동',
            distance: '',
            place_url: 'https://place.map.kakao.com/bread-1',
            category_name: '음식점 > 간식 > 제과,베이커리',
            x: '127.113',
            y: '37.368'
          },
          {
            place_name: '고래제과',
            road_address_name: '경기 성남시 분당구 정자일로198번길 15',
            address_name: '경기 성남시 분당구 정자동',
            distance: '',
            place_url: 'https://place.map.kakao.com/bread-2',
            category_name: '음식점 > 간식 > 제과,베이커리',
            x: '127.111',
            y: '37.369'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 정자역 근처 후기좋은 빵집 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.placeSource).toBe('kakao-local');
    expect(result.bubbleText).toContain('정자역 주변 빵집');
    expect(result.bubbleText).toContain('[소금과빛](https://place.map.kakao.com/bread-1)');
    expect(result.bubbleText).not.toContain('부르면 바로 도와줄게요');
    expect(fetcher).toHaveBeenCalledWith(
      'https://dapi.kakao.com/v2/local/search/keyword.json?query=%EC%A0%95%EC%9E%90%EC%97%AD+%ED%9B%84%EA%B8%B0+%EC%A2%8B%EC%9D%80+%EB%B9%B5%EC%A7%91&x=127.1089&y=37.3671&radius=2000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
  });

  it('treats nearby meal route requests as restaurant recommendations instead of MOYO feeding', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '정자역 모임식당',
            road_address_name: '경기 성남시 분당구 성남대로 331',
            address_name: '경기 성남시 분당구 정자동',
            distance: '180',
            place_url: 'https://place.map.kakao.com/meal-route',
            category_name: '음식점 > 한식',
            x: '127.1089',
            y: '37.3671'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 정자역 근처 밥 동선 좋은거 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.placeSource).toBe('kakao-local');
    expect(result.bubbleText).toContain('정자역 모임식당');
    expect(result.bubbleText).toContain('정자역 주변 맛집');
    expect(result.bubbleText).not.toContain('밥 주기 완료');
  });

  it('formats place recommendations with Kakao place links', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ documents: [] })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '롯데시네마 도곡',
              road_address_name: '서울 강남구 남부순환로 2753',
              address_name: '서울 강남구 도곡동',
              distance: '3368',
              place_url: 'https://place.map.kakao.com/lotte-dogok',
              category_name: '문화,예술 > 영화,영상 > 영화관 > 롯데시네마',
              x: '127.047105267661',
              y: '37.4874745085255'
            },
            {
              place_name: '롯데시네마 월드타워',
              road_address_name: '서울 송파구 올림픽로 300',
              address_name: '서울 송파구 신천동',
              distance: '4368',
              place_url: 'https://place.map.kakao.com/lotte-worldtower',
              category_name: '문화,예술 > 영화,영상 > 영화관 > 롯데시네마',
              x: '127.10489198216071',
              y: '37.51391518913642'
            },
            {
              place_name: 'CGV 강남',
              road_address_name: '서울 강남구 강남대로 438',
              address_name: '서울 강남구 역삼동',
              distance: '5667',
              place_url: 'https://place.map.kakao.com/cgv-gangnam',
              category_name: '문화,예술 > 영화,영상 > 영화관 > CGV',
              x: '127.026391177132',
              y: '37.5016573944824'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: []
        })
      });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 회기역 정자역 중간 근처 지점의 극장 추천해줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.bubbleText).toContain('회기역 · 정자역 출발지를 기준으로');
    expect(result.bubbleText).toContain('회기역-정자역 중간');
    expect(result.bubbleText).toContain('이동 부담을 나눠 갖기 좋은 영화관 후보');
    expect(result.bubbleText).toContain('[롯데시네마 도곡](https://place.map.kakao.com/lotte-dogok)');
    expect(result.bubbleText).not.toContain('Kakao 링크:');
    expect(result.bubbleText).toContain('중간점 기준 3368m');
  });

  it('answers station midpoint cafe requests with midpoint context instead of nearby fallback text', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 별내역 회기역 중간 카페 추천해줘',
      today: '2026-08-12'
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.bubbleText).toContain('별내역 · 회기역 출발지를 기준으로');
    expect(result.bubbleText).toContain('별내역-회기역 중간');
    expect(result.bubbleText).toContain('이동 부담을 나눠 갖기 좋은 카페 후보');
    expect(result.bubbleText).not.toContain('회기역 주변 카페를 기준으로');
    expect(result.bubbleText).not.toContain('강남역 말랑식당');
    expect(result.bubbleText).not.toContain('추천 후보\n');
    expect(result.cards?.map((card) => card.title).join(' ')).toContain('상봉역 포근카페');
  });

  it('answers two-station nearby cafe requests as a meetup recommendation instead of a single-location fallback', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 별내역 망우역 근처 카페',
      today: '2026-08-12'
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.bubbleText).toContain('별내역 · 망우역 출발지를 기준으로');
    expect(result.bubbleText).toContain('별내역-망우역 중간');
    expect(result.bubbleText).toContain('이동 부담을 나눠 갖기 좋은 카페 후보');
    expect(result.bubbleText).toContain('망우역 말랑커피');
    expect(result.bubbleText).not.toContain('별내역 주변 카페를 기준으로');
    expect(result.bubbleText).not.toContain('강남역 말랑식당');
  });

  it('uses LLM intent analysis to normalize natural group-place wording before execution', async () => {
    const intentAnalyzer = vi.fn().mockResolvedValue({
      intent: 'midpoint_recommendation',
      confidence: 0.94,
      rewrittenUserText: '모요야 별내역 망우역 중간 카페 추천해줘 조용한 콘센트',
      entities: {
        origins: ['별내역', '망우역'],
        category: '카페',
        constraints: ['조용한', '콘센트']
      }
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나',
      today: '2026-08-12'
    }, {
      restApiKey: '',
      intentAnalyzer
    });

    expect(intentAnalyzer).toHaveBeenCalledWith({
      roomId: 'room-1',
      userText: '모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나',
      today: '2026-08-12'
    });
    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.intentAnalysis?.rewrittenUserText).toBe('모요야 별내역 망우역 중간 카페 추천해줘 조용한 콘센트');
    expect(result.bubbleText).toContain('별내역 · 망우역 출발지를 기준으로');
    expect(result.bubbleText).toContain('별내역-망우역 중간');
    expect(result.bubbleText).not.toContain('무엇을 도와줄지');
    expect(result.bubbleText).not.toContain('강남역 말랑식당');
  });

  it('uses structured LLM entities when the rewritten text is too vague to execute', async () => {
    const intentAnalyzer = vi.fn().mockResolvedValue({
      intent: 'midpoint_recommendation',
      confidence: 0.93,
      rewrittenUserText: '모요야 찾아줘',
      entities: {
        origins: ['별내역', '망우역'],
        category: '카페',
        constraints: ['조용한', '콘센트']
      }
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 우리 둘 사이에서 조용히 노트북 펼 데 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: '',
      intentAnalyzer
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.placeQuery).toMatchObject({
      query: '별내역-망우역 중간 조용한 콘센트 카페',
      originLabels: ['별내역', '망우역'],
      categoryLabel: '카페',
      needsClarification: false
    });
    expect(result.bubbleText).toContain('별내역 · 망우역 출발지를 기준으로');
    expect(result.bubbleText).toContain('요청한 조건은 조용한 분위기, 작업/콘센트로 반영했어요');
    expect(result.bubbleText).toContain('요청 조건: 조용한 분위기, 작업/콘센트');
    expect(result.bubbleText).toContain('모요야 이 중에서 역에서 제일 가깝고 오래 앉기 좋은 곳으로 골라줘');
    expect(result.bubbleText).not.toContain('모요야 조용하고 콘센트 있는 카페 위주로 다시 찾아줘');
    expect(result.bubbleText).not.toContain('지역이나 역 이름을 붙여주면');
  });

  it('answers restaurant refinement follow-ups with condition-aware wording and without pet-care confusion', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '정자 예약한식',
            road_address_name: '경기 성남시 분당구 정자일로 20',
            address_name: '경기 성남시 분당구 정자동',
            distance: '270',
            place_url: 'https://place.map.kakao.com/reservation-korean',
            category_name: '음식점 > 한식',
            x: '127.109',
            y: '37.367'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 예약 되고 웨이팅 적은 곳으로 다시 찾아줘',
      today: '2026-08-12',
      previousPlaceQuery: {
        query: '정자역 맛집',
        detectedLocation: '정자역',
        categoryLabel: '맛집'
      }
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.placeQuery?.query).toBe('정자역 예약 웨이팅 적은 맛집');
    expect(result.bubbleText).toContain('요청한 조건은 예약 가능성, 웨이팅 적은 곳으로 반영했어요');
    expect(result.bubbleText).toContain('요청 조건: 예약 가능성, 웨이팅 적은 곳');
    expect(result.bubbleText).toContain('[정자 예약한식](https://place.map.kakao.com/reservation-korean)');
    expect(result.bubbleText).not.toContain('밥 주기 완료');
    expect(result.bubbleText).not.toContain('Kakao Local');
  });

  it('keeps the previous category when a follow-up asks for closer places without naming the category again', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 더 가까운 곳으로 다시 골라줘',
      today: '2026-08-12',
      previousPlaceQuery: {
        query: '별내역-망우역 중간 카페',
        detectedLocation: '별내역-망우역 중간',
        originLabels: ['별내역', '망우역'],
        categoryLabel: '카페'
      }
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.placeQuery).toMatchObject({
      originLabels: ['별내역', '망우역'],
      categoryLabel: '카페',
      needsClarification: false
    });
    expect(result.bubbleText).toContain('별내역 · 망우역 출발지를 기준으로');
    expect(result.bubbleText).toContain('카페 후보');
    expect(result.bubbleText).toContain('요청 조건: 가까운 거리');
    expect(result.bubbleText).not.toContain('맛집');
    expect(result.bubbleText).not.toContain('지역이나 역 이름을 붙여주면');
  });

  it('preserves previous place context for reservation and low-wait follow-up refinements', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 예약 되고 웨이팅 적은 곳으로 다시 찾아줘',
      today: '2026-08-12',
      previousPlaceQuery: {
        query: '정자역 맛집',
        detectedLocation: '정자역',
        categoryLabel: '맛집'
      }
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.placeQuery).toMatchObject({
      detectedLocation: '정자역',
      categoryLabel: '맛집',
      needsClarification: false
    });
    expect(result.bubbleText).toContain('정자역 주변');
    expect(result.bubbleText).toContain('요청 조건: 예약 가능성, 웨이팅 적은 곳');
    expect(result.bubbleText).not.toContain('지역이나 역 이름을 붙여주면');
  });

  it('preserves previous place context for review-based follow-up refinements', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 후기 좋은 곳으로 골라줘',
      today: '2026-08-12',
      previousPlaceQuery: {
        query: '정자역 맛집',
        detectedLocation: '정자역',
        categoryLabel: '맛집'
      }
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.placeQuery).toMatchObject({
      detectedLocation: '정자역',
      categoryLabel: '맛집',
      constraints: ['후기 좋은 곳'],
      needsClarification: false
    });
    expect(result.bubbleText).toContain('정자역 주변');
    expect(result.bubbleText).toContain('요청 조건: 후기 좋은 곳');
    expect(result.bubbleText).not.toContain('지역이나 역 이름을 붙여주면');
  });

  it('preserves previous cafe context for long-stay refinements and changes the search wording', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '정자 오래머무는 라운지카페',
            road_address_name: '경기 성남시 분당구 정자일로 30',
            address_name: '경기 성남시 분당구 정자동',
            distance: '310',
            place_url: 'https://place.map.kakao.com/long-stay-cafe',
            category_name: '음식점 > 카페 > 테마카페',
            x: '127.1092',
            y: '37.3674'
          }
        ]
      })
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 오래 앉기 좋은 곳으로 다시 찾아줘',
      today: '2026-08-12',
      previousPlaceQuery: {
        query: '정자역 카페',
        detectedLocation: '정자역',
        categoryLabel: '카페'
      }
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.placeQuery?.query).toBe('정자역 오래 머물기 좋은 카페');
    expect(fetcher).toHaveBeenCalledWith(
      'https://dapi.kakao.com/v2/local/search/keyword.json?query=%EC%A0%95%EC%9E%90%EC%97%AD+%EC%98%A4%EB%9E%98+%EB%A8%B8%EB%AC%BC%EA%B8%B0+%EC%A2%8B%EC%9D%80+%EC%B9%B4%ED%8E%98&category_group_code=CE7&x=127.1089&y=37.3671&radius=2000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
    expect(result.bubbleText).toContain('요청한 조건은 오래 머물기 좋은 곳으로 반영했어요');
    expect(result.bubbleText).toContain('요청 조건: 오래 머물기 좋은 곳');
    expect(result.bubbleText).toContain('추천 이유: 정자역에서 310m 거리이고 업종은 테마카페 계열이에요');
    expect(result.bubbleText).not.toContain('지역이나 역 이름을 붙여주면');
  });

  it('explains when strict condition search is broadened instead of claiming the condition was fully matched', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ documents: [] })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '고래제과',
              road_address_name: '경기 성남시 분당구 정자일로198번길 15',
              address_name: '경기 성남시 분당구 정자동',
              distance: '129',
              place_url: 'https://place.map.kakao.com/bread-2',
              category_name: '음식점 > 간식 > 제과,베이커리',
              x: '127.111',
              y: '37.369'
            }
          ]
        })
      });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 정자역 근처 후기좋은 빵집 찾아줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.bubbleText).toContain('후기 좋은 곳 조건으로 바로 잡히는 후보가 적어서');
    expect(result.bubbleText).toContain('정자역 빵집까지 넓혀서 봤어요');
    expect(result.bubbleText).not.toContain('요청한 조건은 후기 좋은 곳으로 반영했어요');
    expect(result.bubbleText).toContain('[고래제과](https://place.map.kakao.com/bread-2)');
  });

  it('uses deterministic safeguards for natural cafe meetup wording when LLM is not configured', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나',
      today: '2026-08-12'
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.bubbleText).toContain('별내역 · 망우역 출발지를 기준으로');
    expect(result.bubbleText).toContain('별내역-망우역 중간');
    expect(result.bubbleText).toContain('카페 후보');
    expect(result.bubbleText).not.toContain('약속 초안');
    expect(result.bubbleText).not.toContain('강남역 말랑식당');
  });

  it('routes by the LLM intent parser when confident (LLM-first NLU)', async () => {
    const analyzer = async () => ({
      intent: 'best_meeting' as const,
      confidence: 0.92,
      rewrittenUserText: '모요야 약속 언제가 좋아'
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '음 우리 셋 다 모이기 괜찮은 날이 언제려나',
      today: '2026-08-12'
    }, { restApiKey: '', intentAnalyzer: analyzer });

    expect(result.intent).toBe('best_meeting');
  });

  it('falls back to keyword rules when the LLM is unsure (low confidence)', async () => {
    const analyzer = async () => ({
      intent: 'smalltalk' as const,
      confidence: 0.2,
      rewrittenUserText: '모요야 안녕'
    });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 강남 맛집 추천해줘',
      today: '2026-08-12'
    }, { restApiKey: '', intentAnalyzer: analyzer });

    expect(result.intent).toBe('place_recommendation');
  });

  it('computes a midpoint from member location hints when the message lacks explicit areas', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 셋이 중간에서 보자 카페 추천',
      today: '2026-08-12',
      locationHints: ['민수: 별내역', '지현: 망우역', '대표: 정자역']
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('midpoint_recommendation');
    expect(result.placeQuery?.originLabels).toEqual(['별내역', '망우역', '정자역']);
  });

  it('routes a mute command to nudge_setting even right after a place query (no refinement hijack)', async () => {
    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 조용히',
      today: '2026-08-12',
      previousPlaceQuery: { query: '성수 카페', detectedLocation: '성수', categoryLabel: '카페' }
    }, {
      restApiKey: ''
    });

    expect(result.intent).toBe('nudge_setting');
    expect(result.cards ?? []).toHaveLength(0);
  });

  it('groups broad hot-place requests into useful categories instead of returning only three tourist spots', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '광안리해수욕장',
              road_address_name: '부산 수영구 광안해변로 219',
              address_name: '부산 수영구 광안동',
              distance: '',
              place_url: 'https://place.map.kakao.com/gwangalli',
              category_name: '여행 > 관광,명소 > 해수욕장,해변',
              x: '129.1185',
              y: '35.1532'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '톤쇼우 광안점',
              road_address_name: '부산 수영구 광안해변로279번길 13',
              address_name: '부산 수영구 민락동',
              distance: '',
              place_url: 'https://place.map.kakao.com/tonshow',
              category_name: '음식점 > 일식',
              x: '129.124',
              y: '35.155'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '모모스커피 해운대',
              road_address_name: '부산 해운대구 우동1로 20',
              address_name: '부산 해운대구 우동',
              distance: '',
              place_url: 'https://place.map.kakao.com/momos',
              category_name: '음식점 > 카페',
              x: '129.162',
              y: '35.162'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '민락수변공원',
              road_address_name: '부산 수영구 민락수변로 129',
              address_name: '부산 수영구 민락동',
              distance: '',
              place_url: 'https://place.map.kakao.com/minrak',
              category_name: '여행 > 관광,명소 > 도시,테마공원',
              x: '129.132',
              y: '35.154'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '해운대블루라인파크 미포정거장',
              road_address_name: '부산 해운대구 달맞이길62번길 13',
              address_name: '부산 해운대구 중동',
              distance: '',
              place_url: 'https://place.map.kakao.com/blueline',
              category_name: '여행 > 관광,명소 > 테마파크',
              x: '129.170',
              y: '35.160'
            }
          ]
        })
      });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 부산 핫플 놀러갈만한 곳 추천해줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('place_recommendation');
    expect(result.bubbleText).toContain('카테고리별 추천');
    expect(result.bubbleText).toContain('바다/명소');
    expect(result.bubbleText).toContain('맛집');
    expect(result.bubbleText).toContain('카페');
    expect(result.bubbleText).toContain('[톤쇼우 광안점](https://place.map.kakao.com/tonshow)');
    expect(result.cards?.map((card) => card.groupLabel)).toEqual([
      '바다/명소',
      '맛집',
      '카페',
      '산책/야경',
      '놀거리'
    ]);
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it('builds a detailed day-trip itinerary with restaurants, cafes, and evening spots', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '광안리해수욕장',
              road_address_name: '부산 수영구 광안해변로 219',
              address_name: '부산 수영구 광안동',
              distance: '',
              place_url: 'https://place.map.kakao.com/gwangalli',
              category_name: '여행 > 관광,명소 > 해수욕장,해변',
              x: '129.1185',
              y: '35.1532'
            },
            {
              place_name: '해운대블루라인파크 미포정거장',
              road_address_name: '부산 해운대구 달맞이길62번길 13',
              address_name: '부산 해운대구 중동',
              distance: '',
              place_url: 'https://place.map.kakao.com/blueline',
              category_name: '여행 > 관광,명소 > 테마파크',
              x: '129.170',
              y: '35.160'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '해목 해운대',
              road_address_name: '부산 해운대구 구남로24번길 8',
              address_name: '부산 해운대구 우동',
              distance: '',
              place_url: 'https://place.map.kakao.com/haemok',
              category_name: '음식점 > 일식',
              x: '129.162',
              y: '35.162'
            },
            {
              place_name: '톤쇼우 광안점',
              road_address_name: '부산 수영구 광안해변로279번길 13',
              address_name: '부산 수영구 민락동',
              distance: '',
              place_url: 'https://place.map.kakao.com/tonshow',
              category_name: '음식점 > 일식',
              x: '129.124',
              y: '35.155'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '모모스커피 해운대',
              road_address_name: '부산 해운대구 우동1로 20',
              address_name: '부산 해운대구 우동',
              distance: '',
              place_url: 'https://place.map.kakao.com/momos',
              category_name: '음식점 > 카페',
              x: '129.162',
              y: '35.162'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '더베이101',
              road_address_name: '부산 해운대구 동백로 52',
              address_name: '부산 해운대구 우동',
              distance: '',
              place_url: 'https://place.map.kakao.com/thebay101',
              category_name: '여행 > 관광,명소 > 복합문화공간',
              x: '129.152',
              y: '35.156'
            }
          ]
        })
      });

    const result = await talkToMoyoWithRecommendations(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 부산 당일 여행 코스 짜줘',
      today: '2026-08-12'
    }, {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.intent).toBe('travel_itinerary');
    expect(result.bubbleText).toContain('부산 당일 여행 코스');
    expect(result.bubbleText).toContain('오전');
    expect(result.bubbleText).toContain('점심');
    expect(result.bubbleText).toContain('[해목 해운대](https://place.map.kakao.com/haemok)');
    expect(result.bubbleText).toContain('카페');
    expect(result.bubbleText).toContain('[모모스커피 해운대](https://place.map.kakao.com/momos)');
    expect(result.bubbleText).toContain('- 저녁:');
    expect(result.bubbleText).toContain('- 야경:');
    expect(result.bubbleText).toContain('[더베이101](https://place.map.kakao.com/thebay101)');
    expect(result.bubbleText).not.toContain('해운대 근처 맛집에서 점심 식사');
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
});
