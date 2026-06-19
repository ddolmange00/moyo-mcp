import {
  buildKakaoLocalKeywordSearchRequest,
  buildKakaoLocalCategorySearchRequest,
  normalizeKakaoPlace,
  type KakaoCategoryGroupCode,
  type KakaoLocalPlaceDocument,
  type MoyoPlaceCard
} from '../integrations/kakao.js';
import { createTourApiClient, type TourApiFetcher } from '../integrations/tourApi.js';

export interface MoyoPlaceQuery {
  query: string;
  fallbackQueries?: Array<{ query: string; radius?: number }>;
  categoryGroupCode?: KakaoCategoryGroupCode;
  categoryLabel?: string;
  x?: number;
  y?: number;
  radius: number;
  size: number;
  reason: string;
  detectedLocation?: string;
  originLabels?: string[];
  constraints?: string[];
  needsClarification?: boolean;
  clarificationQuestion?: string;
  /** 테마별 세분화 탐색 키(회식·모임/산책/데이트/자전거 등). 있으면 하위 카테고리로 묶어 검색한다. */
  explorationThemeKey?: string;
}

export interface KakaoLocalClientOptions {
  restApiKey: string;
  fetcher?: Fetcher;
  tourApiServiceKey?: string;
  tourApiFetcher?: TourApiFetcher;
}

export interface MoyoPlaceRecommendationResult {
  source: 'tour-api' | 'kakao-local' | 'demo-fallback' | 'needs-clarification';
  reason: string;
  cards: MoyoPlaceCard[];
  query: MoyoPlaceQuery;
  broadenedFromQuery?: string;
}

export interface MoyoItineraryQuery {
  region: string;
  days: number;
  nights: number;
  label: string;
  reason: string;
  needsClarification?: boolean;
  clarificationQuestion?: string;
}

export interface MoyoItinerarySlot {
  label: string;
  place: MoyoPlaceCard;
  note: string;
}

export interface MoyoItineraryDay {
  day: number;
  slots: MoyoItinerarySlot[];
}

export interface MoyoItineraryRecommendationResult {
  source: MoyoPlaceRecommendationResult['source'];
  reason: string;
  query: MoyoItineraryQuery;
  days: MoyoItineraryDay[];
  cards: MoyoPlaceCard[];
}

type Fetcher = (url: string, init: { method: 'GET'; headers: { Authorization: string } }) => Promise<{
  ok: boolean;
  status?: number;
  json: () => Promise<{ documents?: unknown[] }>;
}>;

const clarificationQuestion = '어느 지역 근처로 찾을까요? 예: 강남역 맛집, 성수 카페, 동대문구와 정자 사이 영화관';

interface KnownArea {
  label: string;
  aliases: string[];
  x?: number;
  y?: number;
  tourRegionCode?: string;
  movieFallbackQuery?: string;
}

interface PlaceCategoryRule {
  label: string;
  keywords: string[];
  categoryGroupCode?: KakaoCategoryGroupCode;
  radius: number;
}

interface CategorizedSearchSpec {
  groupLabel: string;
  query: string;
  size: number;
  filter: (card: MoyoPlaceCard) => boolean;
}

const knownAreas: KnownArea[] = [
  { label: '성수동', aliases: ['성수동'], x: 127.0565, y: 37.5446 },
  { label: '성수', aliases: ['성수'], x: 127.0565, y: 37.5446 },
  { label: '강남', aliases: ['강남역', '강남'], x: 127.0276, y: 37.4979 },
  { label: '홍대', aliases: ['홍대입구', '홍대'], x: 126.9237, y: 37.5563 },
  { label: '합정', aliases: ['합정역', '합정'], x: 126.9135, y: 37.5497 },
  { label: '판교', aliases: ['판교역', '판교'], x: 127.1112, y: 37.3947 },
  { label: '대구', aliases: ['대구광역시', '대구'], x: 128.6014, y: 35.8714, tourRegionCode: '27' },
  { label: '부산', aliases: ['부산광역시', '부산'], x: 129.0756, y: 35.1796, tourRegionCode: '26' },
  { label: '서울', aliases: ['서울특별시', '서울'], x: 126.978, y: 37.5665, tourRegionCode: '11' },
  { label: '제주', aliases: ['제주시', '제주도', '제주'], x: 126.5312, y: 33.4996, tourRegionCode: '50' },
  { label: '경주', aliases: ['경주시', '경주'], x: 129.2247, y: 35.8562, tourRegionCode: '47' },
  { label: '종로', aliases: ['종각', '종로'], x: 126.9816, y: 37.5704 },
  { label: '동대문구', aliases: ['동대문구', '동대문'], x: 127.039, y: 37.5744 },
  { label: '정자역', aliases: ['정자역', '정자'], x: 127.1089, y: 37.3671, movieFallbackQuery: '분당 영화관' },
  { label: '별내역', aliases: ['별내역', '별내'], x: 127.1269, y: 37.642 },
  { label: '망우역', aliases: ['망우역', '망우'], x: 127.0928, y: 37.5993 },
  { label: '회기역', aliases: ['회기역', '회기'], x: 127.058048369273, y: 37.5897962196601 },
  { label: '여의도', aliases: ['여의도'], x: 126.9244, y: 37.5215 },
  { label: '잠실', aliases: ['잠실'], x: 127.1001, y: 37.5133 },
  { label: '뚝섬', aliases: ['뚝섬', '서울숲'], x: 127.0473, y: 37.5471 },
  { label: '반포', aliases: ['반포', '반포한강'], x: 126.9956, y: 37.5087 },
  { label: '남산', aliases: ['남산'], x: 126.9883, y: 37.5512 },
  { label: '연남', aliases: ['연남동', '연남'], x: 126.9255, y: 37.5630 },
  { label: '망원', aliases: ['망원동', '망원'], x: 126.9015, y: 37.5556 },
  { label: '신촌', aliases: ['신촌'], x: 126.9368, y: 37.5552 },
  { label: '이태원', aliases: ['이태원'], x: 126.9947, y: 37.5347 },
  { label: '영등포', aliases: ['영등포'], x: 126.9070, y: 37.5160 },
  { label: '노원', aliases: ['노원'], x: 127.0563, y: 37.6543 },
  { label: '수원', aliases: ['수원시', '수원'], x: 127.0286, y: 37.2636, tourRegionCode: '31' },
  { label: '인천', aliases: ['인천광역시', '인천'], x: 126.7052, y: 37.4563, tourRegionCode: '28' },
  { label: '대전', aliases: ['대전광역시', '대전'], x: 127.3845, y: 36.3504, tourRegionCode: '30' },
  { label: '광주', aliases: ['광주광역시'], x: 126.8526, y: 35.1601, tourRegionCode: '29' },
  { label: '강릉', aliases: ['강릉시', '강릉'], x: 128.8761, y: 37.7519, tourRegionCode: '32' }
];

const movieFallbackHubs: KnownArea[] = [
  { label: '강남', aliases: ['강남'], x: 127.0276, y: 37.4979 },
  { label: '잠실', aliases: ['잠실'], x: 127.1002, y: 37.5133 },
  { label: '건대입구', aliases: ['건대입구', '건대'], x: 127.0696, y: 37.5404 },
  { label: '왕십리', aliases: ['왕십리'], x: 127.0384, y: 37.5615 },
  { label: '분당', aliases: ['분당'], x: 127.123, y: 37.385 }
];

const placeCategoryRules: PlaceCategoryRule[] = [
  { label: '벚꽃 명소', keywords: ['벚꽃', '꽃구경', '봄꽃'], radius: 12000 },
  { label: '핫플', keywords: ['핫플', '핫플레이스'], radius: 10000 },
  { label: '관광 명소', keywords: ['관광지', '관광', '명소', '가볼만한', '갈만한곳', '놀러갈만한', '나들이', '구경장소'], radius: 12000 },
  { label: '영화관', keywords: ['영화관', '영화', '극장', '시네마', 'CGV', '메가박스', '롯데시네마'], categoryGroupCode: 'CT1', radius: 3000 },
  { label: '주차장', keywords: ['주차장', '주차'], categoryGroupCode: 'PK6', radius: 2500 },
  { label: '병원', keywords: ['병원', '의원', '응급실'], categoryGroupCode: 'HP8', radius: 2500 },
  { label: '약국', keywords: ['약국', '상비약'], categoryGroupCode: 'PM9', radius: 2000 },
  { label: '편의점', keywords: ['편의점'], categoryGroupCode: 'CS2', radius: 1000 },
  { label: '마트', keywords: ['마트', '슈퍼', '장보기'], categoryGroupCode: 'MT1', radius: 2000 },
  { label: '카페', keywords: ['카페', '커피', '노트북', '콘센트', '조용', '공부', '작업', '대화', '수다', '자리'], categoryGroupCode: 'CE7', radius: 2000 },
  { label: '빵집', keywords: ['빵집', '베이커리', '디저트', '케이크', '소금빵', '빵'], radius: 2000 },
  { label: '술집', keywords: ['술집', '맥주', '호프', '펍', '와인바', '이자카야', '포차', '바'], radius: 2000 },
  { label: '꽃집', keywords: ['꽃집', '꽃다발', '플라워', '화원'], radius: 2000 },
  { label: '공원', keywords: ['공원', '산책할', '산책로', '산책길', '걷기'], categoryGroupCode: 'AT4', radius: 5000 },
  { label: '전시', keywords: ['전시', '전시회', '미술관', '박물관', '갤러리'], categoryGroupCode: 'CT1', radius: 5000 },
  { label: '회의실', keywords: ['회의실', '세미나실', '모임공간', '공간대여', '대관', '스터디룸', '파티룸'], radius: 3000 },
  { label: '회식 장소', keywords: ['회식장소', '회식', '단체석', '단체모임', '고기집'], radius: 2500 },
  { label: '노래방', keywords: ['노래방', '코인노래방'], radius: 2000 },
  { label: '볼링장', keywords: ['볼링장', '볼링'], radius: 3000 },
  { label: '방탈출', keywords: ['방탈출', '이스케이프룸'], radius: 3000 },
  { label: '선물샵', keywords: ['선물', '선물샵', '소품샵', '기념품', '잡화'], radius: 3000 },
  { label: '안경점', keywords: ['안경점', '선글라스매장', '안경매장'], radius: 2000 },
  { label: '맛집', keywords: ['맛집', '식당', '밥집', '음식점', '뭐먹', '밥', '식사', '점심', '저녁', '한식', '일식', '중식', '양식'], categoryGroupCode: 'FD6', radius: 2000 },
  { label: '건물', keywords: ['건물', '빌딩', '센터', '타워'], radius: 2000 }
];

export function resolveMoyoPlaceQuery(userText: string): MoyoPlaceQuery {
  const normalized = userText.replace(/^모요야[,\s]*/u, '').trim();
  const compact = normalized.replace(/\s/g, '');
  const categoryRule = detectPlaceCategory(compact);
  const constraints = extractSearchConstraints(compact);
  const midpointAreas = detectKnownAreas(compact).filter((knownArea) => knownArea.x !== undefined && knownArea.y !== undefined);
  const area = detectKnownArea(compact) ?? detectFreeformNearbyArea(normalized, categoryRule);

  if (compact.includes('강남') && compact.includes('홍대') && compact.includes('중간')) {
    return {
      query: compact.includes('카페') ? '합정 카페' : '합정 맛집',
      categoryGroupCode: compact.includes('카페') ? 'CE7' : 'FD6',
      categoryLabel: compact.includes('카페') ? '카페' : '맛집',
      x: 126.9135,
      y: 37.5497,
      radius: 2000,
      size: 3,
      reason: '강남과 홍대 사이에서 이동 부담이 적은 합정 근처를 우선 탐색합니다.',
      detectedLocation: '강남-홍대 사이',
      constraints,
      needsClarification: false
    };
  }

  if ((compact.includes('중간') || compact.includes('사이')) && categoryRule && midpointAreas.length >= 2) {
    return buildMidpointPlaceQuery(midpointAreas, categoryRule, constraints);
  }

  if (categoryRule && shouldTreatMultipleAreasAsMeetup(compact, midpointAreas, categoryRule)) {
    return buildMidpointPlaceQuery(midpointAreas, categoryRule, constraints);
  }

  if ((compact.includes('중간') || compact.includes('사이')) && includesMovieKeyword(compact)) {
    if (categoryRule && midpointAreas.length >= 2) {
      return buildMidpointPlaceQuery(midpointAreas, categoryRule, constraints);
    }

    return {
      query: compact.includes('동대문') && compact.includes('정자') ? '왕십리 영화관' : '서울 영화관',
      categoryGroupCode: 'CT1',
      categoryLabel: '영화관',
      x: compact.includes('동대문') && compact.includes('정자') ? 127.0384 : undefined,
      y: compact.includes('동대문') && compact.includes('정자') ? 37.5615 : undefined,
      radius: 3000,
      size: 3,
      reason: compact.includes('동대문') && compact.includes('정자')
        ? '동대문구와 정자 사이 이동 동선을 고려해 왕십리/건대입구 축의 영화관 후보를 우선 탐색합니다.'
        : '두 위치 사이에서 만나기 쉬운 영화관 후보를 우선 탐색합니다.',
      detectedLocation: compact.includes('동대문') && compact.includes('정자') ? '동대문구-정자 사이' : undefined,
      constraints,
      needsClarification: !(compact.includes('동대문') && compact.includes('정자')),
      clarificationQuestion: compact.includes('동대문') && compact.includes('정자') ? undefined : clarificationQuestion
    };
  }

  if (categoryRule?.label === '건물' || compact.includes('건물') || compact.includes('빌딩')) {
    const buildingQuery = buildPreciseBuildingQuery(normalized);
    if (!buildingQuery) {
      return clarificationQuery('건물', '건물');
    }

    return {
      query: buildingQuery.query,
      categoryLabel: '건물',
      radius: 2000,
      size: 3,
      reason: `${buildingQuery.location}에서 언급된 건물명을 Kakao Local 키워드로 정확히 탐색합니다.`,
      detectedLocation: buildingQuery.location,
      constraints,
      needsClarification: false
    };
  }

  if (includesText(compact, ['어디있', '어디야', '어딨', '어딘지', '어디임', '위치가', '어디지'])) {
    const lookup = buildPreciseBuildingQuery(
      normalized.replace(/어디\s*있어|어디\s*있는지|어디\s*있나|어디\s*야|어딨어|어디\s*임|어딘지|위치가\s*어디|위치\s*알려/gu, ' ')
    );
    if (lookup) {
      return {
        query: lookup.query,
        categoryLabel: '장소',
        radius: 2000,
        size: 3,
        reason: `${lookup.location}에서 말한 장소를 Kakao Local 키워드로 바로 찾습니다.`,
        detectedLocation: lookup.location,
        constraints,
        needsClarification: false
      };
    }
  }

  const explorationTheme = detectExplorationTheme(compact);
  if (explorationTheme && !compact.includes('중간') && !compact.includes('사이')) {
    if (!area) {
      return clarificationQuery(explorationTheme.key, explorationTheme.key);
    }

    return {
      query: `${area.label} ${explorationTheme.key}`,
      categoryGroupCode: undefined,
      categoryLabel: explorationTheme.key,
      x: area.x,
      y: area.y,
      radius: explorationTheme.radius,
      size: 3,
      reason: `${area.label} 주변을 ${explorationTheme.key} 테마에 맞춰 종류별로 나눠 탐색합니다.`,
      detectedLocation: area.label,
      constraints,
      explorationThemeKey: explorationTheme.key,
      needsClarification: false
    };
  }

  if (categoryRule) {
    if (!area) {
      return clarificationQuery(categoryRule.label, categoryRule.label);
    }

    return {
      query: buildCategoryQuery(area.label, categoryRule.label, compact),
      fallbackQueries: buildFallbackQueries(area, categoryRule),
      categoryGroupCode: area.x !== undefined && area.y !== undefined ? categoryRule.categoryGroupCode : undefined,
      categoryLabel: categoryRule.label,
      x: area.x,
      y: area.y,
      radius: categoryRule.radius,
      size: 3,
      reason: categoryRule.label === '영화관'
        ? `${area.label} 주변 영화관 후보를 Kakao Local에서 찾고, 가까운 영화관이 부족하면 인근 권역까지 확장 검색합니다.`
        : `${area.label} 주변 ${categoryRule.label} 후보를 Kakao Local ${area.x !== undefined && area.y !== undefined && categoryRule.categoryGroupCode ? '카테고리' : '키워드'} 검색으로 탐색합니다.`,
      detectedLocation: area.label,
      constraints,
      needsClarification: false
    };
  }

  if (compact.includes('홍대') && compact.includes('카페')) {
    return {
      query: compact.includes('조용') ? '홍대 조용한 카페' : '홍대 카페',
      categoryGroupCode: 'CE7',
      categoryLabel: '카페',
      radius: 2000,
      size: 3,
      reason: '채팅에서 언급된 홍대 주변 카페를 Kakao Local 키워드로 탐색합니다.',
      detectedLocation: '홍대',
      constraints,
      needsClarification: false
    };
  }

  if (compact.includes('성수') && compact.includes('카페')) {
    return {
      query: compact.includes('조용') ? '성수 조용한 카페' : '성수 카페',
      categoryGroupCode: 'CE7',
      categoryLabel: '카페',
      radius: 2000,
      size: 3,
      reason: '채팅에서 언급된 성수 주변 카페를 Kakao Local 키워드로 탐색합니다.',
      detectedLocation: '성수',
      constraints,
      needsClarification: false
    };
  }

  if (compact.includes('강남')) {
    return {
      query: compact.includes('카페') ? '강남 카페' : '강남 맛집',
      categoryGroupCode: compact.includes('카페') ? 'CE7' : 'FD6',
      categoryLabel: compact.includes('카페') ? '카페' : '맛집',
      radius: 2000,
      size: 3,
      reason: '채팅에서 언급된 강남 주변 장소를 Kakao Local 키워드로 탐색합니다.',
      detectedLocation: '강남',
      constraints,
      needsClarification: false
    };
  }

  return clarificationQuery(extractPlaceKeyword(compact));
}

function buildMidpointPlaceQuery(areas: KnownArea[], categoryRule: PlaceCategoryRule, constraints: string[] = []): MoyoPlaceQuery {
  const midpoint = coordinateMidpoint(areas);
  const originLabels = areas.map((area) => area.label);
  const label = `${originLabels.join('-')} 중간`;

  return {
    query: buildCategoryQuery(label, categoryRule.label, compactQueryTextFromConstraints(categoryRule.label, constraints)),
    fallbackQueries: buildMidpointFallbackQueries(midpoint, categoryRule),
    categoryGroupCode: categoryRule.categoryGroupCode,
    categoryLabel: categoryRule.label,
    x: midpoint.x,
    y: midpoint.y,
    radius: categoryRule.label === '영화관' ? 8000 : Math.max(categoryRule.radius, 5000),
    size: 3,
    reason: `${originLabels.join(', ')} 출발지의 좌표 평균을 중간점으로 잡고, 그 주변 ${categoryRule.label} 후보를 Kakao Local로 탐색합니다.`,
    detectedLocation: label,
    originLabels,
    constraints,
    needsClarification: false
  };
}

function compactQueryTextFromConstraints(categoryLabel: string, constraints: string[]): string {
  const keywords = constraints.flatMap((constraint) => {
    if (constraint === '조용한 분위기') {
      return ['조용'];
    }
    if (constraint === '작업/콘센트') {
      return ['콘센트'];
    }
    if (constraint === '후기 좋은 곳') {
      return ['후기좋'];
    }
    if (constraint === '오래 머물기 좋은 곳') {
      return ['오래머물'];
    }
    if (constraint === '예약 가능성') {
      return ['예약'];
    }
    if (constraint === '웨이팅 적은 곳') {
      return ['웨이팅'];
    }
    if (constraint === '영업 중 가능성') {
      return ['영업중'];
    }
    if (constraint === '여럿이 가기 좋은 곳') {
      return ['단체석'];
    }
    if (constraint === '사진 남기기 좋은 곳') {
      return ['사진'];
    }
    if (constraint === '주차 편한 곳') {
      return ['주차'];
    }
    return [];
  });
  return `${keywords.join('')}${categoryLabel}`;
}

function shouldTreatMultipleAreasAsMeetup(compactText: string, areas: KnownArea[], categoryRule: PlaceCategoryRule): boolean {
  if (areas.length < 2 || categoryRule.label === '건물') {
    return false;
  }

  return compactText.includes('근처')
    || compactText.includes('만나')
    || compactText.includes('모임')
    || areas.every((area) => area.label.endsWith('역'));
}

function coordinateMidpoint(areas: KnownArea[]): { x: number; y: number } {
  return {
    x: areas.reduce((sum, area) => sum + (area.x ?? 0), 0) / areas.length,
    y: areas.reduce((sum, area) => sum + (area.y ?? 0), 0) / areas.length
  };
}

export function createKakaoLocalClient(options: KakaoLocalClientOptions) {
  const fetcher = options.fetcher ?? globalThis.fetch;

  return {
    async searchKeyword(query: Omit<MoyoPlaceQuery, 'reason'>): Promise<MoyoPlaceCard[]> {
      const request = buildKakaoLocalKeywordSearchRequest({
        restApiKey: options.restApiKey,
        ...query,
        sort: query.x !== undefined && query.y !== undefined ? 'distance' : undefined
      });
      const response = await fetcher(request.url, {
        method: request.method,
        headers: request.headers
      });

      if (!response.ok) {
        throw new Error(`Kakao Local request failed: ${response.status ?? 'unknown'}`);
      }

      const payload = await response.json();
      const documents = (payload.documents ?? []) as KakaoLocalPlaceDocument[];
      return documents.map((document: KakaoLocalPlaceDocument) => normalizeKakaoPlace(document));
    },

    async searchCategory(query: {
      categoryGroupCode: KakaoCategoryGroupCode;
      x: number;
      y: number;
      radius: number;
      size?: number;
    }): Promise<MoyoPlaceCard[]> {
      const request = buildKakaoLocalCategorySearchRequest({
        restApiKey: options.restApiKey,
        ...query,
        sort: query.x !== undefined && query.y !== undefined ? 'distance' : undefined
      });
      const response = await fetcher(request.url, {
        method: request.method,
        headers: request.headers
      });

      if (!response.ok) {
        throw new Error(`Kakao Local request failed: ${response.status ?? 'unknown'}`);
      }

      const payload = await response.json();
      const documents = (payload.documents ?? []) as KakaoLocalPlaceDocument[];
      return documents.map((document: KakaoLocalPlaceDocument) => normalizeKakaoPlace(document));
    }
  };
}

export async function recommendMoyoPlaces(userText: string, options: KakaoLocalClientOptions): Promise<MoyoPlaceRecommendationResult> {
  const query = resolveMoyoPlaceQuery(userText);

  if (query.needsClarification) {
    return {
      source: 'needs-clarification',
      reason: query.clarificationQuestion ?? clarificationQuestion,
      cards: [],
      query
    };
  }

  if (!options.restApiKey) {
    return {
      source: 'demo-fallback',
      reason: query.reason,
      cards: fallbackCardsForQuery(query),
      query
    };
  }

  const client = createKakaoLocalClient(options);
  if (isCategorizedExplorationQuery(query)) {
    const cards = await recommendCategorizedPlaces(client, query, options);
    return {
      source: 'kakao-local',
      reason: query.reason,
      cards,
      query
    };
  }

  if (query.explorationThemeKey) {
    const theme = explorationThemes.find((entry) => entry.key === query.explorationThemeKey);
    if (theme) {
      const themedCards = await recommendThemedPlaces(client, query, theme);
      if (themedCards.length >= 2) {
        return {
          source: 'kakao-local',
          reason: query.reason,
          cards: themedCards,
          query
        };
      }
    }
  }

  if (wantsCuisineBreakdown(userText, query)) {
    const cuisineCards = await recommendCuisineCategorizedPlaces(client, query);
    if (cuisineCards.length >= 3) {
      return {
        source: 'kakao-local',
        reason: query.reason,
        cards: cuisineCards,
        query
      };
    }
  }

  let cards = shouldUseKeywordSearch(query) || !query.categoryGroupCode || query.x === undefined || query.y === undefined
    ? await client.searchKeyword(query)
    : await client.searchCategory({
        categoryGroupCode: query.categoryGroupCode,
        x: query.x,
        y: query.y,
        radius: query.radius,
        size: query.size
      });

  let broadenedFromQuery: string | undefined;
  const broaderKeyword = buildBroaderKeywordFallbackQuery(query);
  if (cards.length === 0 && broaderKeyword) {
    broadenedFromQuery = query.query;
    cards = await client.searchKeyword({
      ...query,
      query: broaderKeyword
    });
  }

  const refinedCards = query.categoryLabel === '영화관'
    ? await refineMovieTheaterCards(client, query, cards)
    : query.categoryLabel === '카페'
      ? await refineCafeCards(client, query, cards)
      : query.categoryLabel === '맛집'
        ? await refineRestaurantCards(client, query, cards)
      : isTourismQuery(query)
        ? cards.filter(isTourismCard)
    : cards;
  const resultCards = isTourismQuery(query) && options.tourApiServiceKey
    ? await enrichTourismCardsWithTourImages(refinedCards, options)
    : refinedCards;

  return {
    source: 'kakao-local',
    reason: query.reason,
    cards: resultCards,
    query,
    broadenedFromQuery
  };
}

function buildBroaderKeywordFallbackQuery(query: MoyoPlaceQuery): string | undefined {
  if (!query.detectedLocation || !query.categoryLabel || (query.constraints ?? []).length === 0) {
    return undefined;
  }

  const broadQuery = `${query.detectedLocation} ${query.categoryLabel}`;
  return query.query === broadQuery ? undefined : broadQuery;
}

export async function recommendMoyoItinerary(
  userText: string,
  options: KakaoLocalClientOptions
): Promise<MoyoItineraryRecommendationResult> {
  const query = resolveMoyoItineraryQuery(userText);

  if (query.needsClarification) {
    return {
      source: 'needs-clarification',
      reason: query.clarificationQuestion ?? clarificationQuestion,
      query,
      days: [],
      cards: []
    };
  }

  if (!options.restApiKey) {
    const cards = fallbackItineraryCards(query);
    const days = buildItineraryDays(query, cardsByGroup(cards));
    return {
      source: 'demo-fallback',
      reason: query.reason,
      query,
      days,
      cards: cardsFromItineraryDays(days)
    };
  }

  const client = createKakaoLocalClient(options);
  const groupCards = await searchItineraryGroups(client, query);
  const days = buildItineraryDays(query, groupCards);

  return {
    source: 'kakao-local',
    reason: query.reason,
    query,
    days,
    cards: cardsFromItineraryDays(days)
  };
}

async function recommendCategorizedPlaces(
  client: ReturnType<typeof createKakaoLocalClient>,
  query: MoyoPlaceQuery,
  options: KakaoLocalClientOptions
): Promise<MoyoPlaceCard[]> {
  const specs = buildCategorizedSearchSpecs(query);
  const results = await Promise.all(specs.map(async (spec) => {
    const cards = await client.searchKeyword({
      ...query,
      query: spec.query,
      categoryGroupCode: undefined,
      size: spec.size
    });
    return cards
      .filter(spec.filter)
      .slice(0, 2)
      .map((card) => ({ ...card, groupLabel: spec.groupLabel }));
  }));
  const cards = uniqueCards(results.flat());
  return options.tourApiServiceKey
    ? enrichTourismCardsWithTourImages(cards, options)
    : cards;
}

const cuisineGroups: Array<{ label: string; keyword: string; metaCues: string[] }> = [
  { label: '한식', keyword: '한식', metaCues: ['한식', '국밥', '백반', '한정식', '찌개', '국수'] },
  { label: '중식', keyword: '중식', metaCues: ['중식', '중국요리', '마라'] },
  { label: '일식', keyword: '일식', metaCues: ['일식', '돈까스', '초밥', '스시', '라멘', '우동', '회', '횟집'] },
  { label: '양식', keyword: '양식', metaCues: ['양식', '피자', '파스타', '스테이크', '햄버거', '브런치'] },
  { label: '분식·간식', keyword: '분식', metaCues: ['분식', '간식', '떡볶이'] },
  { label: '고기·구이', keyword: '고깃집', metaCues: ['육류', '고기', '구이', '갈비', '곱창', '삼겹'] }
];

const specificCuisineKeywords = [
  '한식', '중식', '일식', '양식', '분식', '치킨', '피자', '버거', '햄버거', '국밥', '파스타', '초밥', '스시',
  '마라', '곱창', '삼겹', '갈비', '고깃', '고기집', '쌀국수', '베트남', '태국', '멕시', '인도', '족발', '보쌈',
  '떡볶이', '라멘', '우동', '돈까스', '횟집', '회집', '뷔페', '브런치', '디저트'
];

/** 종류·메뉴·제약 없이 "그 지역 맛집"을 넓게 물어본 경우에만 cuisine별로 묶어 보여준다. */
function wantsCuisineBreakdown(userText: string, query: MoyoPlaceQuery): boolean {
  if (query.categoryLabel !== '맛집') {
    return false;
  }
  if ((query.constraints ?? []).length > 0) {
    return false;
  }
  const compact = userText.replace(/^모요야[,\s]*/u, '').replace(/\s/g, '');
  if (includesText(compact, specificCuisineKeywords)) {
    return false;
  }
  // 좌표가 있으면 단일 지역이든 중간지점이든 "한식 맛집"처럼 좌표 주변을 종류별로 검색할 수 있다.
  const hasCoords = query.x !== undefined && query.y !== undefined;
  if (hasCoords) {
    return true;
  }
  // 좌표가 없는 "사이/중간" 가짜 위치(예: 강남-홍대 사이)는 키워드 검색이 안 되므로 종류별 분리 제외.
  if (query.detectedLocation && includesText(query.detectedLocation, ['중간', '사이'])) {
    return false;
  }
  return Boolean(query.detectedLocation);
}

interface ExplorationGroupSpec {
  groupLabel: string;
  keyword: string;
  filter: (card: MoyoPlaceCard) => boolean;
}

interface ExplorationTheme {
  key: string;
  detect: string[];
  radius: number;
  groups: ExplorationGroupSpec[];
}

const explorationThemes: ExplorationTheme[] = [
  {
    key: '회식·모임',
    detect: ['회식', '회식장소', '단체모임', '단체회식', '모임장소', '뒤풀이', '워크샵장소'],
    radius: 3000,
    groups: [
      { groupLabel: '식당', keyword: '맛집', filter: isFoodCard },
      { groupLabel: '고기·구이', keyword: '고깃집', filter: isFoodCard },
      { groupLabel: '술집·호프', keyword: '술집', filter: (card) => isFoodCard(card) || includesText(card.meta, ['술집', '주점', '호프', '이자카야', '포차', '바', '와인']) },
      { groupLabel: '2차 카페', keyword: '카페', filter: isCafeCard }
    ]
  },
  {
    key: '산책',
    detect: ['산책코스', '둘레길', '걷기좋'],
    radius: 6000,
    groups: [
      { groupLabel: '공원', keyword: '공원', filter: isUsefulBroadPlace },
      { groupLabel: '산책로', keyword: '산책로', filter: isUsefulBroadPlace },
      { groupLabel: '하천·강변', keyword: '하천 산책', filter: isUsefulBroadPlace },
      { groupLabel: '둘레길·숲', keyword: '둘레길', filter: isUsefulBroadPlace },
      { groupLabel: '쉬어갈 카페', keyword: '카페', filter: isCafeCard }
    ]
  },
  {
    key: '데이트',
    detect: ['데이트', '데이트코스', '커플', '기념일코스'],
    radius: 4000,
    groups: [
      { groupLabel: '분위기 맛집', keyword: '분위기 좋은 맛집', filter: isFoodCard },
      { groupLabel: '감성 카페', keyword: '감성 카페', filter: isCafeCard },
      { groupLabel: '전시·문화', keyword: '전시', filter: (card) => includesText(card.meta, ['문화,예술', '전시', '미술관', '박물관', '갤러리']) },
      { groupLabel: '영화관', keyword: '영화관', filter: (card) => card.meta.includes('영화관') },
      { groupLabel: '산책·야경', keyword: '야경 명소', filter: isUsefulBroadPlace }
    ]
  },
  {
    key: '자전거',
    detect: ['자전거', '라이딩', '따릉이', '자전거코스', '자전거길'],
    radius: 9000,
    groups: [
      { groupLabel: '라이딩 공원', keyword: '공원', filter: isUsefulBroadPlace },
      { groupLabel: '한강·하천', keyword: '한강공원', filter: isUsefulBroadPlace },
      { groupLabel: '자전거 대여', keyword: '자전거 대여소', filter: isUsefulBroadPlace },
      { groupLabel: '자전거 매장', keyword: '자전거 매장', filter: isUsefulBroadPlace },
      { groupLabel: '라이딩 후 카페', keyword: '카페', filter: isCafeCard }
    ]
  }
];

function detectExplorationTheme(compactText: string): ExplorationTheme | undefined {
  return explorationThemes.find((theme) => includesText(compactText, theme.detect));
}

async function recommendThemedPlaces(
  client: ReturnType<typeof createKakaoLocalClient>,
  query: MoyoPlaceQuery,
  theme: ExplorationTheme
): Promise<MoyoPlaceCard[]> {
  const useCoords = query.x !== undefined && query.y !== undefined;
  const region = query.detectedLocation ?? query.query;
  const results = await Promise.all(theme.groups.map(async (group) => {
    const cards = await client.searchKeyword({
      ...query,
      query: useCoords ? group.keyword : `${region} ${group.keyword}`,
      categoryGroupCode: undefined,
      radius: theme.radius,
      size: 5
    });
    return cards
      .filter(group.filter)
      .slice(0, 2)
      .map((card) => ({ ...card, groupLabel: group.groupLabel }));
  }));
  return uniqueCards(results.flat());
}

async function recommendCuisineCategorizedPlaces(
  client: ReturnType<typeof createKakaoLocalClient>,
  query: MoyoPlaceQuery
): Promise<MoyoPlaceCard[]> {
  const useCoords = query.x !== undefined && query.y !== undefined;
  const region = query.detectedLocation ?? query.query.replace(/\s*맛집$/u, '').trim();
  const results = await Promise.all(cuisineGroups.map(async (group) => {
    const cards = await client.searchKeyword({
      ...query,
      query: useCoords ? `${group.keyword} 맛집` : `${region} ${group.keyword}`,
      categoryGroupCode: undefined,
      size: 5
    });
    return cards
      .filter((card) => isFoodCard(card) && includesText(card.meta, group.metaCues))
      .slice(0, 2)
      .map((card) => ({ ...card, groupLabel: group.label }));
  }));
  return uniqueCards(results.flat());
}

function buildCategorizedSearchSpecs(query: MoyoPlaceQuery): CategorizedSearchSpec[] {
  const region = query.detectedLocation ?? query.query.replace(/\s*(가볼만한 곳|핫플|관광 명소|명소)$/u, '').trim();
  return [
    {
      groupLabel: '바다/명소',
      query: query.categoryLabel === '벚꽃 명소' ? query.query : `${region} 가볼만한 곳`,
      size: 6,
      filter: isUsefulTourismCard
    },
    {
      groupLabel: '맛집',
      query: `${region} 맛집`,
      size: 5,
      filter: isFoodCard
    },
    {
      groupLabel: '카페',
      query: `${region} 카페`,
      size: 5,
      filter: isCafeCard
    },
    {
      groupLabel: '산책/야경',
      query: `${region} 산책 명소`,
      size: 5,
      filter: isUsefulTourismCard
    },
    {
      groupLabel: '놀거리',
      query: buildActivityQuery(region),
      size: 5,
      filter: isActivityCard
    }
  ];
}

function resolveMoyoItineraryQuery(userText: string): MoyoItineraryQuery {
  const normalized = userText.replace(/^모요야[,\s]*/u, '').trim();
  const compact = normalized.replace(/\s/g, '');
  const area = detectKnownArea(compact) ?? detectFreeformTravelRegion(normalized);
  const duration = detectTravelDuration(compact);

  if (!area) {
    return {
      region: '',
      days: duration.days,
      nights: duration.nights,
      label: duration.label,
      reason: clarificationQuestion,
      needsClarification: true,
      clarificationQuestion: '어느 지역 여행 코스를 짤까요? 예: 부산 당일 여행 코스, 대구 1박2일 코스'
    };
  }

  return {
    region: area.label,
    days: duration.days,
    nights: duration.nights,
    label: duration.label,
    reason: `${area.label}에서 ${duration.label} 동안 친구들이 함께 움직이기 좋도록 명소, 식사, 카페, 저녁 동선을 나눠 구성합니다.`,
    needsClarification: false
  };
}

function detectTravelDuration(compactText: string): { days: number; nights: number; label: string } {
  const nightsDaysMatch = compactText.match(/(\d+)박(\d+)일/u);
  if (nightsDaysMatch) {
    const nights = Number(nightsDaysMatch[1]);
    const days = Number(nightsDaysMatch[2]);
    return {
      nights,
      days,
      label: `${nights}박 ${days}일`
    };
  }

  if (compactText.includes('당일')) {
    return {
      nights: 0,
      days: 1,
      label: '당일'
    };
  }

  return {
    nights: 0,
    days: 1,
    label: '당일'
  };
}

function detectFreeformTravelRegion(text: string): KnownArea | undefined {
  const cleaned = text
    .replace(/여행\s*코스|여행코스|코스\s*짜줘|코스짜줘|추천해줘|짜줘|당일|[0-9]+박\s*[0-9]+일/gu, '')
    .trim();
  const region = cleaned.split(/\s+/u)[0];
  if (!region) {
    return undefined;
  }

  return {
    label: region,
    aliases: [region]
  };
}

interface ItineraryGroups {
  attractions: MoyoPlaceCard[];
  foods: MoyoPlaceCard[];
  cafes: MoyoPlaceCard[];
  evening: MoyoPlaceCard[];
}

async function searchItineraryGroups(
  client: ReturnType<typeof createKakaoLocalClient>,
  query: MoyoItineraryQuery
): Promise<ItineraryGroups> {
  const size = Math.min(15, Math.max(6, query.days * 4));
  const rawAttractions = await client.searchKeyword({ query: `${query.region} 가볼만한 곳`, radius: 12000, size });
  const attractions = uniqueCards(rawAttractions.filter(isUsefulTourismCard).map((card) => ({ ...card, groupLabel: '명소' })));
  const foodAnchor = attractions[1] ?? attractions[0];
  const cafeAnchor = attractions[1] ?? attractions[0];
  const [foods, cafes, evening] = await Promise.all([
    client.searchKeyword({
      query: foodAnchor ? `${foodAnchor.title} 맛집` : `${query.region} 맛집`,
      x: foodAnchor?.x,
      y: foodAnchor?.y,
      radius: foodAnchor ? 3500 : 12000,
      size
    }),
    client.searchKeyword({
      query: cafeAnchor ? `${cafeAnchor.title} 카페` : `${query.region} 카페`,
      x: cafeAnchor?.x,
      y: cafeAnchor?.y,
      radius: cafeAnchor ? 3500 : 12000,
      size: Math.min(size, 8)
    }),
    client.searchKeyword({ query: `${query.region} 야경 명소`, radius: 12000, size: Math.min(size, 8) })
  ]);

  return {
    attractions,
    foods: uniqueCards(foods.filter(isFoodCard).map((card) => ({ ...card, groupLabel: '맛집' }))),
    cafes: uniqueCards(cafes.filter(isCafeCard).map((card) => ({ ...card, groupLabel: '카페' }))),
    evening: uniqueCards(evening.filter(isUsefulTourismCard).map((card) => ({ ...card, groupLabel: '야경' })))
  };
}

function buildItineraryDays(query: MoyoItineraryQuery, groups: ItineraryGroups): MoyoItineraryDay[] {
  return Array.from({ length: query.days }, (_unused, index) => {
    const attractionStart = pickCard(groups.attractions, index * 2);
    const lunch = pickCard(groups.foods, index * 2);
    const attractionNext = pickCard(groups.attractions, index * 2 + 1);
    const cafe = pickCard(groups.cafes, index);
    const dinner = pickCard(groups.foods, index * 2 + 1);
    const evening = pickCard(groups.evening, index) ?? pickCard(groups.attractions, index * 2 + 2);
    const slots = [
      slot('오전', attractionStart, '도착 직후 무리 없이 걷고 사진 남기기 좋은 시작점이에요.'),
      slot('점심', lunch, '단톡방 인원이 같이 식사하기 좋은 실제 맛집 후보예요.'),
      slot('오후', attractionNext, '오전과 분위기가 겹치지 않게 체험/명소 쪽으로 이어가요.'),
      slot('카페', cafe, '중간에 쉬면서 다음 이동을 정하기 좋은 구간이에요.'),
      slot('저녁', dinner, '하루 마무리 전에 제대로 먹는 식사 슬롯이에요.'),
      slot('야경', evening, '사진과 회상 카드로 남기기 좋은 마무리 장소예요.')
    ].filter((item): item is MoyoItinerarySlot => Boolean(item));

    return {
      day: index + 1,
      slots
    };
  });
}

function slot(label: string, place: MoyoPlaceCard | undefined, note: string): MoyoItinerarySlot | undefined {
  if (!place) {
    return undefined;
  }

  return {
    label,
    place,
    note
  };
}

function pickCard(cards: MoyoPlaceCard[], index: number): MoyoPlaceCard | undefined {
  if (cards.length === 0) {
    return undefined;
  }
  return cards[index % cards.length];
}

function cardsByGroup(cards: MoyoPlaceCard[]): ItineraryGroups {
  return {
    attractions: cards.filter((card) => card.groupLabel === '명소'),
    foods: cards.filter((card) => card.groupLabel === '맛집'),
    cafes: cards.filter((card) => card.groupLabel === '카페'),
    evening: cards.filter((card) => card.groupLabel === '야경')
  };
}

function cardsFromItineraryDays(days: MoyoItineraryDay[]): MoyoPlaceCard[] {
  return uniqueCards(days.flatMap((day) => day.slots.map((slot) => slot.place)));
}

function fallbackItineraryCards(query: MoyoItineraryQuery): MoyoPlaceCard[] {
  // 슬롯 빌더가 일자별로 index를 바꿔 뽑으므로, 종류별로 2개 이상 둬서 1일차와 2일차가 겹치지 않게 한다.
  return [
    fallbackCard(`${query.region} 대표 명소`, `${query.region} 여행 시작점`, 'Kakao Local fallback · 명소', '명소'),
    fallbackCard(`${query.region} 산책 명소`, `${query.region} 오후 산책 후보`, 'Kakao Local fallback · 명소', '명소'),
    fallbackCard(`${query.region} 전망 명소`, `${query.region} 둘째 날 시작점`, 'Kakao Local fallback · 명소', '명소'),
    fallbackCard(`${query.region} 골목 명소`, `${query.region} 둘째 날 산책 후보`, 'Kakao Local fallback · 명소', '명소'),
    fallbackCard(`${query.region} 로컬 맛집`, `${query.region} 점심 후보`, 'Kakao Local fallback · 맛집', '맛집'),
    fallbackCard(`${query.region} 저녁 맛집`, `${query.region} 저녁 후보`, 'Kakao Local fallback · 맛집', '맛집'),
    fallbackCard(`${query.region} 시장 먹거리`, `${query.region} 둘째 날 점심 후보`, 'Kakao Local fallback · 맛집', '맛집'),
    fallbackCard(`${query.region} 향토 맛집`, `${query.region} 둘째 날 저녁 후보`, 'Kakao Local fallback · 맛집', '맛집'),
    fallbackCard(`${query.region} 포근 카페`, `${query.region} 휴식 후보`, 'Kakao Local fallback · 카페', '카페'),
    fallbackCard(`${query.region} 골목 카페`, `${query.region} 둘째 날 휴식 후보`, 'Kakao Local fallback · 카페', '카페'),
    fallbackCard(`${query.region} 야경 포인트`, `${query.region} 마무리 후보`, 'Kakao Local fallback · 야경', '야경'),
    fallbackCard(`${query.region} 노을 명소`, `${query.region} 둘째 날 마무리 후보`, 'Kakao Local fallback · 야경', '야경')
  ];
}

async function enrichTourismCardsWithTourImages(
  cards: MoyoPlaceCard[],
  options: KakaoLocalClientOptions
): Promise<MoyoPlaceCard[]> {
  if (!options.tourApiServiceKey || cards.length === 0) {
    return cards;
  }

  const tourClient = createTourApiClient({
    serviceKey: options.tourApiServiceKey,
    fetcher: options.tourApiFetcher
  });

  return Promise.all(cards.map(async (card) => {
    const tourCards = await tourClient.searchKeyword({
      keyword: card.title,
      contentTypeId: '12',
      size: 3
    });
    const imageSource = findBestTourImageMatch(card.title, tourCards);
    if (!imageSource?.imageUrl) {
      return card;
    }
    return {
      ...card,
      imageUrl: imageSource.imageUrl,
      thumbnailUrl: imageSource.thumbnailUrl
    };
  }));
}

function findBestTourImageMatch(title: string, tourCards: MoyoPlaceCard[]): MoyoPlaceCard | undefined {
  return tourCards.find((card) => card.title === title)
    ?? tourCards.find((card) => card.title.includes(title) || title.includes(card.title))
    ?? tourCards.find((card) => card.imageUrl);
}

async function refineMovieTheaterCards(
  client: ReturnType<typeof createKakaoLocalClient>,
  query: MoyoPlaceQuery,
  initialCards: MoyoPlaceCard[]
): Promise<MoyoPlaceCard[]> {
  let movieCards = uniqueCards(initialCards.filter(isMovieTheaterCard));
  let fallbackSearchCount = 0;
  const minimumFallbackSearchCount = query.originLabels && query.originLabels.length >= 2 ? 2 : 0;

  for (const fallbackQuery of query.fallbackQueries ?? []) {
    if (movieCards.length >= query.size && fallbackSearchCount >= minimumFallbackSearchCount) {
      break;
    }

    fallbackSearchCount += 1;
    const fallbackCards = await client.searchKeyword({
      ...query,
      query: fallbackQuery.query,
      radius: fallbackQuery.radius ?? query.radius,
      size: Math.max(query.size, 10),
      categoryGroupCode: undefined
    });
    movieCards = uniqueCards([...movieCards, ...fallbackCards.filter(isMovieTheaterCard)]);
  }

  const recognizedMovieCards = movieCards.filter(isRecognizedMovieBrandCard);
  const rankedCards = recognizedMovieCards.length >= query.size ? recognizedMovieCards : movieCards;
  return sortCardsByDistance(rankedCards).slice(0, query.size);
}

async function refineCafeCards(
  client: ReturnType<typeof createKakaoLocalClient>,
  query: MoyoPlaceQuery,
  initialCards: MoyoPlaceCard[]
): Promise<MoyoPlaceCard[]> {
  const constrained = isConstrainedCafeQuery(query);
  let cafeCards = uniqueCards(initialCards.filter((card) => isCafeCandidateCard(card, constrained)));

  for (const fallbackQuery of buildCafeFallbackQueries(query)) {
    if (!constrained && cafeCards.length >= query.size) {
      break;
    }

    const fallbackCards = await client.searchKeyword({
      ...query,
      query: fallbackQuery.query,
      radius: fallbackQuery.radius ?? query.radius,
      size: Math.max(query.size, 8),
      categoryGroupCode: undefined
    });
    cafeCards = uniqueCards([...cafeCards, ...fallbackCards.filter((card) => isCafeCandidateCard(card, constrained))]);
  }

  return sortCafeCards(cafeCards, query).slice(0, query.size);
}

async function refineRestaurantCards(
  client: ReturnType<typeof createKakaoLocalClient>,
  query: MoyoPlaceQuery,
  initialCards: MoyoPlaceCard[]
): Promise<MoyoPlaceCard[]> {
  const constrained = isConstrainedRestaurantQuery(query);
  let restaurantCards = uniqueCards(initialCards.filter(isFoodCard));

  for (const fallbackQuery of buildRestaurantFallbackQueries(query)) {
    if (!constrained && restaurantCards.length >= query.size) {
      break;
    }

    const fallbackCards = await client.searchKeyword({
      ...query,
      query: fallbackQuery.query,
      radius: fallbackQuery.radius ?? query.radius,
      size: Math.max(query.size, 8),
      categoryGroupCode: undefined
    });
    restaurantCards = uniqueCards([...restaurantCards, ...fallbackCards.filter(isFoodCard)]);
  }

  return sortRestaurantCards(restaurantCards, query).slice(0, query.size);
}

function buildCafeFallbackQueries(query: MoyoPlaceQuery): Array<{ query: string; radius?: number }> {
  if (isConstrainedCafeQuery(query)) {
    const radius = query.radius;
    const labels = query.originLabels && query.originLabels.length > 0
      ? query.originLabels
      : query.detectedLocation
        ? [query.detectedLocation]
        : [];

    return labels.flatMap((label) => [
      { query: `${label} 스터디카페`, radius },
      { query: `${label} 작업 카페`, radius },
      { query: `${label} 콘센트 카페`, radius },
      { query: `${label} 북카페`, radius }
    ]);
  }

  if (query.originLabels && query.originLabels.length > 0) {
    return query.originLabels.map((origin) => ({
      query: `${origin} 카페`,
      radius: Math.max(query.radius, 5000)
    }));
  }

  const location = query.detectedLocation;
  return location ? [{ query: `${location} 카페`, radius: query.radius }] : [];
}

function buildRestaurantFallbackQueries(query: MoyoPlaceQuery): Array<{ query: string; radius?: number }> {
  if (!isConstrainedRestaurantQuery(query)) {
    return [];
  }

  const location = query.detectedLocation ?? query.originLabels?.[0];
  if (!location) {
    return [];
  }

  const text = `${query.query} ${(query.constraints ?? []).join(' ')}`;
  const radius = query.radius;
  const queries: Array<{ query: string; radius?: number }> = [];
  if (includesText(text, ['예약', '예약 가능성'])) {
    queries.push({ query: `${location} 예약 식당`, radius }, { query: `${location} 예약 맛집`, radius });
  }
  if (includesText(text, ['단체석', '단체', '회식', '여럿이 가기 좋은 곳'])) {
    queries.push({ query: `${location} 단체석 식당`, radius }, { query: `${location} 회식 맛집`, radius });
  }
  if (includesText(text, ['웨이팅', '대기', '웨이팅 적은 곳'])) {
    queries.push({ query: `${location} 웨이팅 없는 맛집`, radius }, { query: `${location} 대기 적은 맛집`, radius });
  }
  if (includesText(text, ['영업중', '문연', '영업 중 가능성'])) {
    queries.push({ query: `${location} 영업중 맛집`, radius }, { query: `${location} 지금 문 연 식당`, radius });
  }
  if (includesText(text, ['사진', '포토', '사진 남기기 좋은 곳'])) {
    queries.push({ query: `${location} 분위기 좋은 맛집`, radius }, { query: `${location} 사진 좋은 식당`, radius });
  }
  if (includesText(text, ['주차', '주차 편한 곳'])) {
    queries.push({ query: `${location} 주차 가능 식당`, radius });
  }
  queries.push({ query: `${location} 맛집`, radius });

  return uniqueSearchQueries(queries, query.query);
}

function uniqueSearchQueries(
  queries: Array<{ query: string; radius?: number }>,
  initialQuery: string
): Array<{ query: string; radius?: number }> {
  const seen = new Set([initialQuery]);
  return queries.filter((query) => {
    if (seen.has(query.query)) {
      return false;
    }
    seen.add(query.query);
    return true;
  });
}

function isMovieTheaterCard(card: MoyoPlaceCard): boolean {
  return card.meta.includes('영화,영상 > 영화관')
    || includesText(card.title, ['CGV', '메가박스', '롯데시네마', '씨네큐', '리클라이너 영화관']);
}

function isActualDrinkCafeCard(card: MoyoPlaceCard): boolean {
  return card.meta.includes('음식점 > 카페')
    && !includesText(card.meta, ['키즈카페', '만화카페'])
    && !includesText(card.title, ['키즈카페', '만화카페', '벌툰']);
}

function isCafeCandidateCard(card: MoyoPlaceCard, constrained: boolean): boolean {
  if (isActualDrinkCafeCard(card)) {
    return true;
  }

  return constrained && includesText(`${card.title} ${card.meta}`, [
    '스터디카페',
    '북카페',
    '작업',
    '콘센트',
    '워크',
    '라운지',
    '장소대여'
  ]);
}

function sortCafeCards(cards: MoyoPlaceCard[], query: MoyoPlaceQuery): MoyoPlaceCard[] {
  if (!isConstrainedCafeQuery(query)) {
    return sortCardsByDistance(cards);
  }

  return [...cards].sort((left, right) => {
    const scoreDelta = cafeConstraintScore(right, query) - cafeConstraintScore(left, query);
    return scoreDelta !== 0 ? scoreDelta : distanceFromMeta(left.meta) - distanceFromMeta(right.meta);
  });
}

function sortRestaurantCards(cards: MoyoPlaceCard[], query: MoyoPlaceQuery): MoyoPlaceCard[] {
  if (!isConstrainedRestaurantQuery(query)) {
    return sortCardsByDistance(cards);
  }

  return [...cards].sort((left, right) => {
    const scoreDelta = restaurantConstraintScore(right, query) - restaurantConstraintScore(left, query);
    return scoreDelta !== 0 ? scoreDelta : distanceFromMeta(left.meta) - distanceFromMeta(right.meta);
  });
}

function restaurantConstraintScore(card: MoyoPlaceCard, query: MoyoPlaceQuery): number {
  const text = `${card.title} ${card.subtitle} ${card.meta}`;
  const constraintText = `${query.query} ${(query.constraints ?? []).join(' ')}`;
  let score = isFoodCard(card) ? 1 : 0;
  if (includesText(constraintText, ['예약']) && includesText(text, ['예약'])) {
    score += 6;
  }
  if (includesText(constraintText, ['단체', '회식', '여럿이 가기 좋은 곳']) && includesText(text, ['단체', '회식', '고깃집', '육류', '룸'])) {
    score += 5;
  }
  if (includesText(constraintText, ['웨이팅', '대기']) && includesText(text, ['웨이팅', '대기', '줄서'])) {
    score += 4;
  }
  if (includesText(constraintText, ['영업중', '문연', '영업 중 가능성']) && includesText(text, ['24시', '영업', '오픈'])) {
    score += 4;
  }
  if (includesText(constraintText, ['사진', '포토', '사진 남기기 좋은 곳']) && includesText(text, ['뷰', '전망', '분위기', '루프탑'])) {
    score += 3;
  }
  if (includesText(constraintText, ['주차']) && includesText(text, ['주차'])) {
    score += 3;
  }
  return score;
}

function cafeConstraintScore(card: MoyoPlaceCard, query: MoyoPlaceQuery): number {
  const text = `${card.title} ${card.subtitle} ${card.meta}`;
  const constraintText = `${query.query} ${(query.constraints ?? []).join(' ')}`;
  let score = 0;
  if (includesText(constraintText, ['조용']) && includesText(text, ['스터디카페', '북카페', '라운지', '조용'])) {
    score += 3;
  }
  if (includesText(constraintText, ['콘센트']) && includesText(text, ['콘센트', '스터디카페', '작업', '워크', '라운지'])) {
    score += 4;
  }
  if (includesText(constraintText, ['노트북', '작업']) && includesText(text, ['노트북', '스터디카페', '작업', '워크', '라운지'])) {
    score += 3;
  }
  return score;
}

function includesText(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}

function isRecognizedMovieBrandCard(card: MoyoPlaceCard): boolean {
  return includesText(card.title, ['CGV', '메가박스', '롯데시네마', '씨네큐']);
}

function uniqueCards(cards: MoyoPlaceCard[]): MoyoPlaceCard[] {
  const seen = new Set<string>();
  return cards.filter((card) => {
    const key = `${card.title}|${card.subtitle}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function sortCardsByDistance(cards: MoyoPlaceCard[]): MoyoPlaceCard[] {
  return [...cards].sort((left, right) => distanceFromMeta(left.meta) - distanceFromMeta(right.meta));
}

function distanceFromMeta(meta: string): number {
  const match = meta.match(/^(\d+)m/u);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

function fallbackCardsForQuery(query: MoyoPlaceQuery): MoyoPlaceCard[] {
  if (isCategorizedExplorationQuery(query)) {
    const region = query.detectedLocation ?? '요청 지역';
    return [
      fallbackCard(`${region} 대표 명소`, `${region}에서 먼저 볼 만한 명소`, 'Kakao Local fallback · 명소', '바다/명소'),
      fallbackCard(`${region} 로컬 맛집`, `${region} 일정에 넣기 좋은 식사 후보`, 'Kakao Local fallback · 맛집', '맛집'),
      fallbackCard(`${region} 포근 카페`, `${region}에서 쉬어가기 좋은 카페 후보`, 'Kakao Local fallback · 카페', '카페'),
      fallbackCard(`${region} 산책길`, `${region}에서 걷기 좋은 후보`, 'Kakao Local fallback · 산책', '산책/야경'),
      fallbackCard(`${region} 놀거리`, `${region}에서 체험하기 좋은 후보`, 'Kakao Local fallback · 놀거리', '놀거리')
    ];
  }

  if (query.query.includes('합정')) {
    return [
      fallbackCard('합정 말랑식당', '강남-홍대 중간 후보', '이동 부담 낮음'),
      fallbackCard('상수 포근카페', '조용한 대화 후보', '대중교통 접근 좋음'),
      fallbackCard('당산 새싹라운지', '인원 많은 모임 후보', '모임 좌석 후보')
    ];
  }

  if (query.originLabels && query.originLabels.length >= 2 && query.categoryLabel === '카페') {
    const originText = query.originLabels.join('과 ');
    if (isConstrainedCafeQuery(query)) {
      return [
        fallbackCard('상봉역 콘센트 스터디카페', `${query.detectedLocation ?? '중간권역'}에서 조용히 노트북 펼기 좋은 후보`, '콘센트 · 스터디/작업 후보'),
        fallbackCard('망우역 작업 라운지카페', `${originText} 이동 부담을 나누면서 오래 앉기 좋은 후보`, '작업 좌석 · 콘센트 후보'),
        fallbackCard('먹골역 북카페 새싹룸', '대화 소음이 적고 천천히 머물기 좋은 후보', '조용한 분위기 · 북카페 후보')
      ];
    }

    return [
      fallbackCard('상봉역 포근카페', `${query.detectedLocation ?? '중간권역'}에서 만나기 좋은 카페 후보`, '중간권역 후보'),
      fallbackCard('망우역 말랑커피', `${originText} 이동 부담을 나누기 좋은 후보`, '중간권역 후보'),
      fallbackCard('먹골역 새싹라운지', '조용히 이야기하기 좋은 카페 후보', '중간권역 후보')
    ];
  }

  if (query.query.includes('영화관')) {
    return [
      fallbackCard('CGV 왕십리', '동대문구-정자 사이 영화관 후보', '왕십리역 접근'),
      fallbackCard('롯데시네마 건대입구', '식사와 영화 동선이 쉬운 후보', '건대입구역 접근'),
      fallbackCard('메가박스 코엑스', '정자 방향 이동 후 선택 가능한 후보', '대형 상영관 후보')
    ];
  }

  if (query.categoryLabel === '건물') {
    return [
      fallbackCard(`${query.query} 위치 후보`, `${query.detectedLocation ?? '요청 지역'}에서 찾은 건물 후보`, 'Kakao Local fallback'),
      fallbackCard(`${query.query} 주변 입구`, '만남 장소로 쓰기 쉬운 입구 후보', 'Kakao Local fallback'),
      fallbackCard(`${query.query} 주변 카페`, '도착 후 대기하기 좋은 주변 후보', 'Kakao Local fallback')
    ];
  }

  if (query.categoryLabel === '주차장') {
    return [
      fallbackCard(`${query.detectedLocation ?? '요청 지역'} 공영주차장`, '차량 모임용 주차 후보', 'Kakao Local fallback'),
      fallbackCard(`${query.detectedLocation ?? '요청 지역'}역 환승주차장`, '대중교통 환승 후보', 'Kakao Local fallback'),
      fallbackCard(`${query.detectedLocation ?? '요청 지역'} 중심상가 주차장`, '식사 전후 이용 후보', 'Kakao Local fallback')
    ];
  }

  if (query.categoryLabel === '병원') {
    return [
      fallbackCard(`${query.detectedLocation ?? '요청 지역'} 가까운 병원`, '현재 지역 기준 병원 후보', 'Kakao Local fallback'),
      fallbackCard(`${query.detectedLocation ?? '요청 지역'} 내과 후보`, '가벼운 진료 후보', 'Kakao Local fallback'),
      fallbackCard(`${query.detectedLocation ?? '요청 지역'} 응급 진료 후보`, '급한 상황 확인 후보', 'Kakao Local fallback')
    ];
  }

  if (query.query.includes('성수')) {
    return [
      fallbackCard('성수 말랑카페', '대화하기 좋은 성수 카페 후보', 'Kakao Local fallback'),
      fallbackCard('서울숲 포근커피', '산책 후 들르기 좋은 후보', 'Kakao Local fallback'),
      fallbackCard('뚝섬 새싹라운지', '콘센트와 좌석 여유 후보', 'Kakao Local fallback')
    ];
  }

  if (query.query.includes('홍대')) {
    return [
      fallbackCard('홍대 포근카페', '조용한 대화용 카페', 'Kakao Local fallback'),
      fallbackCard('연남 말랑라운지', '디저트와 단체 좌석', 'Kakao Local fallback'),
      fallbackCard('합정 새싹커피', '역에서 가까운 만남 장소', 'Kakao Local fallback')
    ];
  }

  return [
    fallbackCard('강남역 말랑식당', '단톡방 모임용 한식 맛집', 'Kakao Local fallback'),
    fallbackCard('역삼 포근분식', '가볍게 만나기 좋은 곳', 'Kakao Local fallback'),
    fallbackCard('신논현 새싹키친', '대화하기 좋은 저녁 장소', 'Kakao Local fallback')
  ];
}

function includesMovieKeyword(text: string): boolean {
  return text.includes('영화') || text.includes('극장') || text.includes('시네마') || text.includes('CGV') || text.includes('메가박스');
}

function clarificationQuery(keyword: string, categoryLabel?: string): MoyoPlaceQuery {
  return {
    query: keyword,
    categoryLabel,
    radius: 2000,
    size: 3,
    reason: clarificationQuestion,
    needsClarification: true,
    clarificationQuestion
  };
}

function extractPlaceKeyword(compactText: string): string {
  const categoryRule = detectPlaceCategory(compactText);
  if (categoryRule) {
    return categoryRule.label;
  }
  if (compactText.includes('카페')) {
    return '카페';
  }
  if (compactText.includes('영화') || compactText.includes('극장')) {
    return '영화관';
  }
  if (compactText.includes('건물') || compactText.includes('빌딩')) {
    return '건물';
  }
  return '맛집';
}

function buildPreciseBuildingQuery(text: string): { query: string; location: string } | undefined {
  const cleaned = text
    .replace(/^모요야[,\s]*/u, '')
    .replace(/건물|빌딩|찾아줘|검색해줘|알려줘|추천해줘/g, '')
    .trim();
  const compactCleaned = cleaned.replace(/\s/g, '');
  const area = detectKnownArea(compactCleaned);
  if (!area || cleaned.length <= area.label.length) {
    return undefined;
  }

  return {
    query: cleaned,
    location: area.label
  };
}

function detectKnownArea(compactText: string): KnownArea | undefined {
  return knownAreas.find((area) => area.aliases.some((alias) => compactText.includes(alias)));
}

function detectKnownAreas(compactText: string): KnownArea[] {
  return knownAreas
    .map((area) => ({
      area,
      index: Math.min(...area.aliases
        .map((alias) => compactText.indexOf(alias))
        .filter((index) => index >= 0))
    }))
    .filter((item) => Number.isFinite(item.index))
    .sort((left, right) => left.index - right.index)
    .map((item) => item.area);
}

function detectPlaceCategory(compactText: string): PlaceCategoryRule | undefined {
  if (includesText(compactText, ['맛집', '식당', '밥집', '음식점', '밥동선'])) {
    return placeCategoryRules.find((rule) => rule.label === '맛집');
  }

  return placeCategoryRules
    .map((rule, ruleIndex) => {
      const keywordIndex = firstKeywordIndex(compactText, rule.keywords);
      return { rule, ruleIndex, keywordIndex };
    })
    .filter((candidate) => candidate.keywordIndex >= 0)
    .sort((left, right) => {
      if (left.keywordIndex !== right.keywordIndex) {
        return left.keywordIndex - right.keywordIndex;
      }
      return left.ruleIndex - right.ruleIndex;
    })[0]?.rule;
}

function extractSearchConstraints(compactText: string): string[] {
  const constraints = [
    { keywords: ['조용'], label: '조용한 분위기' },
    { keywords: ['콘센트', '노트북', '작업', '공부'], label: '작업/콘센트' },
    { keywords: ['후기좋', '리뷰'], label: '후기 좋은 곳' },
    { keywords: ['가까운', '가깝', '거리'], label: '가까운 거리' },
    { keywords: ['지금문연', '문연', '영업중', '오픈', '현재영업'], label: '영업 중 가능성' },
    { keywords: ['주차'], label: '주차 편한 곳' },
    { keywords: ['웨이팅', '대기적', '대기짧'], label: '웨이팅 적은 곳' },
    { keywords: ['동선'], label: '이동 동선' },
    { keywords: ['단체', '회식', '모임'], label: '여럿이 가기 좋은 곳' },
    { keywords: ['밤', '야경'], label: '저녁/야경' },
    { keywords: ['비', '실내'], label: '실내 위주' },
    { keywords: ['아이', '부모님'], label: '동행자 배려' },
    { keywords: ['사진', '포토', '인스타'], label: '사진 남기기 좋은 곳' },
    { keywords: ['술안마시', '논알콜'], label: '술 없이 모이기 좋은 곳' },
    { keywords: ['예약'], label: '예약 가능성' },
    { keywords: ['오래앉', '오래있'], label: '오래 머물기 좋은 곳' }
  ]
    .map((constraint) => ({
      ...constraint,
      index: firstKeywordIndex(compactText, constraint.keywords)
    }))
    .filter((constraint) => constraint.index >= 0)
    .sort((left, right) => left.index - right.index)
    .map((constraint) => constraint.label);

  return uniqueStrings(constraints);
}

function firstKeywordIndex(text: string, keywords: string[]): number {
  const indexes = keywords
    .map((keyword) => text.indexOf(keyword))
    .filter((index) => index >= 0);
  return indexes.length > 0 ? Math.min(...indexes) : -1;
}

function detectFreeformNearbyArea(text: string, categoryRule?: PlaceCategoryRule): KnownArea | undefined {
  if (!categoryRule) {
    return undefined;
  }

  const cleaned = text
    .replace(/^모요야[,\s]*/u, '')
    .replace(/[?!.,]/g, ' ')
    .trim();
  const boundaryMatch = cleaned.match(/^(.+?)(?:\s*)(근처|주변|부근|인근|앞|뒤|옆)(?:\s*)/u);
  if (!boundaryMatch) {
    return undefined;
  }

  const label = boundaryMatch[1]
    .replace(/에서$/u, '')
    .replace(/으로$/u, '')
    .replace(/로$/u, '')
    .trim();
  if (!label || detectPlaceCategory(label.replace(/\s/g, ''))) {
    return undefined;
  }

  return {
    label,
    aliases: [label]
  };
}

function buildCategoryQuery(areaLabel: string, categoryLabel: string, compactText: string): string {
  if (categoryLabel === '벚꽃 명소') {
    return `${areaLabel} 벚꽃 명소`;
  }
  if (categoryLabel === '핫플') {
    return `${areaLabel} 가볼만한 곳`;
  }
  if (categoryLabel === '관광 명소') {
    return `${areaLabel} 가볼만한 곳`;
  }
  if (hasSearchModifier(compactText) && ['카페', '맛집', '빵집', '술집'].includes(categoryLabel)) {
    return `${areaLabel} ${buildSearchModifierLabel(compactText, categoryLabel)} ${categoryLabel}`;
  }
  if (categoryLabel === '선물샵') {
    return `${areaLabel} 선물샵`;
  }
  if (categoryLabel === '안경점') {
    return `${areaLabel} 안경점`;
  }
  return `${areaLabel} ${categoryLabel}`;
}

function buildSearchModifierLabel(compactText: string, categoryLabel: string): string {
  const constraints: string[] = [];
  if (categoryLabel === '카페' && compactText.includes('조용')) {
    constraints.push('조용한');
  }
  if (categoryLabel === '카페' && compactText.includes('콘센트')) {
    constraints.push('콘센트');
  }
  if (categoryLabel === '카페' && compactText.includes('노트북')) {
    constraints.push('노트북');
  }
  if (categoryLabel === '카페' && compactText.includes('공부')) {
    constraints.push('공부');
  }
  if (categoryLabel === '카페' && compactText.includes('작업')) {
    constraints.push('작업');
  }
  if (categoryLabel === '카페' && includesText(compactText, ['오래앉', '오래있', '오래머물'])) {
    constraints.push('오래 머물기 좋은');
  }
  if (categoryLabel === '카페' && (compactText.includes('대화') || compactText.includes('수다'))) {
    constraints.push('대화하기 좋은');
  }
  if (compactText.includes('예약')) {
    constraints.push('예약');
  }
  if (includesText(compactText, ['후기좋', '리뷰'])) {
    constraints.push('후기 좋은');
  }
  if (includesText(compactText, ['웨이팅', '대기적', '대기짧'])) {
    constraints.push('웨이팅 적은');
  }
  if (includesText(compactText, ['지금문연', '문연', '영업중', '현재영업', '오픈'])) {
    constraints.push('영업중');
  }
  if (includesText(compactText, ['단체석', '단체', '모임', '회식'])) {
    constraints.push('단체석');
  }
  if (includesText(compactText, ['사진', '포토', '인스타'])) {
    constraints.push('사진 좋은');
  }
  if (compactText.includes('주차')) {
    constraints.push('주차 가능');
  }

  return uniqueStrings(constraints).join(' ') || categoryLabel;
}

function shouldUseKeywordSearch(query: MoyoPlaceQuery): boolean {
  return isConstrainedCafeQuery(query) || hasSearchAffectingConstraints(query);
}

function isConstrainedCafeQuery(query: MoyoPlaceQuery): boolean {
  const text = `${query.query} ${(query.constraints ?? []).join(' ')}`;
  return query.categoryLabel === '카페'
    && includesText(text, ['조용', '콘센트', '노트북', '공부', '작업', '대화', '수다', '오래앉', '오래있', '오래 머물기']);
}

function isConstrainedRestaurantQuery(query: MoyoPlaceQuery): boolean {
  return query.categoryLabel === '맛집'
    && hasSearchAffectingConstraints(query);
}

function hasSearchAffectingConstraints(query: MoyoPlaceQuery): boolean {
  if (!['맛집', '카페', '빵집', '술집', '회식 장소'].includes(query.categoryLabel ?? '')) {
    return false;
  }

  return includesText(`${query.query} ${(query.constraints ?? []).join(' ')}`, [
    '예약',
    '후기좋',
    '리뷰',
    '웨이팅',
    '대기',
    '영업중',
    '문연',
    '단체석',
    '사진',
    '포토',
    '오래앉',
    '오래있',
    '오래 머물기',
    '주차 가능',
    '후기 좋은 곳',
    '웨이팅 적은 곳',
    '여럿이 가기 좋은 곳',
    '영업 중 가능성',
    '사진 남기기 좋은 곳'
  ]);
}

function hasSearchModifier(compactText: string): boolean {
  return includesText(compactText, [
    '조용',
    '콘센트',
    '노트북',
    '공부',
    '작업',
    '대화',
    '수다',
    '예약',
    '후기좋',
    '리뷰',
    '웨이팅',
    '대기적',
    '대기짧',
    '지금문연',
    '문연',
    '영업중',
    '현재영업',
    '오픈',
    '오래앉',
    '오래있',
    '오래머물',
    '단체석',
    '단체',
    '모임',
    '회식',
    '사진',
    '포토',
    '인스타',
    '주차'
  ]);
}

function isTourismQuery(query: MoyoPlaceQuery): boolean {
  return query.categoryLabel === '벚꽃 명소' || query.categoryLabel === '핫플' || query.categoryLabel === '관광 명소';
}

function isCategorizedExplorationQuery(query: MoyoPlaceQuery): boolean {
  return query.categoryLabel === '핫플' || query.categoryLabel === '관광 명소';
}

function isTourismCard(card: MoyoPlaceCard): boolean {
  return card.meta.includes('여행 > 관광,명소');
}

function isUsefulTourismCard(card: MoyoPlaceCard): boolean {
  return isTourismCard(card) && isUsefulBroadPlace(card);
}

function isFoodCard(card: MoyoPlaceCard): boolean {
  return card.meta.includes('음식점') && !isCafeCard(card);
}

function isCafeCard(card: MoyoPlaceCard): boolean {
  return isActualDrinkCafeCard(card);
}

function isActivityCard(card: MoyoPlaceCard): boolean {
  if (!isUsefulBroadPlace(card)) {
    return false;
  }

  return isTourismCard(card)
    || card.meta.includes('문화,예술')
    || includesText(card.title, ['아쿠아리움', '테마파크', '놀이공원', '동물원', '블루라인파크', '케이블카']);
}

function isUsefulBroadPlace(card: MoyoPlaceCard): boolean {
  return !includesText(card.title, ['PC방', '피시방', '핫플레이스PC'])
    && !includesText(card.meta, ['게임방', 'PC방', '피시방', '노래방', '유흥']);
}

function buildActivityQuery(region: string): string {
  if (region.includes('부산')) {
    return '부산 아쿠아리움 테마파크';
  }
  if (region.includes('대구')) {
    return '대구 이월드 놀이공원';
  }
  if (region.includes('서울')) {
    return '서울 전시 테마파크';
  }
  return `${region} 테마파크`;
}

function buildFallbackQueries(area: KnownArea, categoryRule: PlaceCategoryRule): Array<{ query: string; radius?: number }> | undefined {
  if (categoryRule.label !== '영화관') {
    return undefined;
  }

  return [
    { query: area.movieFallbackQuery ?? `${area.label} 영화관`, radius: area.movieFallbackQuery ? 10000 : 5000 }
  ];
}

function buildMidpointFallbackQueries(midpoint: { x: number; y: number }, categoryRule: PlaceCategoryRule): Array<{ query: string; radius?: number }> | undefined {
  if (categoryRule.label !== '영화관') {
    return undefined;
  }

  return [...movieFallbackHubs]
    .sort((left, right) => coordinateDistance(midpoint, left) - coordinateDistance(midpoint, right))
    .slice(0, 4)
    .map((hub) => ({
      query: `${hub.label} 영화관`,
      radius: 12000
    }));
}

function coordinateDistance(point: { x: number; y: number }, area: KnownArea): number {
  return Math.hypot(point.x - (area.x ?? point.x), point.y - (area.y ?? point.y));
}

function fallbackCard(title: string, subtitle: string, meta: string, groupLabel?: string): MoyoPlaceCard {
  return {
    title,
    subtitle,
    meta: publicFallbackMeta(meta),
    url: '',
    x: 0,
    y: 0,
    groupLabel
  };
}

function publicFallbackMeta(meta: string): string {
  const cleaned = meta
    .replace(/^Kakao Local fallback\s*·\s*/u, '')
    .replace(/^Kakao Local fallback$/u, '추천 후보')
    .trim();

  return cleaned || '추천 후보';
}
