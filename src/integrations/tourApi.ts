import type { MoyoPlaceCard } from './kakao.js';

export interface TourApiRequest {
  method: 'GET';
  url: string;
}

export interface TourApiKeywordSearchInput {
  serviceKey: string;
  keyword: string;
  contentTypeId?: string;
  size?: number;
}

export interface TourApiAreaBasedListInput {
  serviceKey: string;
  lDongRegnCd: string;
  contentTypeId?: string;
  size?: number;
}

export interface TourApiPlaceDocument {
  title?: string;
  addr1?: string;
  addr2?: string;
  contentid?: string;
  contenttypeid?: string;
  firstimage?: string;
  firstimage2?: string;
  mapx?: string;
  mapy?: string;
}

export type TourApiFetcher = (url: string, init: { method: 'GET' }) => Promise<{
  ok: boolean;
  status?: number;
  json: () => Promise<unknown>;
}>;

const contentTypeLabels: Record<string, string> = {
  '12': '관광지',
  '14': '문화시설',
  '15': '축제/공연/행사',
  '25': '여행코스',
  '28': '레포츠',
  '32': '숙박',
  '38': '쇼핑',
  '39': '음식점'
};

export function buildTourApiKeywordSearchRequest(input: TourApiKeywordSearchInput): TourApiRequest {
  const url = new URL('/B551011/KorService2/searchKeyword2', 'https://apis.data.go.kr');
  url.searchParams.set('serviceKey', input.serviceKey);
  url.searchParams.set('MobileOS', 'WEB');
  url.searchParams.set('MobileApp', 'MOYO');
  url.searchParams.set('_type', 'json');
  url.searchParams.set('numOfRows', String(input.size ?? 6));
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('arrange', 'O');
  if (input.contentTypeId) {
    url.searchParams.set('contentTypeId', input.contentTypeId);
  }
  url.searchParams.set('keyword', input.keyword);

  return {
    method: 'GET',
    url: url.toString()
  };
}

export function buildTourApiAreaBasedListRequest(input: TourApiAreaBasedListInput): TourApiRequest {
  const url = new URL('/B551011/KorService2/areaBasedList2', 'https://apis.data.go.kr');
  url.searchParams.set('serviceKey', input.serviceKey);
  url.searchParams.set('MobileOS', 'WEB');
  url.searchParams.set('MobileApp', 'MOYO');
  url.searchParams.set('_type', 'json');
  url.searchParams.set('numOfRows', String(input.size ?? 6));
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('arrange', 'O');
  if (input.contentTypeId) {
    url.searchParams.set('contentTypeId', input.contentTypeId);
  }
  url.searchParams.set('lDongRegnCd', input.lDongRegnCd);

  return {
    method: 'GET',
    url: url.toString()
  };
}

export function createTourApiClient(options: { serviceKey: string; fetcher?: TourApiFetcher }) {
  const fetcher = options.fetcher ?? globalThis.fetch;

  return {
    async searchKeyword(input: Omit<TourApiKeywordSearchInput, 'serviceKey'>): Promise<MoyoPlaceCard[]> {
      const request = buildTourApiKeywordSearchRequest({
        serviceKey: options.serviceKey,
        ...input
      });
      const response = await fetcher(request.url, { method: request.method });

      if (!response.ok) {
        throw new Error(`TourAPI request failed: ${response.status ?? 'unknown'}`);
      }

      const payload = await response.json();
      return extractTourApiItems(payload).map(normalizeTourApiPlace).filter(isUsableTourCard);
    },

    async searchAreaBased(input: Omit<TourApiAreaBasedListInput, 'serviceKey'>): Promise<MoyoPlaceCard[]> {
      const request = buildTourApiAreaBasedListRequest({
        serviceKey: options.serviceKey,
        ...input
      });
      const response = await fetcher(request.url, { method: request.method });

      if (!response.ok) {
        throw new Error(`TourAPI request failed: ${response.status ?? 'unknown'}`);
      }

      const payload = await response.json();
      return extractTourApiItems(payload).map(normalizeTourApiPlace).filter(isUsableTourCard);
    }
  };
}

export function normalizeTourApiPlace(document: TourApiPlaceDocument): MoyoPlaceCard {
  const title = document.title?.trim() || '이름 없는 관광지';
  const address = [document.addr1, document.addr2].filter(Boolean).join(' ').trim() || '주소 정보 없음';
  const x = Number(document.mapx);
  const y = Number(document.mapy);
  const typeLabel = contentTypeLabels[document.contenttypeid ?? ''] ?? '관광정보';

  return {
    title,
    subtitle: address,
    meta: `한국관광공사 TourAPI · ${typeLabel}`,
    url: buildVisitKoreaSearchUrl(title),
    x,
    y,
    imageUrl: document.firstimage || undefined,
    thumbnailUrl: document.firstimage2 || undefined
  };
}

function extractTourApiItems(payload: unknown): TourApiPlaceDocument[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const response = 'response' in payload ? payload.response : undefined;
  const body = response && typeof response === 'object' && 'body' in response ? response.body : undefined;
  const items = body && typeof body === 'object' && 'items' in body ? body.items : undefined;
  const item = items && typeof items === 'object' && 'item' in items ? items.item : undefined;

  if (Array.isArray(item)) {
    return item as TourApiPlaceDocument[];
  }
  if (item && typeof item === 'object') {
    return [item as TourApiPlaceDocument];
  }
  return [];
}

function isUsableTourCard(card: MoyoPlaceCard): boolean {
  return Number.isFinite(card.x) && Number.isFinite(card.y) && card.title !== '이름 없는 관광지';
}

function buildVisitKoreaSearchUrl(title: string): string {
  const url = new URL('/search/search_list.do', 'https://korean.visitkorea.or.kr');
  url.searchParams.set('keyword', title);
  return url.toString();
}
