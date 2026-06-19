export interface KakaoRestRequest {
  method: 'GET';
  url: string;
  headers: {
    Authorization: string;
  };
}

export interface KakaoAddressSearchInput {
  restApiKey: string;
  query: string;
}

export interface KakaoKeywordSearchInput {
  restApiKey: string;
  query: string;
  categoryGroupCode?: KakaoCategoryGroupCode;
  x?: number;
  y?: number;
  radius?: number;
  page?: number;
  size?: number;
  sort?: 'accuracy' | 'distance';
}

export type KakaoCategoryGroupCode =
  | 'FD6'
  | 'CE7'
  | 'AT4'
  | 'CT1'
  | 'PK6'
  | 'SW8'
  | 'BK9'
  | 'MT1'
  | 'CS2'
  | 'OL7'
  | 'PM9'
  | 'HP8'
  | 'SC4'
  | 'AC5'
  | 'AD5';

export interface KakaoCategorySearchInput {
  restApiKey: string;
  categoryGroupCode: KakaoCategoryGroupCode;
  x: number;
  y: number;
  radius: number;
  page?: number;
  size?: number;
  sort?: 'accuracy' | 'distance';
}

export interface KakaoLocalPlaceDocument {
  place_name: string;
  road_address_name: string;
  address_name: string;
  distance: string;
  place_url: string;
  category_name: string;
  x: string;
  y: string;
}

export interface MoyoPlaceCard {
  title: string;
  subtitle: string;
  meta: string;
  url: string;
  x: number;
  y: number;
  groupLabel?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
}

const KAKAO_LOCAL_BASE_URL = 'https://dapi.kakao.com';

export function buildKakaoLocalAddressSearchRequest(input: KakaoAddressSearchInput): KakaoRestRequest {
  return buildKakaoLocalRequest('/v2/local/search/address.json', input.restApiKey, {
    query: input.query
  });
}

export function buildKakaoLocalKeywordSearchRequest(input: KakaoKeywordSearchInput): KakaoRestRequest {
  return buildKakaoLocalRequest('/v2/local/search/keyword.json', input.restApiKey, {
    query: input.query,
    category_group_code: input.categoryGroupCode,
    x: input.x,
    y: input.y,
    radius: input.radius,
    page: input.page,
    size: input.size,
    sort: input.sort
  });
}

export function buildKakaoLocalCategorySearchRequest(input: KakaoCategorySearchInput): KakaoRestRequest {
  return buildKakaoLocalRequest('/v2/local/search/category.json', input.restApiKey, {
    category_group_code: input.categoryGroupCode,
    x: input.x,
    y: input.y,
    radius: input.radius,
    page: input.page,
    size: input.size,
    sort: input.sort
  });
}

export function normalizeKakaoPlace(document: KakaoLocalPlaceDocument): MoyoPlaceCard {
  const subtitle = document.road_address_name || document.address_name;
  const distance = document.distance ? `${document.distance}m` : '거리 정보 없음';
  return {
    title: document.place_name,
    subtitle,
    meta: `${distance} · ${document.category_name}`,
    url: document.place_url,
    x: Number(document.x),
    y: Number(document.y)
  };
}

export function summarizeKakaoDocsFit() {
  return {
    currentMvp: 'Use Kakao REST Local API contracts on the future MCP/server side.',
    notCurrentMvp: 'KakaoMapsSDK v2 for iOS is for a native iOS map screen, not this React web MVP.',
    nextNativeStep: 'If MOYO becomes an iOS app, use KakaoMapsSDK for map rendering, POI labels, routes, camera, and GUI components.'
  };
}

function buildKakaoLocalRequest(path: string, restApiKey: string, params: Record<string, string | number | undefined>): KakaoRestRequest {
  const url = new URL(path, KAKAO_LOCAL_BASE_URL);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  return {
    method: 'GET',
    url: url.toString(),
    headers: {
      Authorization: `KakaoAK ${restApiKey}`
    }
  };
}
