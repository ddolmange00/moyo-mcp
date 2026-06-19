export interface MoyoCardInput {
  level: number;
  stage: string;
  experience: number;
  hunger: number;
  thirst: number;
  happiness: number;
  cleanliness: number;
  energy: number;
  decoration?: string | null;
  xpDelta?: number;
}

const STAT_ROWS: Array<{ key: keyof Pick<MoyoCardInput, 'hunger' | 'thirst' | 'happiness' | 'cleanliness' | 'energy'>; label: string; color: string }> = [
  { key: 'hunger', label: '배고픔', color: '#f0a04b' },
  { key: 'thirst', label: '목마름', color: '#4bb4f0' },
  { key: 'happiness', label: '행복도', color: '#f7c948' },
  { key: 'cleanliness', label: '청결도', color: '#6ad1c0' },
  { key: 'energy', label: '에너지', color: '#8bcf69' }
];

/** 모요의 성장·스탯을 한눈에 보여주는 다마고치형 상태 카드 SVG. 응답마다 동적으로 갱신된다. */
export function createMoyoCardSvg(input: MoyoCardInput): string {
  const clamp = (n: number): number => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)));
  const stats = {
    hunger: clamp(input.hunger),
    thirst: clamp(input.thirst),
    happiness: clamp(input.happiness),
    cleanliness: clamp(input.cleanliness),
    energy: clamp(input.energy)
  };
  const level = Math.max(1, Math.floor(input.level) || 1);
  const stage = input.stage || '새싹 모요';
  const xpInto = ((input.experience % 100) + 100) % 100; // 현재 레벨 구간 진행도(0~99)
  const toNext = 100 - xpInto;
  const avg = (stats.hunger + stats.thirst + stats.happiness + stats.cleanliness + stats.energy) / 5;
  const mood = avg >= 70 ? 'happy' : avg >= 40 ? 'ok' : 'low';
  const tier = stage.includes('꽃송') ? 'flower' : stage.includes('뽀송') ? 'fluffy' : 'sprout';

  const xpBarW = 600;
  const xpFillW = Math.round((xpInto / 100) * xpBarW);

  const gaugeX = 330;
  const gaugeTrackW = 300;
  const rowGap = 52;
  const rowTop = 196;
  const gaugeRows = STAT_ROWS.map((row, i) => {
    const y = rowTop + i * rowGap;
    const value = stats[row.key];
    const fillW = Math.round((value / 100) * gaugeTrackW);
    return `
    <text x="${gaugeX}" y="${y - 8}" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#41513f">${row.label}</text>
    <text x="${gaugeX + gaugeTrackW}" y="${y - 8}" text-anchor="end" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="#6b7a66">${value}</text>
    <rect x="${gaugeX}" y="${y}" width="${gaugeTrackW}" height="16" rx="8" fill="#e7e2cb"/>
    <rect x="${gaugeX}" y="${y}" width="${fillW}" height="16" rx="8" fill="${row.color}"/>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480" role="img" aria-label="${escapeSvg(stage)} 레벨 ${level} 상태 카드">
  <rect width="720" height="480" rx="40" fill="#f7f3e2"/>
  <rect x="16" y="16" width="688" height="448" rx="32" fill="#fffdf3" stroke="#e7e0c4" stroke-width="2"/>

  <!-- 레벨 배지 + 단계 -->
  <circle cx="74" cy="74" r="40" fill="#8bcf69"/>
  <text x="74" y="68" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#2c3a26">Lv</text>
  <text x="74" y="92" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="#ffffff">${level}</text>
  <text x="132" y="66" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#3c4a36">${escapeSvg(stage)}</text>
  <text x="132" y="98" font-family="Arial, sans-serif" font-size="19" fill="#8a9683">단톡방이 함께 키우는 펫</text>

  <!-- XP 진행바 -->
  <text x="60" y="142" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#6b7a66">다음 레벨까지 ${toNext}</text>
  <text x="${60 + xpBarW}" y="142" text-anchor="end" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#8a9683">${xpInto} / 100 XP</text>
  <rect x="60" y="152" width="${xpBarW}" height="20" rx="10" fill="#e7e2cb"/>
  <rect x="60" y="152" width="${xpFillW}" height="20" rx="10" fill="#7bc24a"/>

  <!-- 캐릭터 -->
  ${characterGroup(mood, tier)}

  <!-- 스탯 게이지 -->
  ${gaugeRows}

  ${input.xpDelta && input.xpDelta > 0 ? `<g transform="translate(636,86)"><rect x="-58" y="-26" width="116" height="44" rx="22" fill="#fff0c4" stroke="#f0c14b" stroke-width="2"/><text x="0" y="6" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#b07d13">+${Math.round(input.xpDelta)} XP</text></g>` : ''}
</svg>`;
}

/** 기분(표정)과 성장단계(새싹/뽀송/꽃송 장식)를 반영한 모요 캐릭터. */
function characterGroup(mood: 'happy' | 'ok' | 'low', tier: 'sprout' | 'fluffy' | 'flower'): string {
  const cx = 168;
  const cy = 360;
  const bodyRy = 98;
  const headTop = cy + 6 - bodyRy; // 몸통 상단(여기서 새싹이 돋는다)
  const eyeY = cy - 6;
  const mouth = mood === 'happy'
    ? `<path d="M${cx - 30} ${cy + 30} C${cx - 12} ${cy + 56} ${cx + 12} ${cy + 56} ${cx + 30} ${cy + 30}" fill="none" stroke="#e8848f" stroke-width="9" stroke-linecap="round"/>`
    : mood === 'ok'
      ? `<path d="M${cx - 22} ${cy + 36} C${cx - 8} ${cy + 48} ${cx + 8} ${cy + 48} ${cx + 22} ${cy + 36}" fill="none" stroke="#e8848f" stroke-width="9" stroke-linecap="round"/>`
      : `<path d="M${cx - 22} ${cy + 46} C${cx - 8} ${cy + 36} ${cx + 8} ${cy + 36} ${cx + 22} ${cy + 46}" fill="none" stroke="#d98a92" stroke-width="9" stroke-linecap="round"/>`;
  const eyes = mood === 'happy'
    ? `<path d="M${cx - 56} ${eyeY} q12 -16 24 0" fill="none" stroke="#314538" stroke-width="11" stroke-linecap="round"/><path d="M${cx + 32} ${eyeY} q12 -16 24 0" fill="none" stroke="#314538" stroke-width="11" stroke-linecap="round"/>`
    : `<ellipse cx="${cx - 44}" cy="${eyeY}" rx="12" ry="16" fill="#314538"/><ellipse cx="${cx + 44}" cy="${eyeY}" rx="12" ry="16" fill="#314538"/>`;

  // 단계별 머리 장식(몸통 상단에서 위로 ~52px). 새싹=새싹2, 뽀송=새싹+반짝, 꽃송=꽃
  const bY = headTop + 10;
  const leaf = (dir: number): string =>
    `<path d="M${cx + dir * 26} ${bY} C${cx + dir * 44} ${bY - 24} ${cx + dir * 44} ${bY - 44} ${cx + dir * 24} ${bY - 54} C${cx + dir * 12} ${bY - 34} ${cx + dir * 12} ${bY - 14} ${cx + dir * 26} ${bY}Z" fill="#8bcf69"/>`;
  const sprouts = `${leaf(-1)}${leaf(1)}`;
  const flowers = `<g transform="translate(${cx - 26},${bY - 40})">${flower()}</g><g transform="translate(${cx + 26},${bY - 40})">${flower()}</g>`;
  const sparkles = tier === 'fluffy'
    ? `<g fill="#ffd34d"><path d="M${cx + 96} ${cy - 86} l6 14 14 6 -14 6 -6 14 -6 -14 -14 -6 14 -6Z"/><path d="M${cx - 108} ${cy - 40} l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4Z"/></g>`
    : '';
  const headDecor = tier === 'flower' ? flowers : sprouts;

  return `<g>
  ${headDecor}
  ${sparkles}
  <ellipse cx="${cx}" cy="${cy + 6}" rx="116" ry="${bodyRy}" fill="#dff3b8"/>
  <ellipse cx="${cx}" cy="${cy + 22}" rx="96" ry="78" fill="#fff7e2" opacity="0.95"/>
  ${eyes}
  <ellipse cx="${cx - 70}" cy="${cy + 26}" rx="13" ry="9" fill="#f6b8ba" opacity="0.7"/>
  <ellipse cx="${cx + 70}" cy="${cy + 26}" rx="13" ry="9" fill="#f6b8ba" opacity="0.7"/>
  ${mouth}
  </g>`;
}

function flower(): string {
  return `<circle cx="0" cy="-13" r="10" fill="#ff9bb6"/><circle cx="12" cy="-4" r="10" fill="#ff9bb6"/><circle cx="8" cy="11" r="10" fill="#ff9bb6"/><circle cx="-8" cy="11" r="10" fill="#ff9bb6"/><circle cx="-12" cy="-4" r="10" fill="#ff9bb6"/><circle r="8" fill="#ffd34d"/>`;
}

function escapeSvg(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
