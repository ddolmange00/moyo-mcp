import { describe, expect, it } from 'vitest';
import { createGroupCardSvg } from './groupCardImage';

describe('createGroupCardSvg', () => {
  const svg = createGroupCardSvg({
    code: 'RKQF',
    typeName: '성수 단골형 카페러버',
    blurb: '조용히 즐기는 즉흥파 — 익숙한 동네에 정착한 단톡방이에요.',
    topAreas: [{ area: '성수', count: 3 }, { area: '강남', count: 1 }],
    categoryMix: [{ label: '카페', pct: 75 }, { label: '미식', pct: 25 }],
    tasteTags: ['조용한 곳', '디저트']
  });

  it('renders a valid standalone SVG with the type name and code', () => {
    expect(svg.startsWith('<?xml')).toBe(true);
    expect(svg).toContain('<svg');
    expect(svg).toContain('성수 단골형 카페러버');
    expect(svg).toContain('RKQF');
  });

  it('highlights the chosen pole letter on each of the 4 axes', () => {
    // 선택된 글자(R/K/Q/F)가 노브 텍스트로 들어간다.
    for (const letter of ['R', 'K', 'Q', 'F']) {
      expect(svg).toContain(`>${letter}</text>`);
    }
  });

  it('draws area bars and taste chips from the evidence', () => {
    expect(svg).toContain('자주 간 동네');
    expect(svg).toContain('성수');
    expect(svg).toContain('3회');
    expect(svg).toContain('우리 취향');
    expect(svg).toContain('조용한 곳');
  });

  it('does not embed raw emoji characters (vectors only, safe to rasterize)', () => {
    expect(/\p{Extended_Pictographic}/u.test(svg)).toBe(false);
  });

  it('sanitizes an untrusted code so malformed input cannot break the SVG', () => {
    const malicious = createGroupCardSvg({ code: '<KQF', typeName: '우리 단톡방', blurb: '', topAreas: [], categoryMix: [], tasteTags: [] });
    // '<'는 코드에서 제거되고 유효 축 글자만 남아 SVG가 깨지지 않는다.
    expect(malicious).not.toContain('><KQF');
    expect(malicious).toContain('<svg');
    expect(malicious).toContain('KQF'); // 유효 글자는 보존
  });

  it('renders an undetermined axis (code "-") neutrally with a "?" knob, not a false selection', () => {
    const card = createGroupCardSvg({ code: '-KQF', typeName: '취향파 카페러버', blurb: '', topAreas: [], categoryMix: [], tasteTags: ['조용한 곳'] });
    expect(card).toContain('-KQF'); // '-'가 자리 유지되어 축이 밀리지 않음
    expect(card).toContain('>?</text>'); // 미확정 축은 '?' 노브
  });

  it('survives empty data without throwing', () => {
    const empty = createGroupCardSvg({ code: '----', typeName: '우리 단톡방', blurb: '', topAreas: [], categoryMix: [], tasteTags: [] });
    expect(empty).toContain('<svg');
  });

  it('renders the oneLiner subtitle and the 결산 stat strip', () => {
    const card = createGroupCardSvg({
      code: 'RKQF', typeName: '성수 단골형 카페러버', blurb: '조용한 즉흥파',
      oneLiner: '성수만 파는 조용한 카페 덕후들', topAreas: [{ area: '성수', count: 3 }],
      categoryMix: [{ label: '카페', pct: 100 }], tasteTags: ['조용한 곳'],
      visitCount: 4, memberCount: 3, periodLabel: '6.1 ~ 6.21'
    });
    expect(card).toContain('성수만 파는 조용한 카페 덕후들');
    expect(card).toContain('함께 4곳');
    expect(card).toContain('멤버 3명');
    expect(card).toContain('6.1 ~ 6.21');
  });
});
