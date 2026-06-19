import { describe, expect, it } from 'vitest';
import { createMoyoCardSvg } from './moyoCardImage';

describe('createMoyoCardSvg', () => {
  it('renders a valid svg reflecting level, stage and stats', () => {
    const svg = createMoyoCardSvg({
      level: 3,
      stage: '새싹 모요',
      experience: 250,
      hunger: 20,
      thirst: 30,
      happiness: 45,
      cleanliness: 35,
      energy: 25
    });
    expect(svg.startsWith('<?xml')).toBe(true);
    expect(svg).toContain('<svg');
    expect(svg).toContain('새싹 모요');
    expect(svg).toContain('>3<'); // 레벨 배지
    expect(svg).toContain('다음 레벨까지 50'); // 250 % 100 = 50 진행 → 50 남음
    expect(svg).toContain('배고픔');
    expect(svg).toContain('에너지');
  });

  it('clamps out-of-range stats and tolerates missing/NaN values', () => {
    const svg = createMoyoCardSvg({
      level: 1,
      stage: '새싹 모요',
      experience: 0,
      hunger: 150,
      thirst: -20,
      happiness: Number.NaN,
      cleanliness: 100,
      energy: 100
    });
    expect(svg).toContain('<svg');
    // 음수/NaN/초과가 들어와도 SVG가 깨지지 않아야 한다(rect width 음수 금지).
    expect(svg).not.toContain('width="-');
    expect(svg).not.toContain('NaN');
  });

  it('shows flowers for the top stage label', () => {
    const sprout = createMoyoCardSvg({ level: 1, stage: '새싹 모요', experience: 0, hunger: 100, thirst: 100, happiness: 100, cleanliness: 100, energy: 100 });
    const flower = createMoyoCardSvg({ level: 31, stage: '꽃송 모요', experience: 3000, hunger: 100, thirst: 100, happiness: 100, cleanliness: 100, energy: 100 });
    expect(flower).toContain('꽃송 모요');
    // 꽃송 단계는 꽃 장식(분홍)이 들어가고 새싹 단계는 안 들어간다.
    expect(flower).toContain('#ff9bb6');
    expect(sprout).not.toContain('#ff9bb6');
  });
});
