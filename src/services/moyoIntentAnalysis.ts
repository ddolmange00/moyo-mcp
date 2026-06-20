import * as z from 'zod/v4';
import type { ChatIntent, MoyoChatInput } from '../domain/moyo.js';

export interface MoyoIntentAnalysis {
  intent: ChatIntent;
  confidence: number;
  rewrittenUserText: string;
  entities?: {
    origins?: string[];
    destination?: string;
    category?: string;
    constraints?: string[];
    dateText?: string;
    careAction?: string;
  };
}

export type MoyoIntentAnalyzer = (input: MoyoChatInput) => Promise<MoyoIntentAnalysis | undefined>;

export interface CloudMoyoIntentAnalyzerOptions {
  apiKey: string;
  model: string;
  endpoint?: string;
  fetcher?: typeof fetch;
}

const defaultIntentEndpoint = 'https://api.openai.com/v1/chat/completions';
const minimumUsableConfidence = 0.55;

/** MOYO가 처리하는 전체 의도 목록(도메인 ChatIntent와 일치). LLM 분류·폴백 라우팅에 공용. */
export const MOYO_INTENTS: readonly ChatIntent[] = [
  'status',
  'place_recommendation',
  'midpoint_recommendation',
  'schedule',
  'birthday',
  'memory_recall',
  'care',
  'decision_help',
  'travel_itinerary',
  'customization',
  'remember_visit',
  'memory_map',
  'remember_preference',
  'caretaker_ranking',
  'confirm_place',
  'submit_availability',
  'best_meeting',
  'show_memory',
  'forget_memory',
  'group_analysis',
  'add_wishlist',
  'show_wishlist',
  'smalltalk',
  'fallback'
];

const intentAnalysisSchema = z.object({
  intent: z.enum(MOYO_INTENTS as [ChatIntent, ...ChatIntent[]]),
  confidence: z.number().min(0).max(1),
  rewrittenUserText: z.string().min(1),
  entities: z.object({
    origins: z.array(z.string()).optional(),
    destination: z.string().optional(),
    category: z.string().optional(),
    constraints: z.array(z.string()).optional(),
    dateText: z.string().optional(),
    careAction: z.string().optional()
  }).optional()
});

export function applyMoyoIntentAnalysis(input: MoyoChatInput, analysis?: MoyoIntentAnalysis): MoyoChatInput {
  if (!analysis || analysis.confidence < minimumUsableConfidence) {
    return input;
  }

  // LLM이 의도를 파악했으면 그 의도로 직접 라우팅(resolvedIntent)하고, 정규화된 텍스트로 엔티티를 넘긴다.
  // 키워드 규칙은 LLM이 없거나 저신뢰일 때의 폴백으로 남는다.
  return {
    ...input,
    userText: buildExecutableUserText(analysis),
    resolvedIntent: analysis.intent
  };
}

function buildExecutableUserText(analysis: MoyoIntentAnalysis): string {
  const entities = analysis.entities;
  const rewritten = analysis.rewrittenUserText.trim();
  if (!entities) {
    return rewritten;
  }

  const origins = uniqueNonEmpty(entities.origins ?? []);
  const category = entities.category?.trim();
  const constraints = uniqueNonEmpty(entities.constraints ?? []);
  const destination = entities.destination?.trim();
  const suffix = constraints.length > 0 ? ` ${constraints.join(' ')}` : '';

  if (analysis.intent === 'midpoint_recommendation' && origins.length >= 2 && category) {
    return `모요야 ${origins.join(' ')} 중간 ${category} 추천해줘${suffix}`;
  }

  if ((analysis.intent === 'place_recommendation' || analysis.intent === 'decision_help') && destination && category) {
    return `모요야 ${destination} 근처 ${category} 추천해줘${suffix}`;
  }

  if ((analysis.intent === 'place_recommendation' || analysis.intent === 'decision_help') && origins.length === 1 && category) {
    return `모요야 ${origins[0]} 근처 ${category} 추천해줘${suffix}`;
  }

  if (category && constraints.length > 0 && !includesAny(rewritten, [category, ...constraints])) {
    return `${rewritten} ${category} ${constraints.join(' ')}`.trim();
  }

  return rewritten;
}

function uniqueNonEmpty(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

export function createCloudMoyoIntentAnalyzer(options: CloudMoyoIntentAnalyzerOptions): MoyoIntentAnalyzer | undefined {
  if (!options.apiKey || !options.model) {
    return undefined;
  }

  const fetcher = options.fetcher ?? fetch;
  const endpoint = options.endpoint ?? defaultIntentEndpoint;

  return async (input) => {
    const response = await fetcher(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: options.model,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content: [
              'You are the intent parser for MOYO, a KakaoTalk group-room AI pet. Return only strict JSON; never answer the user.',
              'Pick the single best intent and normalize the casual Korean message into ONE clean executable MOYO command (rewrittenUserText), in Korean, starting with 모요야, preserving all entities (지역/요일/날짜/시간대/사람이름/카테고리/조건).',
              '',
              'INTENTS:',
              '- place_recommendation: 맛집·카페·영화관·술집 등 한 지역의 장소 추천. ("강남 맛집", "성수 조용한 카페", "강남역 스타벅스 어디있어")',
              '- midpoint_recommendation: 둘 이상 지역/사람의 중간지점 장소. ("강남이랑 홍대 중간 카페", "셋이 중간에서 보자"+locationHints)',
              '- travel_itinerary: 여행/당일/N박M일 코스. ("부산 당일 여행 코스")',
              '- schedule: 약속 만들기 초안(만나자/보자/먹자+시간). ("토요일 저녁 정자역에서 보자")',
              '- submit_availability: 본인 가능/불가 요일·날짜 제출. ("나 토요일 가능", "25일은 안되고 28일 저녁 돼"). rewrittenUserText에 요일/날짜/시간대 그대로 유지.',
              '- best_meeting: 모인 가능일로 최적 약속날짜 요청. ("약속 언제가 좋아", "다 되는 날 잡아줘")',
              '- birthday: 생일 등록/축하. ("민수 생일 8월 12일로 기억해줘")',
              '- remember_visit: 함께 다녀온 곳 보고. ("우리 어제 성수 어니언 갔었어")',
              '- remember_preference: 멤버 취향 알려주기. ("지현이는 조용한 카페 좋아해")',
              '- confirm_place: 직전 추천 중 하나로 결정·저장. ("1번으로 하자", "거기로 정하자")',
              '- memory_map: 함께 간 곳 지도/요약. ("우리 추억 지도 보여줘")',
              '- group_analysis: 단톡방 성향/MBTI/결산 분석. 등록된 방문·취향으로 단톡방 유형을 도출. ("우리 단톡방 분석해줘", "단톡방 MBTI", "우리 결산 보여줘")',
              '- add_wishlist: "다음에 가보고 싶은 곳"을 위시리스트에 담기. ("다음에 성수 어니언 가보고 싶어", "여기 위시리스트에 담아둬"). 추천 요청과 구분(추천/찾아줘면 place_recommendation).',
              '- show_wishlist: 위시리스트 조회. ("우리 위시리스트 보여줘", "다음에 갈 곳 뭐 있어")',
              '- memory_recall: 과거 추억 회상 질문. ("우리 첫 여행 언제였어")',
              '- show_memory: 모요가 뭘 기억하는지 보기. ("뭐 기억해")',
              '- forget_memory: 기억 삭제 요청(전체 또는 "방금 거"). ("기억 지워줘", "방금 거 잊어줘")',
              '- caretaker_ranking: 집사 기여 랭킹. ("집사 랭킹")',
              '- care: 펫 돌봄. ("밥 줘", "산책 가자", "재워줘")',
              '- customization: 모요 외형 꾸미기. ("안경 씌워줘")',
              '- status: 모요 상태/기분. ("지금 기분 어때")',
              '- decision_help: 메뉴/장소 못 정함. ("뭐 먹지", "골라줘")',
              '- smalltalk: 인사·감사·잡담·정체성/차별성 질문·도움말. ("안녕", "고마워", "뭐가 특별해", "도와줘")',
              '- fallback: 위에 안 맞으면.',
              '',
              'RULES: 여러 사람/지역 + 장소 → midpoint_recommendation. 노트북/조용/콘센트/공부 암시 → category 카페. 상대 날짜는 today 기준으로 해석하되 rewrittenUserText엔 원문 표현(요일/날짜) 유지. 펫 산책("산책 가자")은 care, 산책 장소("산책 코스 추천")는 place_recommendation.'
            ].join('\n')
          },
          {
            role: 'user',
            content: JSON.stringify({
              roomId: input.roomId,
              userText: input.userText,
              today: input.today,
              participants: input.participants ?? [],
              locationHints: input.locationHints ?? []
            })
          }
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'moyo_intent_analysis',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['intent', 'confidence', 'rewrittenUserText'],
              properties: {
                intent: {
                  type: 'string',
                  enum: [...MOYO_INTENTS]
                },
                confidence: {
                  type: 'number',
                  minimum: 0,
                  maximum: 1
                },
                rewrittenUserText: {
                  type: 'string'
                },
                entities: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    origins: {
                      type: 'array',
                      items: { type: 'string' }
                    },
                    destination: { type: 'string' },
                    category: { type: 'string' },
                    constraints: {
                      type: 'array',
                      items: { type: 'string' }
                    },
                    dateText: { type: 'string' },
                    careAction: { type: 'string' }
                  }
                }
              }
            }
          }
        }
      })
    });

    if (!response.ok) {
      return undefined;
    }

    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      return undefined;
    }

    return parseMoyoIntentAnalysis(content);
  };
}

export function parseMoyoIntentAnalysis(content: string): MoyoIntentAnalysis | undefined {
  try {
    return intentAnalysisSchema.parse(JSON.parse(content));
  } catch {
    return undefined;
  }
}
