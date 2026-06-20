import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { addBirthday, createMoyo } from '../domain/moyo';
import { createMoyoHttpApp } from './moyoServer';
import { InMemoryMoyoStore } from './moyoStore';
import { createMemoryMapSvg } from './memoryMapImage';
import { createPlaceMapSvg } from './placeMapImage';
import { createCustomMoyoSvg } from './customMoyoImage';

/** 카드 엔드포인트는 이제 PNG를 반환한다. PNG 매직바이트 확인. */
const isPng = (body: unknown): boolean => Buffer.isBuffer(body) && body.subarray(0, 4).toString('hex') === '89504e47';

async function callTalkToMoyo(app: ReturnType<typeof createMoyoHttpApp>, roomId: string, userText: string, today: string) {
  return request(app)
    .post('/mcp')
    .set('Accept', 'application/json, text/event-stream')
    .send({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'talk_to_moyo', arguments: { roomId, userText, today } }
    });
}

describe('MOYO HTTP and MCP server', () => {
  it('exposes a health check for deployment probes', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      service: 'moyo-mcp',
      kakaoLocalConfigured: false,
      tourApiConfigured: false,
      llmIntentConfigured: false,
      persistenceConfigured: false
    });
  });

  it('reports persistenceConfigured when a durable store is wired', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', persistenceConfigured: true });

    const response = await request(app).get('/health');

    expect(response.body.persistenceConfigured).toBe(true);
  });

  it('exposes the same health payload under /api/health for serverless deployments', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: 'server-only-key' });

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      service: 'moyo-mcp',
      kakaoLocalConfigured: true,
      tourApiConfigured: false,
      llmIntentConfigured: false,
      persistenceConfigured: false
    });
  });

  it('allows configured public tunnel hosts for PlayMCP registration', async () => {
    const app = createMoyoHttpApp({
      kakaoRestApiKey: '',
      allowedHosts: ['moyo.example.trycloudflare.com']
    });

    const response = await request(app)
      .get('/health')
      .set('Host', 'moyo.example.trycloudflare.com');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });

  it('responds to talk-to-moyo API with fallback cards when Kakao key is absent', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 강남이랑 홍대 중간 맛집 추천해줘',
        today: '2026-08-12'
      });

    expect(response.status).toBe(200);
    expect(response.body.intent).toBe('midpoint_recommendation');
    expect(response.body.xpDelta).toBe(6);
    expect(response.body.placeSource).toBe('demo-fallback');
    expect(response.body.cards[0].title).toBe('합정 말랑식당');
  });

  it('uses the submitted MOYO snapshot so server-backed phone chats keep growth state', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 강남이랑 홍대 중간 맛집 추천해줘',
        today: '2026-08-12',
        moyo: {
          ...createMoyo('room-1', '2026-08-01'),
          experience: 40
        }
      });

    expect(response.status).toBe(200);
    expect(response.body.xpDelta).toBe(6);
    expect(response.body.updatedMoyo.experience).toBe(46);
    expect(response.body.updatedMoyo.createdAt).toBe('2026-08-01');
  });

  it('passes optional participants through talk-to-moyo API schedule drafts', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 토요일 저녁 정자역에서 영화 보고 밥 먹자',
        today: '2026-08-12',
        participants: ['민수', '지현', '대표님']
      });

    expect(response.status).toBe(200);
    expect(response.body.intent).toBe('schedule');
    expect(response.body.bubbleText).toContain('참석자: 민수, 지현, 대표님');
    expect(response.body.bubbleText).not.toContain('참석자: 단톡방 멤버');
  });

  it('uses the configured LLM intent analyzer for talk-to-moyo API requests', async () => {
    const intentAnalyzer = vi.fn().mockResolvedValue({
      intent: 'midpoint_recommendation',
      confidence: 0.95,
      rewrittenUserText: '모요야 별내역 망우역 중간 카페 추천해줘',
      entities: {
        origins: ['별내역', '망우역'],
        category: '카페'
      }
    });
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', intentAnalyzer });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나',
        today: '2026-08-12'
      });

    expect(response.status).toBe(200);
    expect(intentAnalyzer).toHaveBeenCalledOnce();
    expect(response.body.intent).toBe('midpoint_recommendation');
    expect(response.body.intentAnalysis.rewrittenUserText).toBe('모요야 별내역 망우역 중간 카페 추천해줘');
    expect(response.body.bubbleText).toContain('별내역-망우역 중간');
    expect(response.body.bubbleText).not.toContain('강남역 말랑식당');
  });

  it('uses previous place context for follow-up API place refinements', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 조용하고 콘센트 있는 카페 위주로 다시 찾아줘',
        today: '2026-08-12',
        previousPlaceQuery: {
          query: '별내역-망우역 중간 카페',
          detectedLocation: '별내역-망우역 중간',
          originLabels: ['별내역', '망우역'],
          categoryLabel: '카페'
        }
      });

    expect(response.status).toBe(200);
    expect(response.body.intent).toBe('midpoint_recommendation');
    expect(response.body.placeQuery.originLabels).toEqual(['별내역', '망우역']);
    expect(response.body.placeQuery.constraints).toEqual(['조용한 분위기', '작업/콘센트']);
    expect(response.body.cards[0].title).toContain('콘센트 스터디카페');
    expect(response.body.bubbleText).not.toContain('어느 지역 근처로 찾을까요?');
  });

  it('remembers the previous API place query per room when follow-up calls omit previousPlaceQuery', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 별내역 망우역 중간 카페 추천해줘',
        today: '2026-08-12'
      });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 거기서 조용하고 콘센트 있는 곳으로 다시 찾아줘',
        today: '2026-08-12'
      });

    expect(response.status).toBe(200);
    expect(response.body.intent).toBe('midpoint_recommendation');
    expect(response.body.placeQuery.originLabels).toEqual(['별내역', '망우역']);
    expect(response.body.placeQuery.constraints).toEqual(['조용한 분위기', '작업/콘센트']);
    expect(response.body.bubbleText).toContain('별내역 · 망우역 출발지를 기준으로');
    expect(response.body.bubbleText).not.toContain('어느 지역 근처로 찾을까요?');
  });

  it('serves the MOYO image asset for clients that render public image URLs', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app).get('/assets/moyo-playmcp-icon.png');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('image/png');
    expect(response.body.length).toBeGreaterThan(1000);
  });

  it('uses Kakao Local when a server-side REST key and fetcher are provided', async () => {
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
    const app = createMoyoHttpApp({ kakaoRestApiKey: 'server-only-key', fetcher });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({
        roomId: 'room-1',
        userText: '모요야 강남이랑 홍대 중간 맛집 추천해줘',
        today: '2026-08-12'
      });

    expect(response.status).toBe(200);
    expect(response.body.placeSource).toBe('kakao-local');
    expect(response.body.cards[0].title).toBe('합정 실제맛집');
    expect(fetcher).toHaveBeenCalled();
  });

  it('breaks a midpoint 맛집 request into cuisine categories (한식·중식·일식…) around the midpoint', async () => {
    // 종류별 검색마다 다른 장소를 반환하도록(쿼리 키워드에 따라) 모킹 → 종류별 분리가 실제로 일어난다.
    const cuisineByKeyword: Array<[string, string, string]> = [
      ['한식', '중간 한식집', '음식점 > 한식'],
      ['중식', '중간 중화요리', '음식점 > 중식'],
      ['일식', '중간 스시야', '음식점 > 일식'],
      ['양식', '중간 파스타집', '음식점 > 양식']
    ];
    const fetcher = vi.fn().mockImplementation((url: string) => {
      const decoded = decodeURIComponent(url);
      const hit = cuisineByKeyword.find(([kw]) => decoded.includes(kw));
      const doc = hit
        ? { place_name: hit[1], road_address_name: '서울 어딘가 1', address_name: '서울 어딘가 1', distance: '300', place_url: 'https://place.map.kakao.com/x', category_name: hit[2], x: '127.06', y: '37.55' }
        : { place_name: '기타식당', road_address_name: '서울 어딘가 2', address_name: '서울 어딘가 2', distance: '350', place_url: 'https://place.map.kakao.com/y', category_name: '음식점', x: '127.06', y: '37.55' };
      return Promise.resolve({ ok: true, json: async () => ({ documents: [doc] }) });
    });
    const app = createMoyoHttpApp({ kakaoRestApiKey: 'server-only-key', fetcher });

    const response = await request(app)
      .post('/api/talk-to-moyo')
      .send({ roomId: 'room-1', userText: '모요야 정자역 회기역 사이에 맛집 찾아줘', today: '2026-08-12' });

    expect(response.status).toBe(200);
    expect(response.body.placeSource).toBe('kakao-local');
    const labels = response.body.cards.map((card: { groupLabel?: string }) => card.groupLabel).filter(Boolean);
    expect(labels).toContain('한식');
    expect(labels).toContain('중식');
    expect(labels.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects invalid talk-to-moyo payloads without invoking tools', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app).post('/api/talk-to-moyo').send({ roomId: 'room-1' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('roomId, userText, and today are required');
  });

  it('mounts an MCP endpoint that rejects unsupported GET requests predictably', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app).get('/mcp');

    expect(response.status).toBe(405);
    expect(response.body.error.message).toBe('Method not allowed.');
  });

  it('returns a demo-ready MOYO bubble and public image URL from the MCP chat tool', async () => {
    const app = createMoyoHttpApp({
      kakaoRestApiKey: '',
      publicBaseUrl: 'https://moyo.example.com'
    });

    const response = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 강남이랑 홍대 중간 맛집 추천해줘',
            today: '2026-08-12'
          }
        }
      });

    expect(response.status).toBe(200);
    expect(response.body.result.content[0]).toMatchObject({
      type: 'text'
    });
    expect(response.body.result.content[0].text).toContain('🌱 MOYO');
    // 추천 응답엔 상태 카드를 붙이지 않는다(돌봄·상태 조회일 때만).
    expect(response.body.result.content[0].text).not.toContain('![모요 상태 카드]');
    expect(response.body.result.content[0].text).toContain('추천 장소');
    expect(response.body.result.content[0].text).not.toContain('"updatedMoyo"');
    expect(response.body.result.content).toHaveLength(1);
  });

  it('exposes a concept-rich tool description for the 창의성 judging criterion', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });
    const response = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });

    expect(response.status).toBe(200);
    const talk = response.body.result.tools.find((tool: { name: string }) => tool.name === 'talk_to_moyo');
    expect(talk.description).toContain('추억');
    expect(talk.description).toContain('그룹 취향');
    expect(talk.description).toContain('추억 지도');
    // 재포지셔닝: 단톡방 집단 기억·정체성 엔진 + 신규 기능(결산·위시리스트)이 드러난다.
    expect(talk.description).toContain('정체성');
    expect(talk.description).toContain('결산');
    expect(talk.description).toContain('위시리스트');
    expect(talk.description).toContain('모요야 우리가 좋아할 만한 맛집 추천해줘');
  });

  it('persists MOYO growth across separate MCP calls via the injected store', async () => {
    const store = new InMemoryMoyoStore();
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', store });

    await callTalkToMoyo(app, 'demo-room', '모요야 지금 기분 어때?', '2026-08-12');
    await callTalkToMoyo(app, 'demo-room', '모요야 지금 기분 어때?', '2026-08-12');

    const persisted = await store.load('demo-room');
    expect(persisted?.experience).toBe(2);
  });

  it('appends a birthday nudge line to the MCP response, capped to once per day', async () => {
    const store = new InMemoryMoyoStore();
    await store.save(addBirthday(createMoyo('demo-room', '2026-08-01'), { id: 'minsu', name: '민수', date: '2026-08-12' }));
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', store });

    const first = await callTalkToMoyo(app, 'demo-room', '모요야 지금 기분 어때?', '2026-08-12');
    expect(first.body.result.content[0].text).toContain('🎂');
    expect(first.body.result.content[0].text).toContain('민수');

    const second = await callTalkToMoyo(app, 'demo-room', '모요야 지금 기분 어때?', '2026-08-12');
    expect(second.body.result.content[0].text).not.toContain('🎂');
  });

  it('mutes nudges after a "조용히" command', async () => {
    const store = new InMemoryMoyoStore();
    await store.save(addBirthday(createMoyo('demo-room', '2026-08-01'), { id: 'minsu', name: '민수', date: '2026-08-12' }));
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', store });

    await callTalkToMoyo(app, 'demo-room', '모요야 조용히', '2026-08-12');
    const afterMute = await callTalkToMoyo(app, 'demo-room', '모요야 지금 기분 어때?', '2026-08-12');

    expect(afterMute.body.result.content[0].text).not.toContain('🎂');
  });

  it('remembers a group visit and references it in a later recommendation', async () => {
    const store = new InMemoryMoyoStore();
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', store });

    const remembered = await callTalkToMoyo(app, 'demo-room', '모요야 우리 어제 성수 어니언 카페 갔었어', '2026-08-12');
    expect(remembered.body.result.content[0].text).toContain('기억해뒀어요');
    expect((await store.load('demo-room'))?.placeMemories).toHaveLength(1);

    const recommendation = await callTalkToMoyo(app, 'demo-room', '모요야 성수 카페 추천해줘', '2026-08-12');
    expect(recommendation.body.result.content[0].text).toContain('🧭 우리 기억');
    expect(recommendation.body.result.content[0].text).toContain('어니언');
  });

  it('renders a memory map image for the memory_map intent when a public base url is set', async () => {
    const store = new InMemoryMoyoStore();
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', store, publicBaseUrl: 'https://moyo.example.com' });
    await callTalkToMoyo(app, 'demo-room', '모요야 우리 강남 맛집 갔었어', '2026-08-12');

    const response = await callTalkToMoyo(app, 'demo-room', '모요야 우리 추억 지도 보여줘', '2026-08-12');
    const text = response.body.result.content[0].text as string;
    expect(text).toContain('추억 지도');
    expect(text).toContain('/api/memory-map?');

    const image = await request(app).get('/api/memory-map?places=강남%20맛집~맛집~2026-08-12&total=1').responseType('blob');
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toContain('image/png');
    expect(isPng(image.body)).toBe(true);
    // 렌더 내용(한글 텍스트)은 SVG 생성기에서 직접 검증한다(PNG는 바이너리라 텍스트 확인 불가).
    const svg = createMemoryMapSvg({ stops: [{ name: '강남 맛집', category: '맛집', date: '2026-08-12' }], total: 1 });
    expect(svg).toContain('추억 지도');
    expect(svg).toContain('강남');
  });

  it('credits the sender to the caretaker ranking and reflects it back', async () => {
    const store = new InMemoryMoyoStore();
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', store });

    const call = (userText: string, sender?: string) => request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'talk_to_moyo', arguments: { roomId: 'demo-room', userText, today: '2026-08-12', sender } } });

    await call('모요야 지금 기분 어때?', '지현');
    await call('모요야 밥 줘', '지현');
    await call('모요야 지금 기분 어때?', '민수');

    const persisted = await store.load('demo-room');
    expect(persisted?.caretakers?.['지현']).toMatchObject({ calls: 2, cares: 1 });

    const ranking = await call('모요야 집사 랭킹 보여줘', '대표');
    expect(ranking.body.result.content[0].text).toContain('집사 랭킹');
    expect(ranking.body.result.content[0].text).toContain('🥇 지현');
  });

  it('keeps MOYO growth isolated per roomId', async () => {
    const store = new InMemoryMoyoStore();
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', store });

    await callTalkToMoyo(app, 'room-a', '모요야 지금 기분 어때?', '2026-08-12');

    expect((await store.load('room-a'))?.experience).toBe(1);
    expect(await store.load('room-b')).toBeNull();
  });

  it('uses previous place context for MCP follow-up place refinements', async () => {
    const app = createMoyoHttpApp({
      kakaoRestApiKey: '',
      publicBaseUrl: 'https://moyo.example.com'
    });

    const response = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 조용하고 콘센트 있는 카페 위주로 다시 찾아줘',
            today: '2026-08-12',
            previousPlaceQuery: {
              query: '별내역-망우역 중간 카페',
              detectedLocation: '별내역-망우역 중간',
              originLabels: ['별내역', '망우역'],
              categoryLabel: '카페'
            }
          }
        }
      });

    const text = response.body.result.content[0].text;
    expect(text).toContain('상봉역 콘센트 스터디카페');
    expect(text).toContain('요청 조건: 조용한 분위기, 작업/콘센트');
    expect(text).not.toContain('지역이나 역 이름을 붙여주면');
  });

  it('remembers the previous MCP place query per room when follow-up calls omit previousPlaceQuery', async () => {
    const app = createMoyoHttpApp({
      kakaoRestApiKey: '',
      publicBaseUrl: 'https://moyo.example.com'
    });

    await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 별내역 망우역 중간 카페 추천해줘',
            today: '2026-08-12'
          }
        }
      });

    const followUpResponse = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 거기서 조용하고 콘센트 있는 곳으로 다시 찾아줘',
            today: '2026-08-12'
          }
        }
      });

    const text = followUpResponse.body.result.content[0].text;
    expect(text).toContain('별내역 · 망우역 출발지를 기준으로');
    expect(text).toContain('상봉역 콘센트 스터디카페');
    expect(text).toContain('요청 조건: 조용한 분위기, 작업/콘센트');
    expect(text).not.toContain('어느 지역 근처로 찾을까요?');
  });

  it('adds place map thumbnails to MCP place recommendation responses', async () => {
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
    const app = createMoyoHttpApp({
      kakaoRestApiKey: 'server-only-key',
      publicBaseUrl: 'https://moyo.example.com',
      fetcher
    });

    const response = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 회기역 정자역 중간 근처 지점의 극장 추천해줘',
            today: '2026-08-12'
          }
        }
      });

    const text = response.body.result.content[0].text;
    expect(text).toContain('[롯데시네마 도곡](https://place.map.kakao.com/lotte-dogok)');
    expect(text).not.toContain('[Kakao 장소 열기]');
    expect(text).toContain('![롯데시네마 도곡 지도](https://moyo.example.com/api/place-map?');
  });

  it('adds TourAPI representative images before generated map thumbnails', async () => {
    const fetcher = vi.fn().mockResolvedValue({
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
    const app = createMoyoHttpApp({
      kakaoRestApiKey: 'server-only-key',
      tourApiServiceKey: 'tour-service-key',
      publicBaseUrl: 'https://moyo.example.com',
      fetcher,
      tourApiFetcher
    });

    const response = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 대구 근처 벚꽃구경 장소 추천해줘',
            today: '2026-06-18'
          }
        }
      });

    const text = response.body.result.content[0].text;
    expect(text).toContain('여행 > 관광,명소 > 테마파크');
    expect(text).toContain('![이월드 대표이미지](https://cdn.visitkorea.or.kr/img/e-world.jpg)');
    expect(text).toContain('![이월드 지도](https://moyo.example.com/api/place-map?');
    expect(fetcher).toHaveBeenCalledOnce();
    expect(tourApiFetcher).toHaveBeenCalledOnce();
  });

  it('serves generated SVG place map thumbnails', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '' });

    const response = await request(app)
      .get('/api/place-map')
      .query({
        title: '롯데시네마 도곡',
        address: '서울 강남구 남부순환로 2753',
        lat: '37.4874745085255',
        lng: '127.047105267661'
      })
      .responseType('blob');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('image/png');
    expect(isPng(response.body)).toBe(true);
    const svg = createPlaceMapSvg({ title: '롯데시네마 도곡', address: '서울 강남구 남부순환로 2753', lat: '37.4874745085255', lng: '127.047105267661' });
    expect(svg).toContain('롯데시네마 도곡');
    expect(svg).toContain('37.4875');
  });

  it('serves custom MOYO SVG previews for customization responses', async () => {
    const app = createMoyoHttpApp({
      kakaoRestApiKey: '',
      publicBaseUrl: 'https://moyo.example.com'
    });

    const imageResponse = await request(app)
      .get('/api/custom-moyo')
      .query({ items: '안경,후드티' })
      .responseType('blob');

    expect(imageResponse.status).toBe(200);
    expect(imageResponse.headers['content-type']).toContain('image/png');
    expect(isPng(imageResponse.body)).toBe(true);
    expect(createCustomMoyoSvg(['안경', '후드티'])).toContain('안경, 후드티');

    const response = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 안경 쓰고 후드티 입은 스타일로 꾸며줘',
            today: '2026-06-18'
          }
        }
      });

    const text = response.body.result.content[0].text;
    expect(text).toContain('커스터마이징 프리뷰');
    expect(text).toContain('https://moyo.example.com/api/custom-moyo?items=');
    expect(text).not.toContain('/api/custom-moyo.svg');
  });

  it('serves the MCP chat tool under /api/mcp for Vercel style serverless endpoints', async () => {
    const app = createMoyoHttpApp({
      kakaoRestApiKey: '',
      publicBaseUrl: 'https://moyo.example.com'
    });

    const response = await request(app)
      .post('/api/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'talk_to_moyo',
          arguments: {
            roomId: 'demo-room',
            userText: '모요야 성수동 디올 건물 찾아줘',
            today: '2026-06-18'
          }
        }
      });

    expect(response.status).toBe(200);
    expect(response.body.result.content[0].text).toContain('🌱 MOYO');
    expect(response.body.result.content[0].text).not.toContain('![모요 상태 카드]');
  });

  it('shows the MOYO status card only for care and status intents', async () => {
    const app = createMoyoHttpApp({ kakaoRestApiKey: '', publicBaseUrl: 'https://moyo.example.com' });

    async function callTool(userText: string) {
      const response = await request(app)
        .post('/mcp')
        .set('Accept', 'application/json, text/event-stream')
        .send({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'talk_to_moyo', arguments: { roomId: 'card-room', userText, today: '2026-08-12' } } });
      return response.body.result.content[0].text as string;
    }

    // 돌봄(밥/물/씻기)·상태 조회 → 카드 표시
    expect(await callTool('모요야 밥줘')).toContain('![모요 상태 카드](https://moyo.example.com/api/moyo-card?');
    expect(await callTool('모요야 물먹자')).toContain('![모요 상태 카드]');
    expect(await callTool('모요야 씻자')).toContain('![모요 상태 카드]');
    expect(await callTool('모요야 지금 기분 어때?')).toContain('![모요 상태 카드]');
    // 그 외(스몰토크 등) → 카드 없음
    expect(await callTool('모요야 안녕')).not.toContain('![모요 상태 카드]');
  });
});
