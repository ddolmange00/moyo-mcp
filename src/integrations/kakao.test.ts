import { describe, expect, it } from 'vitest';
import {
  buildKakaoLocalAddressSearchRequest,
  buildKakaoLocalCategorySearchRequest,
  buildKakaoLocalKeywordSearchRequest,
  normalizeKakaoPlace,
  summarizeKakaoDocsFit
} from './kakao';

describe('Kakao API integration contracts', () => {
  it('builds Local address search requests with KakaoAK REST key authorization', () => {
    const request = buildKakaoLocalAddressSearchRequest({
      restApiKey: 'test-rest-key',
      query: '서울 강남구 테헤란로'
    });

    expect(request.method).toBe('GET');
    expect(request.url).toBe('https://dapi.kakao.com/v2/local/search/address.json?query=%EC%84%9C%EC%9A%B8+%EA%B0%95%EB%82%A8%EA%B5%AC+%ED%85%8C%ED%97%A4%EB%9E%80%EB%A1%9C');
    expect(request.headers.Authorization).toBe('KakaoAK test-rest-key');
  });

  it('builds keyword search requests for MOYO place recommendations', () => {
    const request = buildKakaoLocalKeywordSearchRequest({
      restApiKey: 'test-rest-key',
      query: '합정 맛집',
      x: 126.9135,
      y: 37.5497,
      radius: 1200,
      size: 3
    });

    expect(request.url).toContain('/v2/local/search/keyword.json?');
    expect(request.url).toContain('query=%ED%95%A9%EC%A0%95+%EB%A7%9B%EC%A7%91');
    expect(request.url).toContain('x=126.9135');
    expect(request.url).toContain('y=37.5497');
    expect(request.url).toContain('radius=1200');
    expect(request.url).toContain('size=3');
  });

  it('builds keyword search requests with category filtering and distance sorting when coordinates exist', () => {
    const request = buildKakaoLocalKeywordSearchRequest({
      restApiKey: 'test-rest-key',
      query: '정자역 예약 맛집',
      categoryGroupCode: 'FD6',
      x: 127.1089,
      y: 37.3671,
      radius: 2000,
      size: 3,
      sort: 'distance',
      page: 1
    });

    expect(request.url).toBe('https://dapi.kakao.com/v2/local/search/keyword.json?query=%EC%A0%95%EC%9E%90%EC%97%AD+%EC%98%88%EC%95%BD+%EB%A7%9B%EC%A7%91&category_group_code=FD6&x=127.1089&y=37.3671&radius=2000&page=1&size=3&sort=distance');
  });

  it('builds category search requests with required category and coordinate radius', () => {
    const request = buildKakaoLocalCategorySearchRequest({
      restApiKey: 'test-rest-key',
      categoryGroupCode: 'FD6',
      x: 126.9135,
      y: 37.5497,
      radius: 2000,
      size: 3
    });

    expect(request.url).toBe('https://dapi.kakao.com/v2/local/search/category.json?category_group_code=FD6&x=126.9135&y=37.5497&radius=2000&size=3');
  });

  it('normalizes Kakao Local place documents into MOYO recommendation cards', () => {
    const card = normalizeKakaoPlace({
      place_name: '합정 말랑식당',
      road_address_name: '서울 마포구 양화로 45',
      address_name: '서울 마포구 합정동 1',
      distance: '418',
      place_url: 'https://place.map.kakao.com/1',
      category_name: '음식점 > 한식',
      x: '126.9135',
      y: '37.5497'
    });

    expect(card).toEqual({
      title: '합정 말랑식당',
      subtitle: '서울 마포구 양화로 45',
      meta: '418m · 음식점 > 한식',
      url: 'https://place.map.kakao.com/1',
      x: 126.9135,
      y: 37.5497
    });
  });

  it('documents which Kakao docs apply to the current web MVP', () => {
    expect(summarizeKakaoDocsFit()).toEqual({
      currentMvp: 'Use Kakao REST Local API contracts on the future MCP/server side.',
      notCurrentMvp: 'KakaoMapsSDK v2 for iOS is for a native iOS map screen, not this React web MVP.',
      nextNativeStep: 'If MOYO becomes an iOS app, use KakaoMapsSDK for map rendering, POI labels, routes, camera, and GUI components.'
    });
  });
});
