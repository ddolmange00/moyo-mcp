import { describe, expect, it } from 'vitest';
import { categoryEmoji, withCategoryEmoji } from './categoryEmoji';

describe('categoryEmoji', () => {
  it('maps common food/place categories to one emoji each', () => {
    expect(categoryEmoji('한식')).toBe('🍚');
    expect(categoryEmoji('카페')).toBe('☕');
    expect(categoryEmoji('고기·구이')).toBe('🥩');
    expect(categoryEmoji('회식·모임')).toBe('🍻');
    expect(categoryEmoji('산책')).toBe('🌳');
    expect(categoryEmoji('빵집')).toBe('🥐');
  });

  it('returns empty string for unknown labels', () => {
    expect(categoryEmoji('알수없는카테고리')).toBe('');
    expect(categoryEmoji(undefined)).toBe('');
  });

  it('prefixes a label with exactly one emoji and keeps unknowns clean', () => {
    expect(withCategoryEmoji('카페')).toBe('☕ 카페');
    expect(withCategoryEmoji('알수없음')).toBe('알수없음');
    // 매칭이 없을 때만 fallback을 쓴다.
    expect(withCategoryEmoji('알수없음', '📍')).toBe('📍 알수없음');
  });
});
