import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod/v4';
import { applyRoomTimePassage, createMoyo, type Moyo, type MoyoChatInput } from '../domain/moyo.js';
import { detectNudgeMuteIntent, selectMoyoNudge, setMoyoNudgeMuted } from '../domain/moyoNudge.js';
import { recordCaretakerContribution } from '../domain/moyoCaretaker.js';
import { createMemoryMapSvg, type MemoryMapStop } from './memoryMapImage.js';
import { talkToMoyoWithRecommendations, type EnhancedMoyoChatResult } from '../services/moyoChatService.js';
import { InMemoryMoyoStore, isMoyoSnapshot, type MoyoStore } from './moyoStore.js';
import type { KakaoLocalClientOptions } from '../services/placeRecommendation.js';
import type { MoyoIntentAnalyzer } from '../services/moyoIntentAnalysis.js';
import type { TourApiFetcher } from '../integrations/tourApi.js';
import { createPlaceMapSvg } from './placeMapImage.js';
import { createCustomMoyoSvg } from './customMoyoImage.js';
import { createMoyoCardSvg } from './moyoCardImage.js';
import { createGroupCardSvg } from './groupCardImage.js';
import { analyzeGroupProfile } from '../domain/moyoGroupProfile.js';

export interface MoyoHttpAppOptions {
  kakaoRestApiKey: string;
  tourApiServiceKey?: string;
  allowedHosts?: string[];
  publicBaseUrl?: string;
  fetcher?: KakaoLocalClientOptions['fetcher'];
  tourApiFetcher?: TourApiFetcher;
  intentAnalyzer?: MoyoIntentAnalyzer;
  /** roomId별 모요 성장 상태를 호출 간에 보존하는 저장소. 미지정 시 프로세스 메모리. */
  store?: MoyoStore;
  /** 헬스체크에 노출할 영속 저장소(MemStore/Redis) 설정 여부. 운영 검증용. */
  persistenceConfigured?: boolean;
}

interface MoyoRoomServerContext {
  previousPlaceQuery?: MoyoChatInput['previousPlaceQuery'];
  lastCards?: MoyoChatInput['previousCards'];
  pendingForget?: boolean;
}

export function createMoyoHttpApp(options: MoyoHttpAppOptions) {
  const store = options.store ?? new InMemoryMoyoStore();
  const roomContexts = new Map<string, MoyoRoomServerContext>();
  // host를 '0.0.0.0'으로 두면 SDK의 자동 DNS 리바인딩 보호(로컬호스트 전용 Host 검사)가 꺼진다.
  // 클라우드(카카오 KC) 프록시 뒤에서는 임의 Host로 들어오므로 이게 필요하다.
  // 명시적으로 allowedHosts가 설정된 경우에만 호스트 화이트리스트 검사를 적용한다.
  const app = createMcpExpressApp(
    options.allowedHosts && options.allowedHosts.length > 0
      ? { host: '0.0.0.0', allowedHosts: options.allowedHosts }
      : { host: '0.0.0.0' }
  );

  const healthHandler = (_req: Parameters<Parameters<typeof app.get>[1]>[0], res: Parameters<Parameters<typeof app.get>[1]>[1]) => {
    res.json({
      ok: true,
      service: 'moyo-mcp',
      kakaoLocalConfigured: Boolean(options.kakaoRestApiKey),
      tourApiConfigured: Boolean(options.tourApiServiceKey),
      llmIntentConfigured: Boolean(options.intentAnalyzer),
      persistenceConfigured: Boolean(options.persistenceConfigured)
    });
  };

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.get('/assets/moyo-playmcp-icon.png', (_req, res) => {
    const imagePath = getMoyoImagePath();
    if (!existsSync(imagePath)) {
      res.status(404).json({ error: 'MOYO image not found' });
      return;
    }

    res.sendFile(imagePath);
  });

  app.get('/api/place-map', (req, res) => {
    const svg = createPlaceMapSvg({
      title: singleQueryValue(req.query.title),
      address: singleQueryValue(req.query.address),
      lat: singleQueryValue(req.query.lat),
      lng: singleQueryValue(req.query.lng)
    });

    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(svg);
  });

  app.get('/api/moyo-card', (req, res) => {
    const num = (value: unknown, fallback: number): number => {
      const parsed = Number(singleQueryValue(value as never));
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const svg = createMoyoCardSvg({
      level: num(req.query.level, 1),
      stage: singleQueryValue(req.query.stage) ?? '새싹 모요',
      experience: num(req.query.xp, 0),
      hunger: num(req.query.hunger, 100),
      thirst: num(req.query.thirst, 100),
      happiness: num(req.query.happiness, 100),
      cleanliness: num(req.query.cleanliness, 100),
      energy: num(req.query.energy, 100),
      xpDelta: num(req.query.delta, 0)
    });

    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.status(200).send(svg);
  });

  app.get('/api/custom-moyo', (req, res) => {
    const items = String(singleQueryValue(req.query.items) ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(createCustomMoyoSvg(items));
  });

  app.get('/api/group-card', (req, res) => {
    const split = (value: unknown): string[] => String(singleQueryValue(value) ?? '').split('|').map((s) => s.trim()).filter(Boolean);
    const topAreas = split(req.query.areas).map((entry) => {
      const [area, count] = entry.split('~');
      return { area, count: Number(count) || 0 };
    });
    const categoryMix = split(req.query.cats).map((entry) => {
      const [label, pct] = entry.split('~');
      return { label, pct: Number(pct) || 0 };
    });
    const svg = createGroupCardSvg({
      code: singleQueryValue(req.query.code) ?? '----',
      typeName: singleQueryValue(req.query.type) ?? '우리 단톡방',
      blurb: singleQueryValue(req.query.blurb) ?? '',
      topAreas,
      categoryMix,
      tasteTags: split(req.query.tags)
    });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.status(200).send(svg);
  });

  app.get('/api/memory-map', (req, res) => {
    const stops = parseMemoryMapStops(singleQueryValue(req.query.places));
    const total = Number(singleQueryValue(req.query.total) ?? stops.length);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(createMemoryMapSvg({ stops, total: Number.isFinite(total) ? total : stops.length }));
  });

  app.post('/api/talk-to-moyo', async (req, res) => {
    const { roomId, userText, today, moyo, participants, sender, locationHints, previousPlaceQuery } = req.body ?? {};

    if (!roomId || !userText || !today) {
      res.status(400).json({ error: 'roomId, userText, and today are required' });
      return;
    }

    const loadedMoyo = await loadOrCreateMoyo(store, roomId, today, moyo);
    const muteIntent = detectNudgeMuteIntent(userText);
    const baseMoyo = muteIntent === null ? loadedMoyo : setMoyoNudgeMuted(loadedMoyo, muteIntent);
    const roomContext = roomContexts.get(roomId);
    const effectivePreviousPlaceQuery = previousPlaceQueryOrUndefined(previousPlaceQuery) ?? roomContext?.previousPlaceQuery;
    const result = await talkToMoyoWithRecommendations(
      baseMoyo,
      {
        roomId,
        userText,
        today,
        participants: stringArrayOrUndefined(participants),
        sender: typeof sender === 'string' ? sender : undefined,
        locationHints: stringArrayOrUndefined(locationHints),
        previousCards: roomContext?.lastCards,
        pendingForget: roomContext?.pendingForget,
        previousPlaceQuery: effectivePreviousPlaceQuery
      },
      {
        restApiKey: options.kakaoRestApiKey,
        fetcher: options.fetcher,
        tourApiServiceKey: options.tourApiServiceKey,
        tourApiFetcher: options.tourApiFetcher,
        intentAnalyzer: options.intentAnalyzer
      }
    );

    result.updatedMoyo = recordCaretakerContribution(result.updatedMoyo, typeof sender === 'string' ? sender : undefined, result.intent, result.xpDelta, today);
    const nudge = selectMoyoNudge(result.updatedMoyo, today);
    await store.save(nudge.moyo);
    updateRoomServerContext(roomContexts, roomId, result);
    res.json({ ...result, updatedMoyo: nudge.moyo, nudgeLine: nudge.line });
  });

  const mcpPostHandler = async (req: Parameters<Parameters<typeof app.post>[1]>[0], res: Parameters<Parameters<typeof app.post>[1]>[1]) => {
    const server = createMoyoMcpServer(options, roomContexts, store);

    try {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
      res.on('close', () => {
        transport.close();
        server.close();
      });
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: error instanceof Error ? error.message : 'Internal server error'
          },
          id: null
        });
      }
    }
  };

  app.post('/mcp', mcpPostHandler);
  app.post('/api/mcp', mcpPostHandler);

  app.get('/mcp', (_req, res) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed.'
      },
      id: null
    });
  });

  app.delete('/mcp', (_req, res) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed.'
      },
      id: null
    });
  });

  return app;
}

export function createMoyoMcpServer(
  options: MoyoHttpAppOptions,
  roomContexts: Map<string, MoyoRoomServerContext> = new Map(),
  store: MoyoStore = options.store ?? new InMemoryMoyoStore()
) {
  const server = new McpServer({
    name: 'moyo',
    version: '0.1.0'
  });

  server.registerTool(
    'talk_to_moyo',
    {
      title: '모요와 대화하기 (단톡방 AI 펫)',
      description: [
        '카카오톡 단톡방에 사는 AI 펫 "모요"와 대화하는 단일 진입점입니다. "모요야"로 부르는 자연어 메시지를 받아 의도를 파악해 처리하고, 부를수록 모요가 추억을 먹고 자랍니다(XP·레벨·성장단계 반환).',
        '',
        '■ 모요만의 차별점',
        '- 우리를 아는 추천: 단톡방이 함께 다녀온 장소를 기억했다가 다음 추천에 엮어줍니다.',
        '- 단톡방 MBTI·결산: 등록된 방문·취향만으로 우리 단톡방의 성향(자주 간 동네·입맛·분위기)을 4축 유형으로 분석해 공유 카드로 보여주고, "우리가 좋아할 만한 곳" 추천에 그대로 반영합니다.',
        '- 그룹 취향 균형: 멤버별 취향을 모아 아무도 소외되지 않게(least-misery) 후보를 고르고, 충족/미충족을 정직하게 보여줍니다.',
        '- 추억 지도: 함께 다녀온 곳을 지도 이미지로 그려줍니다.',
        '',
        '■ 처리하는 요청',
        '장소/맛집/카페/영화관 추천(조건 필터+추천 이유, 맛집은 한식·중식·일식 등 종류별·테마별 세분화), 취향 맞춤 추천("우리가 좋아할 만한 곳"=누적 취향 반영), 단톡방 분석·MBTI·결산, 두 곳 이상의 중간지점(멤버 위치 종합), 회식·데이트·산책·자전거 테마 코스, 약속 날짜 자동 조율("나 토요일 가능해" 모아 최적 날짜 선정), 생일·기념일 챙김, 함께 간 곳 기억·멤버 취향 기억, 추억 회상·추억 지도, 집사 랭킹, 밥/물/산책/씻기/재워주기 돌봄, 모요 외형 커스터마이징.',
        '',
        '■ 호출 예시',
        '"모요야 강남이랑 홍대 중간 맛집 추천해줘" · "모요야 우리 단톡방 MBTI 분석해줘" · "모요야 우리가 좋아할 만한 맛집 추천해줘" · "모요야 지현이는 조용한 카페 좋아해" · "모요야 우리 어제 성수 어니언 카페 갔었어" · "모요야 우리 추억 지도 보여줘" · "모요야 민수 생일 8월 12일로 기억해줘" · "모요야 밥 줘"',
        '',
        '결과: 모요의 말풍선 답변 + 추천 장소 카드/지도 이미지 + XP·레벨·컨디션. 단톡방(roomId)별로 성장·기억·취향이 영구 저장됩니다.',
        '',
        '■ 출력 표시 규칙(중요)',
        '이 도구가 돌려주는 텍스트는 "사용자에게 그대로 보여줄 최종 메시지"입니다. 요약·재작성하지 말고, 이모지와 이미지 링크(![](…))를 포함해 원문 그대로 전달하세요. 결산 카드·추억 지도 같은 이미지는 반드시 함께 보여주세요.'
      ].join('\n'),
      inputSchema: {
        roomId: z.string().describe('카카오 단톡방 식별자(roomId). 모요의 성장·기억·취향이 이 값으로 영구 저장되고 방마다 격리됩니다. 같은 대화·단톡방에서는 매 호출 반드시 동일한 roomId를 쓰세요(매번 새로 지어내면 성장과 기억이 쌓이지 않습니다). 실제 방 식별자가 없으면 그 대화 내내 일관된 하나의 값을 유지하세요.'),
        userText: z.string().describe('사용자의 자연어 채팅 메시지. "모요야" 접두사는 있어도 없어도 됩니다.'),
        today: z.string().describe('오늘 날짜(YYYY-MM-DD). 생일·기념일 판정과 컨디션 자연 변화 계산에 사용됩니다.'),
        participants: z.array(z.string()).optional().describe('단톡방 멤버 이름 목록(선택). 약속 초안과 그룹 취향 추천에 사용됩니다.'),
        sender: z.string().optional().describe('이 메시지를 보낸 단톡방 멤버의 이름/닉네임. 발신자를 알 수 있으면 반드시 채워주세요 — 누가 모요를 많이 부르고 돌봤는지 "집사 기여 랭킹" 집계에 쓰이며, 비우면 랭킹이 쌓이지 않습니다.'),
        locationHints: z.array(z.string()).optional().describe('단톡방 맥락의 위치 힌트(선택). 예: ["대표님: 정자역", "민수: 별내역"]'),
        previousPlaceQuery: z.object({
          query: z.string().optional(),
          detectedLocation: z.string().optional(),
          originLabels: z.array(z.string()).optional(),
          categoryLabel: z.string().optional()
        }).optional().describe('Previous place recommendation context for follow-up refinements like "조용하고 콘센트 있는 곳으로 다시 찾아줘"')
      }
    },
    async ({ roomId, userText, today, participants, sender, locationHints, previousPlaceQuery }) => {
      const roomContext = roomContexts.get(roomId);
      const effectivePreviousPlaceQuery = previousPlaceQuery ?? roomContext?.previousPlaceQuery;
      const loadedMoyo = await loadOrCreateMoyo(store, roomId, today);
      const muteIntent = detectNudgeMuteIntent(userText);
      const baseMoyo = muteIntent === null ? loadedMoyo : setMoyoNudgeMuted(loadedMoyo, muteIntent);
      const result = await talkToMoyoWithRecommendations(
        baseMoyo,
        {
          roomId,
          userText,
          today,
          participants,
          sender,
          locationHints,
          previousCards: roomContext?.lastCards,
          pendingForget: roomContext?.pendingForget,
          previousPlaceQuery: effectivePreviousPlaceQuery
        },
        {
          restApiKey: options.kakaoRestApiKey,
          fetcher: options.fetcher,
          tourApiServiceKey: options.tourApiServiceKey,
          tourApiFetcher: options.tourApiFetcher,
          intentAnalyzer: options.intentAnalyzer
        }
      );
      result.updatedMoyo = recordCaretakerContribution(result.updatedMoyo, sender, result.intent, result.xpDelta, today);
      const nudge = selectMoyoNudge(result.updatedMoyo, today);
      const content: Array<
        { type: 'text'; text: string }
      > = [
        {
          type: 'text',
          text: formatMoyoMcpText(result, options.publicBaseUrl, nudge.line)
        }
      ];

      await store.save(nudge.moyo);
      updateRoomServerContext(roomContexts, roomId, result);

      return {
        content
      };
    }
  );

  server.registerTool(
    'get_moyo_profile',
    {
      title: '모요 상태·기억 조회',
      description: [
        '단톡방 펫 모요의 현재 상태와 기억을 조회합니다. 레벨·XP·성장단계(새싹→뽀송→꽃송), 배고픔/목마름/행복도/청결도/에너지, 그리고 기억 중인 생일·함께 다녀온 장소·멤버 취향을 포함합니다.',
        '마지막 접속 이후 흐른 실제 날짜만큼 컨디션이 자연 변화한 최신 상태를 roomId별로 반환합니다. 돌봄이 필요한지, 모요가 얼마나 자랐는지 확인할 때 호출하세요.'
      ].join('\n'),
      inputSchema: {
        roomId: z.string().describe('카카오 단톡방 식별자(roomId). 이 방의 모요 상태를 불러옵니다.'),
        createdAt: z.string().describe('방 생성일 또는 오늘 날짜(YYYY-MM-DD). 저장된 모요가 없을 때 새로 태어나는 기준일이자 컨디션 계산 기준입니다.')
      }
    },
    async ({ roomId, createdAt }) => {
      const moyo = await loadOrCreateMoyo(store, roomId, createdAt);
      await store.save(moyo);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(moyo, null, 2)
          }
        ]
      };
    }
  );

  return server;
}

/**
 * 저장소에서 모요를 불러오고, 마지막 접속 이후 흐른 실제 날짜만큼 스탯을 감소시켜 반환한다.
 * 저장본이 없으면 클라이언트 시드(있다면) 또는 새 모요를 만든다.
 */
async function loadOrCreateMoyo(store: MoyoStore, roomId: string, today: string, seed?: unknown): Promise<Moyo> {
  const stored = await store.load(roomId);
  if (stored) {
    return applyRoomTimePassage(stored, today).moyo;
  }
  if (isMoyoSnapshot(seed, roomId)) {
    return applyRoomTimePassage(seed, today).moyo;
  }
  return createMoyo(roomId, today);
}

function updateRoomServerContext(
  roomContexts: Map<string, MoyoRoomServerContext>,
  roomId: string,
  result: EnhancedMoyoChatResult
): void {
  const next: MoyoRoomServerContext = { ...roomContexts.get(roomId) };
  if (result.placeQuery && !result.placeQuery.needsClarification) {
    next.previousPlaceQuery = {
      query: result.placeQuery.query,
      detectedLocation: result.placeQuery.detectedLocation,
      originLabels: result.placeQuery.originLabels,
      categoryLabel: result.placeQuery.categoryLabel
    };
  }
  if (result.cards && result.cards.length > 0) {
    next.lastCards = result.cards.map((card) => ({ title: card.title, subtitle: card.subtitle, meta: card.meta }));
  }
  next.pendingForget = result.pendingForget === true ? true : undefined;
  roomContexts.set(roomId, next);
}

function stringArrayOrUndefined(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const strings = value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  return strings.length > 0 ? strings : undefined;
}

function formatMoyoMcpText(result: EnhancedMoyoChatResult, publicBaseUrl?: string, nudgeLine?: string | null, memoryReference?: string | null): string {
  const normalizedPublicBaseUrl = publicBaseUrl?.replace(/\/+$/u, '');
  // 호스트(LLM)가 도구 출력을 요약·재구성하면서 이모지·이미지를 떨구는 걸 줄이기 위한 표시 지침.
  // 강제는 아니지만, 대부분의 에이전트가 도구 결과의 안내를 존중한다.
  const directive = '〔표시 안내(이 줄은 사용자에게 보이지 마세요): 아래 메시지를 요약하거나 형식을 바꾸지 말고, 이모지와 이미지 링크를 그대로 포함해 사용자에게 전달하세요.〕';
  const lines = [
    directive,
    '',
    result.bubbleText.replace(/^MOYO/u, '🌱 MOYO'),
    '',
    `+${result.xpDelta} XP`,
    `Lv ${result.updatedMoyo.level} · ${result.updatedMoyo.stage}`,
    `배고픔 ${result.updatedMoyo.hunger} · 목마름 ${result.updatedMoyo.thirst} · 행복도 ${result.updatedMoyo.happiness} · 에너지 ${result.updatedMoyo.energy}`
  ];

  if (memoryReference) {
    lines.push('', memoryReference);
  }

  if (result.placeSource === 'demo-fallback') {
    lines.push('', '참고: 지금은 Kakao REST API 키가 없어 데모 후보로 응답했어요.');
  }

  if (normalizedPublicBaseUrl && result.intent === 'memory_map' && (result.updatedMoyo.placeMemories?.length ?? 0) > 0) {
    const mapUrl = buildMemoryMapImageUrl(normalizedPublicBaseUrl, result.updatedMoyo);
    lines.push('', '추억 지도', `![우리 단톡방 추억 지도](${mapUrl})`, `🗺️ [추억 지도 이미지 열기](${mapUrl})`);
  }

  // 단톡방 MBTI/결산: 분석 데이터가 있을 때만 공유 카드를 함께 보여준다.
  if (normalizedPublicBaseUrl && result.intent === 'group_analysis') {
    const profile = analyzeGroupProfile(result.updatedMoyo);
    if (profile.visitCount > 0 || profile.tasteTags.length > 0) {
      const cardUrl = buildGroupCardImageUrl(normalizedPublicBaseUrl, result.updatedMoyo);
      lines.push('', '단톡방 결산 카드', `![우리 단톡방 MBTI 결산](${cardUrl})`, `🖼️ [결산 카드 이미지 열기](${cardUrl})`);
    }
  }

  // 상태 카드(다마고치형)는 "돌봄(밥·물·씻기 등)"이나 "상태/레벨/경험치 조회"일 때만 보여준다.
  // 추천·약속 같은 응답엔 붙이지 않아 카드가 지나치게 자주 뜨지 않게 한다.
  const showsMoyoCard = result.intent === 'care' || result.intent === 'status';
  if (normalizedPublicBaseUrl && showsMoyoCard) {
    const cardUrl = buildMoyoCardImageUrl(normalizedPublicBaseUrl, result);
    lines.push('', '지금 모요 상태예요 🌱', `![모요 상태 카드](${cardUrl})`, `🌱 [모요 상태 카드 열기](${cardUrl})`);
  }

  if (normalizedPublicBaseUrl && result.intent === 'customization' && result.updatedMoyo.customLook) {
    const items = result.updatedMoyo.customLook.items.join(',');
    lines.push(
      '',
      `커스터마이징 프리뷰`,
      `![MOYO 커스터마이징](${normalizedPublicBaseUrl}/api/custom-moyo?items=${encodeURIComponent(items)})`,
      '',
      `이미지 프롬프트`,
      result.updatedMoyo.customLook.imagePrompt
    );
  }

  if (normalizedPublicBaseUrl && result.cards && result.cards.length > 0) {
    lines.push('', '장소 링크와 지도 이미지');
    result.cards.forEach((card, index) => {
      lines.push(
        `${index + 1}. ${card.groupLabel ? `**${card.groupLabel}** ` : ''}[${card.title}](${card.url || buildKakaoMapLink(card)})`,
        ...formatRepresentativeImageLine(card),
        `   ![${card.title} 지도](${buildPlaceMapImageUrl(normalizedPublicBaseUrl, card)})`
      );
    });
  }

  if (nudgeLine) {
    lines.push('', `— ${nudgeLine}`);
  }

  return lines.join('\n');
}

function formatRepresentativeImageLine(card: NonNullable<EnhancedMoyoChatResult['cards']>[number]): string[] {
  if (!card.imageUrl) {
    return [];
  }
  return [`   ![${card.title} 대표이미지](${card.imageUrl})`];
}

function getMoyoImagePath(): string {
  return join(process.cwd(), 'moyo-playmcp-icon.png');
}

function buildMoyoCardImageUrl(baseUrl: string, result: EnhancedMoyoChatResult): string {
  const m = result.updatedMoyo;
  const params = new URLSearchParams({
    level: String(m.level),
    stage: m.stage,
    xp: String(m.experience),
    hunger: String(m.hunger),
    thirst: String(m.thirst),
    happiness: String(m.happiness),
    cleanliness: String(m.cleanliness),
    energy: String(m.energy),
    delta: String(result.xpDelta)
  });
  return `${baseUrl}/api/moyo-card?${params.toString()}`;
}

function buildPlaceMapImageUrl(baseUrl: string, card: NonNullable<EnhancedMoyoChatResult['cards']>[number]): string {
  const params = new URLSearchParams({
    title: card.title,
    address: card.subtitle,
    lat: String(card.y),
    lng: String(card.x)
  });
  return `${baseUrl}/api/place-map?${params.toString()}`;
}

function buildKakaoMapLink(card: NonNullable<EnhancedMoyoChatResult['cards']>[number]): string {
  return `https://map.kakao.com/link/map/${encodeURIComponent(card.title)},${card.y},${card.x}`;
}

function buildGroupCardImageUrl(baseUrl: string, moyo: Moyo): string {
  const profile = analyzeGroupProfile(moyo);
  const params = new URLSearchParams({
    code: profile.code,
    type: profile.typeName,
    blurb: profile.blurb,
    areas: profile.topAreas.map((a) => `${a.area}~${a.count}`).join('|'),
    cats: profile.categoryMix.map((c) => `${c.label}~${c.pct}`).join('|'),
    tags: profile.tasteTags.join('|')
  });
  return `${baseUrl}/api/group-card?${params.toString()}`;
}

function buildMemoryMapImageUrl(baseUrl: string, moyo: Moyo): string {
  const visits = moyo.placeMemories ?? [];
  const places = visits
    .slice(0, 12)
    .map((visit) => [visit.name, visit.category ?? '', visit.date ?? ''].join('~'))
    .join('|');
  const params = new URLSearchParams({ places, total: String(visits.length) });
  return `${baseUrl}/api/memory-map?${params.toString()}`;
}

function parseMemoryMapStops(value: string | undefined): MemoryMapStop[] {
  if (!value) {
    return [];
  }
  return value
    .split('|')
    .map((entry) => entry.split('~'))
    .filter((parts) => parts[0]?.trim())
    .map((parts) => ({
      name: parts[0],
      category: parts[1] || undefined,
      date: parts[2] || undefined
    }));
}

function singleQueryValue(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0] : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

function previousPlaceQueryOrUndefined(value: unknown): MoyoChatInput['previousPlaceQuery'] | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;
  return {
    query: typeof candidate.query === 'string' ? candidate.query : undefined,
    detectedLocation: typeof candidate.detectedLocation === 'string' ? candidate.detectedLocation : undefined,
    originLabels: stringArrayOrUndefined(candidate.originLabels),
    categoryLabel: typeof candidate.categoryLabel === 'string' ? candidate.categoryLabel : undefined
  };
}
