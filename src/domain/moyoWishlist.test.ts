import { describe, expect, it } from 'vitest';
import { createMoyo, talkToMoyo } from './moyo';
import {
  addWishlistPlace,
  detectAddWishlistText,
  detectShowWishlistText,
  findWishlistForArea,
  parseWishlistPlace,
  summarizeWishlist
} from './moyoWishlist';

const today = '2026-06-21';

describe('wishlist intent detection', () => {
  it('detects "다음에 ~ 가보고 싶어" as add', () => {
    expect(detectAddWishlistText('다음에성수어니언가보고싶어')).toBe(true);
    expect(detectAddWishlistText('여기위시리스트에담아둬')).toBe(true);
  });

  it('does NOT treat a recommendation request as add', () => {
    expect(detectAddWishlistText('성수가고싶은데추천해줘')).toBe(false);
  });

  it('detects "위시리스트 보여줘" as show (not add)', () => {
    expect(detectShowWishlistText('우리위시리스트보여줘')).toBe(true);
    expect(detectAddWishlistText('우리위시리스트보여줘')).toBe(false);
  });
});

describe('parseWishlistPlace', () => {
  it('extracts place name and area, dropping the wish verb', () => {
    const place = parseWishlistPlace('모요야 다음에 성수 어니언 카페 가보고 싶어', today, '지현');
    expect(place.name).toContain('어니언');
    expect(place.area).toBe('성수');
    expect(place.addedBy).toBe('지현');
    expect(place.name).not.toContain('가보고');
  });
});

describe('wishlist storage + format', () => {
  it('adds, dedupes, and summarizes', () => {
    let moyo = createMoyo('room-1', today);
    moyo = addWishlistPlace(moyo, parseWishlistPlace('성수 어니언 가보고 싶어', today));
    moyo = addWishlistPlace(moyo, parseWishlistPlace('강남 소문난집 가보고 싶어', today));
    expect(moyo.wishlist).toHaveLength(2);
    const text = summarizeWishlist(moyo);
    expect(text).toContain('위시리스트');
    expect(text).toContain('어니언');
    expect(text).toContain('소문난집');
  });

  it('empty wishlist nudges the user to add', () => {
    expect(summarizeWishlist(createMoyo('room-1', today))).toContain('아직 위시리스트가 비어');
  });

  it('finds wishlist items for a given area', () => {
    let moyo = createMoyo('room-1', today);
    moyo = addWishlistPlace(moyo, parseWishlistPlace('성수 어니언 가보고 싶어', today));
    expect(findWishlistForArea(moyo, '성수')).toHaveLength(1);
    expect(findWishlistForArea(moyo, '부산')).toHaveLength(0);
  });
});

describe('wishlist routing through talkToMoyo', () => {
  it('asks for the place instead of storing junk when no place is given', () => {
    const res = talkToMoyo(createMoyo('r', today), { roomId: 'r', userText: '모요야 여기 위시리스트에 담아둬', today });
    expect(res.intent).toBe('add_wishlist');
    expect(res.updatedMoyo.wishlist ?? []).toHaveLength(0); // 쓰레기 저장 안 함
    expect(res.bubbleText).toContain('어디를 담을까요');
  });

  it.each([
    ['모요야 여기 위시리스트에 담아둬', '성수 어니언'],
    ['모요야 방금 거 위시리스트에 담아둬', '성수 어니언'],
    ['모요야 2번 위시리스트에 담아둬', '대림창고']
  ])('resolves the referenced previous card for "%s"', (userText, expected) => {
    const res = talkToMoyo(createMoyo('r', today), {
      roomId: 'r', userText, today,
      previousCards: [
        { title: '성수 어니언', subtitle: '서울 성동구', meta: '음식점 > 카페' },
        { title: '대림창고', subtitle: '서울 성동구', meta: '카페' }
      ],
      previousPlaceQuery: { detectedLocation: '성수' }
    });
    expect(res.intent).toBe('add_wishlist');
    expect(res.updatedMoyo.wishlist?.[0].name).toBe(expected);
  });

  it('routes add then show end-to-end', () => {
    const room = 'room-1';
    const added = talkToMoyo(createMoyo(room, today), { roomId: room, userText: '모요야 다음에 성수 어니언 가보고 싶어', today, sender: '민수' });
    expect(added.intent).toBe('add_wishlist');
    expect(added.updatedMoyo.wishlist?.[0].name).toContain('어니언');
    expect(added.bubbleText).toContain('위시리스트에 담았어요');

    const shown = talkToMoyo(added.updatedMoyo, { roomId: room, userText: '모요야 우리 위시리스트 보여줘', today });
    expect(shown.intent).toBe('show_wishlist');
    expect(shown.bubbleText).toContain('어니언');
  });
});
