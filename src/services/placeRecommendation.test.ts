import { describe, expect, it, vi } from 'vitest';
import { createKakaoLocalClient, recommendMoyoItinerary, recommendMoyoPlaces, resolveMoyoPlaceQuery } from './placeRecommendation';

describe('MOYO place recommendation service', () => {
  function createItineraryFetcher() {
    return vi.fn().mockResolvedValue({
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
          },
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
            place_name: '모모스커피 해운대',
            road_address_name: '부산 해운대구 우동1로 20',
            address_name: '부산 해운대구 우동',
            distance: '',
            place_url: 'https://place.map.kakao.com/momos',
            category_name: '음식점 > 카페',
            x: '129.162',
            y: '35.162'
          },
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
  }

  it('turns midpoint restaurant chat into a Kakao Local search query around Hapjeong', () => {
    const query = resolveMoyoPlaceQuery('모요야 강남이랑 홍대 중간 맛집 추천해줘');

    expect(query).toMatchObject({
      query: '합정 맛집',
      categoryGroupCode: 'FD6',
      detectedLocation: '강남-홍대 사이',
      x: 126.9135,
      y: 37.5497,
      radius: 2000,
      size: 3,
      reason: '강남과 홍대 사이에서 이동 부담이 적은 합정 근처를 우선 탐색합니다.',
      needsClarification: false
    });
  });

  it('turns nearby cafe chat into a Kakao Local keyword search query', () => {
    const query = resolveMoyoPlaceQuery('모요야 홍대 근처 조용한 카페 추천해줘');

    expect(query).toMatchObject({
      query: '홍대 조용한 카페',
      categoryGroupCode: 'CE7',
      radius: 2000,
      size: 3
    });
  });

  it('keeps cafe refinement constraints in the Kakao Local keyword query', async () => {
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
          }
        ]
      })
    });

    const result = await recommendMoyoPlaces('모요야 정자역 근처 조용하고 콘센트 있는 카페 위주로 다시 찾아줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    const requestedUrl = String(fetcher.mock.calls[0][0]);
    const parsedUrl = new URL(requestedUrl);
    expect(requestedUrl).toContain('/v2/local/search/keyword.json');
    expect(parsedUrl.searchParams.get('query')).toBe('정자역 조용한 콘센트 카페');
    expect(requestedUrl).not.toContain('/v2/local/search/category.json');
    expect(result.query.query).toBe('정자역 조용한 콘센트 카페');
    expect(result.cards[0].title).toBe('정자 조용콘센트카페');
  });

  it('keeps restaurant refinement constraints in the Kakao Local keyword query instead of category-only search', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '정자 예약맛집',
            road_address_name: '경기 성남시 분당구 정자일로 10',
            address_name: '경기 성남시 분당구 정자동',
            distance: '310',
            place_url: 'https://place.map.kakao.com/reservation-food',
            category_name: '음식점 > 한식',
            x: '127.109',
            y: '37.367'
          }
        ]
      })
    });

    const result = await recommendMoyoPlaces('모요야 정자역 근처 예약 되고 웨이팅 적은 맛집 찾아줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    const requestedUrl = String(fetcher.mock.calls[0][0]);
    const parsedUrl = new URL(requestedUrl);
    expect(requestedUrl).toContain('/v2/local/search/keyword.json');
    expect(requestedUrl).not.toContain('/v2/local/search/category.json');
    expect(parsedUrl.searchParams.get('query')).toBe('정자역 예약 웨이팅 적은 맛집');
    expect(parsedUrl.searchParams.get('category_group_code')).toBe('FD6');
    expect(parsedUrl.searchParams.get('sort')).toBe('distance');
    expect(result.query.query).toBe('정자역 예약 웨이팅 적은 맛집');
    expect(result.query.constraints).toEqual(['예약 가능성', '웨이팅 적은 곳']);
    expect(result.cards[0].title).toBe('정자 예약맛집');
  });

  it('falls back to the broader same-area bakery search when a strict condition keyword has no results', async () => {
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
              place_name: '소금과빛',
              road_address_name: '경기 성남시 분당구 정자로76번길 11',
              address_name: '경기 성남시 분당구 정자동',
              distance: '420',
              place_url: 'https://place.map.kakao.com/bread-1',
              category_name: '음식점 > 간식 > 제과,베이커리',
              x: '127.113',
              y: '37.368'
            }
          ]
        })
      });

    const result = await recommendMoyoPlaces('모요야 정자역 근처 후기좋은 빵집 찾아줘', {
      restApiKey: 'server-only-key',
      fetcher
    });
    const requestedUrls = fetcher.mock.calls.map((call) => String(call[0]));

    expect(requestedUrls[0]).toContain('query=%EC%A0%95%EC%9E%90%EC%97%AD+%ED%9B%84%EA%B8%B0+%EC%A2%8B%EC%9D%80+%EB%B9%B5%EC%A7%91');
    expect(requestedUrls[1]).toContain('query=%EC%A0%95%EC%9E%90%EC%97%AD+%EB%B9%B5%EC%A7%91');
    expect(requestedUrls[1]).toContain('x=127.1089');
    expect(requestedUrls[1]).toContain('sort=distance');
    expect(result.query.query).toBe('정자역 후기 좋은 빵집');
    expect(result.cards[0].title).toBe('소금과빛');
  });

  it('keeps group-seat restaurant follow-ups as restaurant constraints instead of changing the category', () => {
    const query = resolveMoyoPlaceQuery('모요야 정자역 맛집 단체석 있는 곳으로 다시 찾아줘');

    expect(query).toMatchObject({
      query: '정자역 단체석 맛집',
      categoryGroupCode: 'FD6',
      categoryLabel: '맛집',
      detectedLocation: '정자역',
      constraints: ['여럿이 가기 좋은 곳']
    });
  });

  it('expands constrained restaurant searches and ranks matching restaurant hints before generic results', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '정자 일반식당',
              road_address_name: '경기 성남시 분당구 정자일로 1',
              address_name: '경기 성남시 분당구 정자동',
              distance: '90',
              place_url: 'https://place.map.kakao.com/plain-food',
              category_name: '음식점 > 한식',
              x: '127.108',
              y: '37.367'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '정자 예약한식',
              road_address_name: '경기 성남시 분당구 정자일로 20',
              address_name: '경기 성남시 분당구 정자동',
              distance: '270',
              place_url: 'https://place.map.kakao.com/reservation-food',
              category_name: '음식점 > 한식',
              x: '127.109',
              y: '37.367'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '정자 단체석 고깃집',
              road_address_name: '경기 성남시 분당구 느티로 20',
              address_name: '경기 성남시 분당구 정자동',
              distance: '330',
              place_url: 'https://place.map.kakao.com/group-food',
              category_name: '음식점 > 한식 > 육류,고기',
              x: '127.11',
              y: '37.368'
            }
          ]
        })
      })
      .mockResolvedValue({
        ok: true,
        json: async () => ({ documents: [] })
      });

    const result = await recommendMoyoPlaces('모요야 정자역 근처 예약 되고 단체석 있는 맛집 찾아줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    const requestedQueries = fetcher.mock.calls.map((call) => new URL(String(call[0])).searchParams.get('query'));
    expect(requestedQueries).toContain('정자역 예약 단체석 맛집');
    expect(requestedQueries).toContain('정자역 예약 식당');
    expect(requestedQueries).toContain('정자역 단체석 식당');
    expect(result.cards.map((card) => card.title)).toEqual([
      '정자 예약한식',
      '정자 단체석 고깃집',
      '정자 일반식당'
    ]);
  });

  it('expands constrained cafe searches with work-friendly fallback queries and ranks matching candidates first', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '정자 일반카페',
              road_address_name: '경기 성남시 분당구 정자일로 1',
              address_name: '경기 성남시 분당구 정자동',
              distance: '90',
              place_url: 'https://place.map.kakao.com/basic-cafe',
              category_name: '음식점 > 카페',
              x: '127.1081',
              y: '37.3672'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '정자역 콘센트 스터디카페',
              road_address_name: '경기 성남시 분당구 느티로 10',
              address_name: '경기 성남시 분당구 정자동',
              distance: '430',
              place_url: 'https://place.map.kakao.com/study-cafe',
              category_name: '서비스,산업 > 장소대여 > 스터디카페',
              x: '127.1091',
              y: '37.3682'
            }
          ]
        })
      })
      .mockResolvedValue({
        ok: true,
        json: async () => ({ documents: [] })
      });

    const result = await recommendMoyoPlaces('모요야 정자역 근처 조용하고 콘센트 있는 카페 위주로 다시 찾아줘', {
      restApiKey: 'server-only-key',
      fetcher
    });
    const requestedUrls = fetcher.mock.calls.map((call) => decodeURIComponent(String(call[0]).replace(/\+/g, ' ')));

    expect(requestedUrls.some((url) => url.includes('query=정자역 스터디카페'))).toBe(true);
    expect(requestedUrls.some((url) => url.includes('query=정자역 작업 카페'))).toBe(true);
    expect(result.cards[0].title).toBe('정자역 콘센트 스터디카페');
    expect(result.cards.map((card) => card.title)).toContain('정자 일반카페');
  });

  it('uses structured cafe constraints for midpoint searches instead of repeating generic cafe results', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '중간권역 일반카페',
              road_address_name: '서울 중랑구 망우로 1',
              address_name: '서울 중랑구 상봉동',
              distance: '120',
              place_url: 'https://place.map.kakao.com/generic-mid-cafe',
              category_name: '음식점 > 카페',
              x: '127.092',
              y: '37.599'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '상봉 콘센트 스터디카페',
              road_address_name: '서울 중랑구 망우로 302',
              address_name: '서울 중랑구 상봉동',
              distance: '380',
              place_url: 'https://place.map.kakao.com/study-mid-cafe',
              category_name: '서비스,산업 > 장소대여 > 스터디카페',
              x: '127.086',
              y: '37.596'
            }
          ]
        })
      })
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          documents: []
        })
      });

    const result = await recommendMoyoPlaces('모요야 별내역 망우역 중간 카페 추천해줘 조용한 콘센트', {
      restApiKey: 'server-only-key',
      fetcher
    });
    const requestedUrls = fetcher.mock.calls.map((call) => decodeURIComponent(String(call[0]).replace(/\+/g, ' ')));

    expect(result.query.constraints).toEqual(['조용한 분위기', '작업/콘센트']);
    expect(requestedUrls.some((url) => url.includes('query=별내역 스터디카페'))).toBe(true);
    expect(requestedUrls.some((url) => url.includes('query=망우역 콘센트 카페'))).toBe(true);
    expect(result.cards[0].title).toBe('상봉 콘센트 스터디카페');
    expect(result.cards.map((card) => card.title)).toContain('중간권역 일반카페');
  });

  it('changes demo fallback cafe candidates when follow-up constraints ask for quiet outlet-friendly places', async () => {
    const result = await recommendMoyoPlaces('모요야 별내역 망우역 중간 카페 추천해줘 조용한 콘센트', {
      restApiKey: ''
    });
    const titles = result.cards.map((card) => card.title).join(' ');
    const descriptions = result.cards.map((card) => `${card.subtitle} ${card.meta}`).join(' ');

    expect(result.source).toBe('demo-fallback');
    expect(titles).toContain('스터디');
    expect(descriptions).toContain('콘센트');
    expect(titles).not.toContain('상봉역 포근카페');
    expect(titles).not.toContain('망우역 말랑커피');
  });

  it('turns bakery requests into a precise Kakao Local keyword search', () => {
    const query = resolveMoyoPlaceQuery('모요야 정자역 근처 후기좋은 빵집 찾아줘');

    expect(query).toMatchObject({
      query: '정자역 후기 좋은 빵집',
      categoryLabel: '빵집',
      detectedLocation: '정자역',
      x: 127.1089,
      y: 37.3671,
      radius: 2000,
      size: 3,
      constraints: ['후기 좋은 곳'],
      needsClarification: false
    });
    expect(query.categoryGroupCode).toBeUndefined();
  });

  it('turns birthday cake searches into a bakery keyword search', () => {
    const query = resolveMoyoPlaceQuery('모요야 정자역 근처 생일 케이크 살만한 빵집 찾아줘');

    expect(query).toMatchObject({
      query: '정자역 빵집',
      categoryLabel: '빵집',
      detectedLocation: '정자역',
      radius: 2000,
      size: 3,
      needsClarification: false
    });
  });

  it('turns nearby meal wording into a restaurant search instead of care wording', () => {
    const query = resolveMoyoPlaceQuery('모요야 정자역 근처 밥 동선 좋은거 찾아줘');

    expect(query).toMatchObject({
      query: '정자역 맛집',
      categoryGroupCode: 'FD6',
      categoryLabel: '맛집',
      detectedLocation: '정자역',
      x: 127.1089,
      y: 37.3671,
      radius: 2000,
      size: 3,
      needsClarification: false
    });
  });

  it.each([
    ['모요야 정자역 근처 술집 추천해줘', { query: '정자역 술집', categoryLabel: '술집', categoryGroupCode: undefined }],
    ['모요야 정자역 근처 꽃집 찾아줘', { query: '정자역 꽃집', categoryLabel: '꽃집', categoryGroupCode: undefined }],
    ['모요야 정자역 근처 약국 찾아줘', { query: '정자역 약국', categoryLabel: '약국', categoryGroupCode: 'PM9' }],
    ['모요야 정자역 근처 편의점 찾아줘', { query: '정자역 편의점', categoryLabel: '편의점', categoryGroupCode: 'CS2' }],
    ['모요야 정자역 근처 마트 찾아줘', { query: '정자역 마트', categoryLabel: '마트', categoryGroupCode: 'MT1' }],
    ['모요야 정자역 근처 산책할 공원 추천해줘', { query: '정자역 공원', categoryLabel: '공원', categoryGroupCode: 'AT4' }],
    ['모요야 정자역 근처 전시 볼만한 곳 찾아줘', { query: '정자역 전시', categoryLabel: '전시', categoryGroupCode: 'CT1' }],
    ['모요야 정자역 근처 회식 장소 추천해줘', { query: '정자역 회식·모임', categoryLabel: '회식·모임', categoryGroupCode: undefined }],
    ['모요야 정자역 근처 선물 살만한 곳 찾아줘', { query: '정자역 선물샵', categoryLabel: '선물샵', categoryGroupCode: undefined }],
    ['모요야 정자역 근처 노래방 추천해줘', { query: '정자역 노래방', categoryLabel: '노래방', categoryGroupCode: undefined }],
    ['모요야 정자역 근처 볼링장 추천해줘', { query: '정자역 볼링장', categoryLabel: '볼링장', categoryGroupCode: undefined }],
    ['모요야 정자역 근처 방탈출 찾아줘', { query: '정자역 방탈출', categoryLabel: '방탈출', categoryGroupCode: undefined }],
    ['모요야 정자역 근처 안경점 찾아줘', { query: '정자역 안경점', categoryLabel: '안경점', categoryGroupCode: undefined }]
  ])('turns common group-room place request into a precise query: %s', (userText, expected) => {
    const query = resolveMoyoPlaceQuery(userText);

    expect(query).toMatchObject({
      ...expected,
      detectedLocation: '정자역',
      radius: expect.any(Number),
      size: 3,
      needsClarification: false
    });
  });

  it('turns midpoint movie chat into a coordinate midpoint query from both member locations', () => {
    const query = resolveMoyoPlaceQuery('모요야 동대문구 정자 사이 중간지점에서 영화 볼만한 곳 알려줘');

    expect(query).toMatchObject({
      query: '동대문구-정자역 중간 영화관',
      categoryGroupCode: 'CT1',
      detectedLocation: '동대문구-정자역 중간',
      originLabels: ['동대문구', '정자역'],
      x: 127.07395,
      y: 37.470749999999995,
      radius: 8000,
      size: 3,
      needsClarification: false
    });
  });

  it('turns two member locations into a coordinate midpoint search', () => {
    const query = resolveMoyoPlaceQuery('모요야 회기역 정자역 중간 근처 지점의 극장 추천해줘');

    expect(query).toMatchObject({
      query: '회기역-정자역 중간 영화관',
      categoryGroupCode: 'CT1',
      categoryLabel: '영화관',
      detectedLocation: '회기역-정자역 중간',
      originLabels: ['회기역', '정자역'],
      x: 127.0834741846365,
      y: 37.478448109830055,
      radius: 8000,
      size: 3,
      needsClarification: false
    });
    expect(query.reason).toContain('회기역, 정자역 출발지의 좌표 평균');
    expect(query.fallbackQueries?.map((item) => item.query)).toContain('강남 영화관');
    expect(query.fallbackQueries?.map((item) => item.query)).toContain('잠실 영화관');
  });

  it('turns station midpoint cafe chats into a coordinate midpoint search', () => {
    const query = resolveMoyoPlaceQuery('모요야 별내역 회기역 중간 카페 추천해줘');

    expect(query).toMatchObject({
      query: '별내역-회기역 중간 카페',
      categoryGroupCode: 'CE7',
      categoryLabel: '카페',
      detectedLocation: '별내역-회기역 중간',
      originLabels: ['별내역', '회기역'],
      radius: 5000,
      size: 3,
      needsClarification: false
    });
    expect(query.x).toBeCloseTo(127.0924741846365);
    expect(query.y).toBeCloseTo(37.61589810983005);
    expect(query.reason).toContain('별내역, 회기역 출발지의 좌표 평균');
  });

  it('keeps midpoint cafe constraints in the main search query instead of only fallback searches', () => {
    const query = resolveMoyoPlaceQuery('모요야 별내역 망우역 중간 카페 추천해줘 조용한 콘센트');

    expect(query).toMatchObject({
      query: '별내역-망우역 중간 조용한 콘센트 카페',
      categoryGroupCode: 'CE7',
      categoryLabel: '카페',
      detectedLocation: '별내역-망우역 중간',
      originLabels: ['별내역', '망우역'],
      constraints: ['조용한 분위기', '작업/콘센트'],
      radius: 5000,
      size: 3,
      needsClarification: false
    });
  });

  it('treats two station names without explicit midpoint wording as a group meetup search', () => {
    const query = resolveMoyoPlaceQuery('모요야 별내역 망우역 근처 카페');

    expect(query).toMatchObject({
      query: '별내역-망우역 중간 카페',
      categoryGroupCode: 'CE7',
      categoryLabel: '카페',
      detectedLocation: '별내역-망우역 중간',
      originLabels: ['별내역', '망우역'],
      radius: 5000,
      size: 3,
      needsClarification: false
    });
    expect(query.reason).toContain('별내역, 망우역 출발지의 좌표 평균');
  });

  it('treats natural laptop and quiet-place wording as a cafe meetup search', () => {
    const query = resolveMoyoPlaceQuery('모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나');

    expect(query).toMatchObject({
      query: '별내역-망우역 중간 조용한 콘센트 카페',
      categoryGroupCode: 'CE7',
      categoryLabel: '카페',
      detectedLocation: '별내역-망우역 중간',
      originLabels: ['별내역', '망우역'],
      radius: 5000,
      size: 3,
      needsClarification: false
    });
  });

  it('keeps building lookup as a precise keyword search instead of a food fallback', () => {
    const query = resolveMoyoPlaceQuery('모요야 강남 파이낸스센터 건물 찾아줘');

    expect(query).toMatchObject({
      query: '강남 파이낸스센터',
      detectedLocation: '강남',
      needsClarification: false
    });
    expect(query.categoryGroupCode).toBeUndefined();
  });

  it('keeps detailed building names with neighborhood-level areas', () => {
    const query = resolveMoyoPlaceQuery('모요야 성수동 디올 건물 찾아줘');

    expect(query).toMatchObject({
      query: '성수동 디올',
      detectedLocation: '성수동',
      categoryLabel: '건물',
      needsClarification: false
    });
    expect(query.categoryGroupCode).toBeUndefined();
  });

  it('turns parking requests into Kakao category searches around known areas', () => {
    const query = resolveMoyoPlaceQuery('모요야 판교 근처 주차장 찾아줘');

    expect(query).toMatchObject({
      query: '판교 주차장',
      categoryGroupCode: 'PK6',
      categoryLabel: '주차장',
      detectedLocation: '판교',
      x: 127.1112,
      y: 37.3947,
      radius: 2500,
      size: 3,
      needsClarification: false
    });
  });

  it('turns hospital requests into Kakao category searches around known areas', () => {
    const query = resolveMoyoPlaceQuery('모요야 종로 근처 병원 알려줘');

    expect(query).toMatchObject({
      query: '종로 병원',
      categoryGroupCode: 'HP8',
      categoryLabel: '병원',
      detectedLocation: '종로',
      x: 126.9816,
      y: 37.5704,
      radius: 2500,
      size: 3,
      needsClarification: false
    });
  });

  it('turns blossom sightseeing requests into broad keyword searches around a city', () => {
    const query = resolveMoyoPlaceQuery('모요야 대구 근처 벚꽃구경 장소 추천해줘');

    expect(query).toMatchObject({
      query: '대구 벚꽃 명소',
      categoryLabel: '벚꽃 명소',
      detectedLocation: '대구',
      radius: 12000,
      size: 3,
      needsClarification: false
    });
    expect(query.categoryGroupCode).toBeUndefined();
  });

  it('turns hot-place sightseeing requests into broad keyword searches around a city', () => {
    const query = resolveMoyoPlaceQuery('모요야 부산 핫플 놀러갈만한 곳 추천해줘');

    expect(query).toMatchObject({
      query: '부산 가볼만한 곳',
      categoryLabel: '핫플',
      detectedLocation: '부산',
      radius: 10000,
      size: 3,
      needsClarification: false
    });
    expect(query.categoryGroupCode).toBeUndefined();
  });

  it('turns station-nearby theater requests into a Kakao Local category search around that station', () => {
    const query = resolveMoyoPlaceQuery('모요야 회기역 근처 극장 추천해줘');

    expect(query).toMatchObject({
      query: '회기역 영화관',
      categoryGroupCode: 'CT1',
      categoryLabel: '영화관',
      detectedLocation: '회기역',
      x: 127.058048369273,
      y: 37.5897962196601,
      radius: 3000,
      size: 3,
      needsClarification: false
    });
  });

  it('turns free-form nearby category requests into keyword searches instead of asking for clarification', () => {
    const query = resolveMoyoPlaceQuery('모요야 을지로입구역 근처 조용한 카페 추천해줘');

    expect(query).toMatchObject({
      query: '을지로입구역 조용한 카페',
      categoryLabel: '카페',
      detectedLocation: '을지로입구역',
      radius: 2000,
      size: 3,
      needsClarification: false
    });
    expect(query.x).toBeUndefined();
    expect(query.y).toBeUndefined();
  });

  it('asks for a location when a place request has no usable area', () => {
    const query = resolveMoyoPlaceQuery('모요야 맛집 추천해줘');

    expect(query).toMatchObject({
      query: '맛집',
      needsClarification: true,
      clarificationQuestion: '어느 지역 근처로 찾을까요? 예: 강남역 맛집, 성수 카페, 동대문구와 정자 사이 영화관'
    });
  });

  it('calls Kakao Local keyword search with REST key only on the client boundary', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '합정 말랑식당',
            road_address_name: '서울 마포구 양화로 45',
            address_name: '서울 마포구 합정동 1',
            distance: '418',
            place_url: 'https://place.map.kakao.com/1',
            category_name: '음식점 > 한식',
            x: '126.9135',
            y: '37.5497'
          }
        ]
      })
    });
    const client = createKakaoLocalClient({ restApiKey: 'server-only-key', fetcher });

    const cards = await client.searchKeyword({ query: '합정 맛집', x: 126.9135, y: 37.5497, radius: 2000, size: 3 });

    expect(fetcher).toHaveBeenCalledWith(
      'https://dapi.kakao.com/v2/local/search/keyword.json?query=%ED%95%A9%EC%A0%95+%EB%A7%9B%EC%A7%91&x=126.9135&y=37.5497&radius=2000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
    expect(cards[0].title).toBe('합정 말랑식당');
  });

  it('uses Kakao category search when category and coordinates are available', async () => {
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
            category_name: '문화,예술 > 영화,영상 > 영화관 > CGV',
            x: '127.0384',
            y: '37.5615'
          }
        ]
      })
    });
    const client = createKakaoLocalClient({ restApiKey: 'server-only-key', fetcher });

    const cards = await client.searchCategory({ categoryGroupCode: 'CT1', x: 127.0384, y: 37.5615, radius: 3000, size: 3 });

    expect(fetcher).toHaveBeenCalledWith(
      'https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CT1&x=127.0384&y=37.5615&radius=3000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
    expect(cards[0].title).toBe('CGV 왕십리');
  });

  it('returns MOYO recommendation cards and source metadata from Kakao results', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '합정 말랑식당',
            road_address_name: '서울 마포구 양화로 45',
            address_name: '서울 마포구 합정동 1',
            distance: '418',
            place_url: 'https://place.map.kakao.com/1',
            category_name: '음식점 > 한식',
            x: '126.9135',
            y: '37.5497'
          }
        ]
      })
    });

    const result = await recommendMoyoPlaces('모요야 강남이랑 홍대 중간 맛집 추천해줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.reason).toContain('합정');
    expect(result.cards).toHaveLength(1);
  });

  it('returns a clarification result without calling Kakao Local when location is missing', async () => {
    const fetcher = vi.fn();

    const result = await recommendMoyoPlaces('모요야 맛집 추천해줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('needs-clarification');
    expect(result.reason).toContain('어느 지역');
    expect(result.cards).toHaveLength(0);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('falls back to demo cards when REST key is not available', async () => {
    const result = await recommendMoyoPlaces('모요야 강남 근처 맛집 추천해줘', {
      restApiKey: ''
    });

    expect(result.source).toBe('demo-fallback');
    expect(result.cards).toHaveLength(3);
    expect(result.cards[0].title).toContain('강남');
  });

  it('breaks a general 맛집 request into cuisine categories (한식·중식·일식·양식·분식·고기)', async () => {
    const fetcher = vi.fn().mockImplementation((url: string) => {
      const q = new URL(url).searchParams.get('query') ?? '';
      const cuisine = ['한식', '중식', '일식', '양식', '분식', '고깃집'].find((c) => q.includes(c)) ?? '한식';
      const category = cuisine === '고깃집' ? '음식점 > 한식 > 육류,고기' : `음식점 > ${cuisine}`;
      return Promise.resolve({
        ok: true,
        json: async () => ({
          documents: [{
            place_name: `강남 ${cuisine}맛집`,
            road_address_name: '서울 강남구 테헤란로 1',
            address_name: '서울 강남구 역삼동 1',
            distance: '250',
            place_url: 'https://place.map.kakao.com/x',
            category_name: category,
            x: '127.0276',
            y: '37.4979'
          }]
        })
      });
    });

    const result = await recommendMoyoPlaces('모요야 강남 맛집 추천해줘', { restApiKey: 'k', fetcher });

    const labels = new Set(result.cards.map((card) => card.groupLabel));
    expect(labels.size).toBeGreaterThanOrEqual(3);
    expect(result.cards.some((card) => card.groupLabel === '한식')).toBe(true);
    expect(result.cards.some((card) => card.groupLabel === '일식')).toBe(true);
  });

  it('breaks a 데이트 request into themed sub-categories (맛집·카페·전시·영화·야경)', async () => {
    const fetcher = vi.fn().mockImplementation((url: string) => {
      const q = new URL(url).searchParams.get('query') ?? '';
      const category = q.includes('전시') ? '문화,예술 > 전시관'
        : q.includes('영화관') ? '문화,예술 > 영화관'
        : q.includes('카페') ? '음식점 > 카페'
        : q.includes('야경') ? '여행 > 관광,명소'
        : '음식점 > 한식';
      return Promise.resolve({
        ok: true,
        json: async () => ({
          documents: [{
            place_name: `성수 ${q.split(' ').pop()}`,
            road_address_name: '서울 성동구 1', address_name: '서울 성동구 1',
            distance: '300', place_url: 'https://place.map.kakao.com/z',
            category_name: category, x: '127.0565', y: '37.5446'
          }]
        })
      });
    });

    const result = await recommendMoyoPlaces('모요야 성수 데이트 코스 추천해줘', { restApiKey: 'k', fetcher });

    expect(result.query.categoryLabel).toBe('데이트');
    expect(new Set(result.cards.map((card) => card.groupLabel)).size).toBeGreaterThanOrEqual(3);
  });

  it('does NOT cuisine-categorize when a specific cuisine or constraint is given', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [{
          place_name: '강남 스시집', road_address_name: '서울 강남구 1', address_name: '서울 강남구 1',
          distance: '100', place_url: 'https://place.map.kakao.com/y', category_name: '음식점 > 일식 > 초밥,롤', x: '127.02', y: '37.49'
        }]
      })
    });

    await recommendMoyoPlaces('모요야 강남 일식 맛집 추천해줘', { restApiKey: 'k', fetcher });

    // 특정 메뉴(일식)면 cuisine 다중검색을 하지 않으므로 호출이 적다(6회 미만).
    expect(fetcher.mock.calls.length).toBeLessThan(6);
  });

  it('does not expose internal fallback labels in demo cards', async () => {
    const result = await recommendMoyoPlaces('모요야 판교 근처 주차장 찾아줘', {
      restApiKey: ''
    });

    expect(result.source).toBe('demo-fallback');
    expect(result.cards).toHaveLength(3);
    expect(result.cards.map((card) => card.meta).join(' ')).not.toContain('fallback');
    expect(result.cards.map((card) => card.meta).join(' ')).not.toContain('Kakao Local fallback');
    expect(result.cards.map((card) => card.meta).join(' ')).not.toContain('데모 후보');
  });

  it('falls back to area-specific cafe cards for Seongsu cafe requests', async () => {
    const result = await recommendMoyoPlaces('모요야 성수 근처 카페 추천해줘', {
      restApiKey: ''
    });

    expect(result.source).toBe('demo-fallback');
    expect(result.cards[0].title).toContain('성수');
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('강남역 말랑식당');
  });

  it('falls back to building-specific cards for detailed building lookups', async () => {
    const result = await recommendMoyoPlaces('모요야 성수동 디올 건물 찾아줘', {
      restApiKey: ''
    });

    expect(result.source).toBe('demo-fallback');
    expect(result.cards[0].title).toContain('성수동 디올');
    expect(result.cards.map((card) => card.subtitle).join(' ')).toContain('건물');
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('성수 말랑카페');
  });

  it('does not call Kakao Local for category requests without an area', async () => {
    const fetcher = vi.fn();

    const result = await recommendMoyoPlaces('모요야 주차장 찾아줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('needs-clarification');
    expect(result.query.categoryLabel).toBe('주차장');
    expect(result.reason).toContain('어느 지역');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('calls Kakao Local for station-nearby theater requests instead of asking for clarification', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '롯데시네마 청량리',
            road_address_name: '서울 동대문구 왕산로 214',
            address_name: '서울 동대문구 전농동',
            distance: '2100',
            place_url: 'https://place.map.kakao.com/theater',
            category_name: '문화,예술 > 영화관',
            x: '127.0488',
            y: '37.5806'
          }
        ]
      })
    });

    const result = await recommendMoyoPlaces('모요야 회기역 근처 극장 추천해줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.query.detectedLocation).toBe('회기역');
    expect(result.cards[0].title).toBe('롯데시네마 청량리');
    expect(fetcher).toHaveBeenCalledWith(
      'https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CT1&x=127.058048369273&y=37.5897962196601&radius=3000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
  });

  it('filters theater requests to actual cinemas and broadens Jeongja searches when nearby culture results are irrelevant', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '한생연 마이크로과학관',
              road_address_name: '경기 성남시 분당구 성남대로 381',
              address_name: '경기 성남시 분당구 정자동',
              distance: '373',
              place_url: 'https://place.map.kakao.com/science',
              category_name: '문화,예술 > 문화시설 > 과학관',
              x: '127.107',
              y: '37.365'
            },
            {
              place_name: '계원예술고등학교 벽강예술관',
              road_address_name: '경기 성남시 분당구 불정로 100',
              address_name: '경기 성남시 분당구 정자동',
              distance: '1064',
              place_url: 'https://place.map.kakao.com/hall',
              category_name: '문화,예술 > 문화시설 > 공연장,연극극장',
              x: '127.109',
              y: '37.371'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '메가박스 분당',
              road_address_name: '경기 성남시 분당구 황새울로 332',
              address_name: '경기 성남시 분당구 서현동',
              distance: '2378',
              place_url: 'https://place.map.kakao.com/megabox-bundang',
              category_name: '문화,예술 > 영화,영상 > 영화관 > 메가박스',
              x: '127.123',
              y: '37.385'
            },
            {
              place_name: 'CGV 서현',
              road_address_name: '경기 성남시 분당구 서현로180번길 19',
              address_name: '경기 성남시 분당구 서현동',
              distance: '2524',
              place_url: 'https://place.map.kakao.com/cgv-seohyeon',
              category_name: '문화,예술 > 영화,영상 > 영화관 > CGV',
              x: '127.124',
              y: '37.386'
            },
            {
              place_name: 'CGV 야탑',
              road_address_name: '경기 성남시 분당구 성남대로925번길 16',
              address_name: '경기 성남시 분당구 야탑동',
              distance: '5411',
              place_url: 'https://place.map.kakao.com/cgv-yatap',
              category_name: '문화,예술 > 영화,영상 > 영화관 > CGV',
              x: '127.129',
              y: '37.411'
            },
            {
              place_name: 'CGV 판교',
              road_address_name: '경기 성남시 분당구 판교역로146번길 20',
              address_name: '경기 성남시 분당구 백현동',
              distance: '2936',
              place_url: 'https://place.map.kakao.com/cgv-pangyo',
              category_name: '문화,예술 > 영화,영상 > 영화관 > CGV',
              x: '127.112',
              y: '37.394'
            }
          ]
        })
      });

    const result = await recommendMoyoPlaces('모요야 정자역 근처 극장 추천해줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.query.detectedLocation).toBe('정자역');
    expect(result.cards.map((card) => card.title)).toEqual(['메가박스 분당', 'CGV 서현', 'CGV 판교']);
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('과학관');
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      'https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CT1&x=127.1089&y=37.3671&radius=3000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      'https://dapi.kakao.com/v2/local/search/keyword.json?query=%EB%B6%84%EB%8B%B9+%EC%98%81%ED%99%94%EA%B4%80&x=127.1089&y=37.3671&radius=10000&size=10&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
  });

  it('filters natural quiet cafe meetup results away from kid cafes and manga cafes', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '서울형키즈카페 망우본동점',
              road_address_name: '서울 중랑구 용마산로 670',
              address_name: '서울 중랑구 망우동',
              distance: '1338',
              place_url: 'https://place.map.kakao.com/kids',
              category_name: '가정,생활 > 유아 > 놀이시설 > 키즈카페',
              x: '127.1016',
              y: '37.6105'
            },
            {
              place_name: '카페브릭',
              road_address_name: '서울 중랑구 신내역로1길 127-11',
              address_name: '서울 중랑구 신내동',
              distance: '329',
              place_url: 'https://place.map.kakao.com/brick',
              category_name: '음식점 > 카페',
              x: '127.1086',
              y: '37.6178'
            },
            {
              place_name: '벌툰 파리지앵 구리갈매점',
              road_address_name: '경기 구리시 산마루로 19',
              address_name: '경기 구리시 갈매동',
              distance: '1370',
              place_url: 'https://place.map.kakao.com/manga',
              category_name: '가정,생활 > 여가시설 > 만화방 > 만화카페',
              x: '127.1166',
              y: '37.6317'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '컴포즈커피 망우역점',
              road_address_name: '서울 중랑구 망우로 418',
              address_name: '서울 중랑구 망우동',
              distance: '620',
              place_url: 'https://place.map.kakao.com/compose',
              category_name: '음식점 > 카페 > 커피전문점',
              x: '127.096',
              y: '37.599'
            },
            {
              place_name: '투썸플레이스 신내점',
              road_address_name: '서울 중랑구 신내로 225',
              address_name: '서울 중랑구 신내동',
              distance: '910',
              place_url: 'https://place.map.kakao.com/twosome',
              category_name: '음식점 > 카페 > 커피전문점',
              x: '127.099',
              y: '37.612'
            }
          ]
        })
      })
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          documents: []
        })
      });

    const result = await recommendMoyoPlaces('모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.query.detectedLocation).toBe('별내역-망우역 중간');
    expect(result.cards.map((card) => card.title)).toEqual([
      '카페브릭',
      '컴포즈커피 망우역점',
      '투썸플레이스 신내점'
    ]);
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('키즈카페');
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('벌툰');
  });

  it('recommends actual cinemas around the midpoint of group member locations', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '세라믹팔레스홀',
              road_address_name: '서울 강남구 일원로 90',
              address_name: '서울 강남구 일원동',
              distance: '800',
              place_url: 'https://place.map.kakao.com/hall',
              category_name: '문화,예술 > 문화시설 > 공연장,연극극장',
              x: '127.0819',
              y: '37.4855'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: 'CGV 강남',
              road_address_name: '서울 강남구 강남대로 438',
              address_name: '서울 강남구 역삼동',
              distance: '5667',
              place_url: 'https://place.map.kakao.com/cgv-gangnam',
              category_name: '문화,예술 > 영화,영상 > 영화관 > CGV',
              x: '127.026391177132',
              y: '37.5016573944824'
            },
            {
              place_name: '롯데시네마 도곡',
              road_address_name: '서울 강남구 남부순환로 2753',
              address_name: '서울 강남구 도곡동',
              distance: '3368',
              place_url: 'https://place.map.kakao.com/lotte-dogok',
              category_name: '문화,예술 > 영화,영상 > 영화관 > 롯데시네마',
              x: '127.047105267661',
              y: '37.4874745085255'
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          documents: [
            {
              place_name: '모노플렉스 바이 이비스스타일 앰배서더 강남',
              road_address_name: '서울 강남구 삼성로 431',
              address_name: '서울 강남구 대치동',
              distance: '3000',
              place_url: 'https://place.map.kakao.com/mono',
              category_name: '문화,예술 > 영화,영상 > 영화관',
              x: '127.057066647808',
              y: '37.5051100237004'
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
            }
          ]
        })
      });

    const result = await recommendMoyoPlaces('모요야 회기역 정자역 중간 근처 지점의 극장 추천해줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.query.originLabels).toEqual(['회기역', '정자역']);
    expect(result.cards.map((card) => card.title)).toEqual(['롯데시네마 도곡', '롯데시네마 월드타워', 'CGV 강남']);
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('세라믹팔레스홀');
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('모노플렉스');
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      'https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CT1&x=127.0834741846365&y=37.478448109830055&radius=8000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
  });

  it('recommends blossom sightseeing places with Kakao links instead of asking for clarification', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '이월드',
            road_address_name: '대구 달서구 두류공원로 200',
            address_name: '대구 달서구 두류동',
            distance: '',
            place_url: 'https://place.map.kakao.com/eworld',
            category_name: '여행 > 관광,명소 > 테마파크',
            x: '128.5635',
            y: '35.8532'
          },
          {
            place_name: '앞산공원',
            road_address_name: '대구 남구 앞산순환로 574-87',
            address_name: '대구 남구 대명동',
            distance: '',
            place_url: 'https://place.map.kakao.com/apsan',
            category_name: '여행 > 관광,명소 > 도시,테마공원',
            x: '128.5866',
            y: '35.8327'
          }
        ]
      })
    });

    const result = await recommendMoyoPlaces('모요야 대구 근처 벚꽃구경 장소 추천해줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.query.detectedLocation).toBe('대구');
    expect(result.cards.map((card) => card.title)).toEqual(['이월드', '앞산공원']);
    expect(fetcher).toHaveBeenCalledWith(
      'https://dapi.kakao.com/v2/local/search/keyword.json?query=%EB%8C%80%EA%B5%AC+%EB%B2%9A%EA%BD%83+%EB%AA%85%EC%86%8C&x=128.6014&y=35.8714&radius=12000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
  });

  it('enriches Kakao tourism results with TourAPI representative images', async () => {
    const kakaoFetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '이월드',
            road_address_name: '대구 달서구 두류공원로 200',
            address_name: '대구 달서구 두류동',
            distance: '8100',
            place_url: 'https://place.map.kakao.com/10821532',
            category_name: '여행 > 관광,명소 > 테마파크',
            x: '128.5635',
            y: '35.8532'
          }
        ]
      })
    });
    const tourApiFetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        response: {
          body: {
            items: {
              item: [
                {
                  title: '이월드',
                  addr1: '대구 달서구 두류공원로 200',
                  contentid: '128162',
                  contenttypeid: '12',
                  firstimage: 'https://cdn.visitkorea.or.kr/img/e-world.jpg',
                  firstimage2: 'https://cdn.visitkorea.or.kr/img/e-world-thumb.jpg',
                  mapx: '128.5635',
                  mapy: '35.8532'
                }
              ]
            }
          }
        }
      })
    });

    const result = await recommendMoyoPlaces('모요야 대구 근처 벚꽃구경 장소 추천해줘', {
      restApiKey: 'server-only-key',
      tourApiServiceKey: 'tour-service-key',
      fetcher: kakaoFetcher,
      tourApiFetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.cards[0]).toMatchObject({
      title: '이월드',
      subtitle: '대구 달서구 두류공원로 200',
      meta: '8100m · 여행 > 관광,명소 > 테마파크',
      imageUrl: 'https://cdn.visitkorea.or.kr/img/e-world.jpg',
      thumbnailUrl: 'https://cdn.visitkorea.or.kr/img/e-world-thumb.jpg',
      x: 128.5635,
      y: 35.8532
    });
    expect(kakaoFetcher).toHaveBeenCalledWith(
      'https://dapi.kakao.com/v2/local/search/keyword.json?query=%EB%8C%80%EA%B5%AC+%EB%B2%9A%EA%BD%83+%EB%AA%85%EC%86%8C&x=128.6014&y=35.8714&radius=12000&size=3&sort=distance',
      {
        method: 'GET',
        headers: {
          Authorization: 'KakaoAK server-only-key'
        }
      }
    );
    expect(tourApiFetcher).toHaveBeenCalledWith(
      'https://apis.data.go.kr/B551011/KorService2/searchKeyword2?serviceKey=tour-service-key&MobileOS=WEB&MobileApp=MOYO&_type=json&numOfRows=3&pageNo=1&arrange=O&contentTypeId=12&keyword=%EC%9D%B4%EC%9B%94%EB%93%9C',
      { method: 'GET' }
    );
  });

  it('keeps Kakao Local tourism results when TourAPI has no matching images', async () => {
    const tourApiFetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        response: {
          body: {
            items: ''
          }
        }
      })
    });
    const kakaoFetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: '광안리해수욕장',
            road_address_name: '부산 수영구 광안해변로 219',
            address_name: '부산 수영구 광안동',
            distance: '1200',
            place_url: 'https://place.map.kakao.com/gwangalli',
            category_name: '여행 > 관광,명소 > 해수욕장,해변',
            x: '129.1187',
            y: '35.1532'
          }
        ]
      })
    });

    const result = await recommendMoyoPlaces('모요야 부산 핫플 놀러갈만한 곳 추천해줘', {
      restApiKey: 'server-only-key',
      tourApiServiceKey: 'tour-service-key',
      fetcher: kakaoFetcher,
      tourApiFetcher
    });

    expect(result.source).toBe('kakao-local');
    expect(result.cards[0].title).toBe('광안리해수욕장');
    expect(result.cards[0].groupLabel).toBe('바다/명소');
    expect(result.cards[0].imageUrl).toBeUndefined();
    expect(tourApiFetcher).toHaveBeenCalledOnce();
    expect(kakaoFetcher).toHaveBeenCalledTimes(5);
  });

  it('normalizes hot-place requests to tourism results instead of business names containing hotplace', async () => {
    const fetcher = vi.fn().mockResolvedValue({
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
            place_name: '핫플레이스PC',
            road_address_name: '부산 해운대구 선수촌로 96',
            address_name: '부산 해운대구 반여동',
            distance: '',
            place_url: 'https://place.map.kakao.com/pcbang',
            category_name: '가정,생활 > 여가시설 > 게임방,PC방',
            x: '129.123',
            y: '35.2'
          }
        ]
      })
    });

    const result = await recommendMoyoPlaces('모요야 부산 핫플 놀러갈만한 곳 추천해줘', {
      restApiKey: 'server-only-key',
      fetcher
    });

    expect(result.cards.map((card) => card.title)).toEqual(['광안리해수욕장']);
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('핫플레이스PC');
  });

  it('returns grouped fallback cards for broad hot-place requests when REST key is absent', async () => {
    const result = await recommendMoyoPlaces('모요야 부산 핫플 놀러갈만한 곳 추천해줘', {
      restApiKey: ''
    });

    expect(result.source).toBe('demo-fallback');
    expect(result.cards.map((card) => card.groupLabel)).toEqual([
      '바다/명소',
      '맛집',
      '카페',
      '산책/야경',
      '놀거리'
    ]);
    expect(result.cards.map((card) => card.title).join(' ')).toContain('부산 대표 명소');
    expect(result.cards.map((card) => card.title).join(' ')).toContain('부산 로컬 맛집');
    expect(result.cards.map((card) => card.title).join(' ')).not.toContain('강남역 말랑식당');
  });

  it('builds linked itinerary slots for day trip, one-night, and two-night travel courses', async () => {
    const cases = [
      { text: '모요야 부산 당일 여행 코스 짜줘', days: 1, label: '당일' },
      { text: '모요야 부산 1박2일 여행 코스 짜줘', days: 2, label: '1박 2일' },
      { text: '모요야 부산 2박3일 여행 코스 짜줘', days: 3, label: '2박 3일' }
    ];

    for (const item of cases) {
      const result = await recommendMoyoItinerary(item.text, {
        restApiKey: 'server-only-key',
        fetcher: createItineraryFetcher()
      });

      expect(result.source).toBe('kakao-local');
      expect(result.query.label).toBe(item.label);
      expect(result.days).toHaveLength(item.days);

      for (const day of result.days) {
        expect(day.slots.map((slot) => slot.label)).toEqual(['오전', '점심', '오후', '카페', '저녁', '야경']);
        expect(day.slots.every((slot) => slot.place.url.startsWith('https://place.map.kakao.com/'))).toBe(true);
      }
    }
  });
});
