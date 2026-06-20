export interface GroupCardInput {
  /** 4축 코드(예: 'RKQF'). 각 자리 = 한 축에서 선택된 극. */
  code: string;
  /** 사람이 읽는 유형명(예: '성수 단골형 카페러버'). */
  typeName: string;
  /** 한 줄 설명. */
  blurb: string;
  topAreas: Array<{ area: string; count: number }>;
  categoryMix: Array<{ label: string; pct: number }>;
  tasteTags: string[];
  /** 우리 방 한 줄 정의(결산 헤드라인 부제). 있으면 blurb 대신 표시. */
  oneLiner?: string;
  /** 결산 통계: 함께 다녀온 곳 수. */
  visitCount?: number;
  /** 결산 통계: 취향/방문에 등장한 멤버 수. */
  memberCount?: number;
  /** 결산 통계: 기록 기간 라벨(예: "6.1 ~ 6.21"). */
  periodLabel?: string;
}

// 4축의 양극(왼쪽/오른쪽 글자 + 한글 라벨). code의 각 자리와 대조해 선택된 쪽을 강조한다.
const AXES: Array<{ left: { k: string; t: string }; right: { k: string; t: string } }> = [
  { left: { k: 'E', t: '탐험' }, right: { k: 'R', t: '단골' } },
  { left: { k: 'G', t: '미식' }, right: { k: 'K', t: '카페' } },
  { left: { k: 'Q', t: '조용' }, right: { k: 'N', t: '왁자' } },
  { left: { k: 'P', t: '계획' }, right: { k: 'F', t: '즉흥' } }
];

const ACCENT = '#7bc24a';
const TRACK = '#e7e2cb';
const INK = '#3c4a36';
const SUB = '#8a9683';

/** 단톡방 결산/ MBTI를 한 장으로 보여주는 Wrapped 스타일 공유 카드 SVG. 이모지 없이 벡터로 그려 호스트 래스터라이저에서도 안전하게 렌더된다. */
export function createGroupCardSvg(input: GroupCardInput): string {
  // code는 4축 글자(+미확정 '-')만 허용(신뢰불가 입력으로 SVG가 깨지지 않게). '-'는 자리 유지.
  const code = (input.code || '').toUpperCase().replace(/[^ERGKQNPF-]/gu, '').slice(0, 4).padEnd(4, '-');
  const typeName = input.typeName || '우리 단톡방';
  // 한 줄 정의가 있으면 헤드라인 부제로(없으면 기존 blurb).
  const subtitleText = input.oneLiner || input.blurb || '';
  const blurbLines = wrapText(subtitleText, 28).slice(0, 2);

  // 결산 통계 strip("함께 N곳 · N명 · 기간").
  const statParts: string[] = [];
  if (input.visitCount && input.visitCount > 0) {
    statParts.push(`함께 ${input.visitCount}곳`);
  }
  if (input.memberCount && input.memberCount > 0) {
    statParts.push(`멤버 ${input.memberCount}명`);
  }
  if (input.periodLabel) {
    statParts.push(input.periodLabel);
  }
  const statLine = statParts.join('  ·  ');

  // ── 4축 슬라이더 ──
  const axisTop = 250;
  const axisGap = 66;
  const trackX = 250;
  const trackW = 300;
  const axisRows = AXES.map((axis, i) => {
    const y = axisTop + i * axisGap;
    const chosen = code[i];
    const leftOn = chosen === axis.left.k;
    const rightOn = chosen === axis.right.k;
    const undetermined = !leftOn && !rightOn; // '-' 또는 매칭 없음 → 미확정(가운데·회색·'?')
    const knobX = undetermined ? trackX + trackW / 2 : (leftOn ? trackX + 24 : trackX + trackW - 24);
    const knobFill = undetermined ? '#c4ccba' : ACCENT;
    const knobLabel = undetermined ? '?' : chosen;
    const leftColor = leftOn ? INK : '#c4ccba';
    const rightColor = rightOn ? INK : '#c4ccba';
    return `
    <text x="${trackX - 22}" y="${y + 7}" text-anchor="end" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${leftColor}">${axis.left.k} ${axis.left.t}</text>
    <rect x="${trackX}" y="${y - 11}" width="${trackW}" height="22" rx="11" fill="${TRACK}"/>
    <circle cx="${knobX}" cy="${y}" r="17" fill="${knobFill}"/>
    <text x="${knobX}" y="${y + 6}" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" font-weight="700" fill="#ffffff">${knobLabel}</text>
    <text x="${trackX + trackW + 22}" y="${y + 7}" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${rightColor}">${axis.right.k} ${axis.right.t}</text>`;
  }).join('');

  // ── 자주 간 동네 막대 ──
  const areaTop = 568;
  const maxAreaCount = Math.max(1, ...input.topAreas.map((a) => a.count));
  const areaBarMaxW = 360;
  const areaRows = input.topAreas.slice(0, 3).map((a, i) => {
    const y = areaTop + i * 44;
    const w = Math.max(24, Math.round((a.count / maxAreaCount) * areaBarMaxW));
    return `
    <text x="60" y="${y + 6}" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${INK}">${escapeSvg(a.area)}</text>
    <rect x="200" y="${y - 14}" width="${areaBarMaxW}" height="22" rx="11" fill="${TRACK}"/>
    <rect x="200" y="${y - 14}" width="${w}" height="22" rx="11" fill="${ACCENT}"/>
    <text x="${200 + w + 14}" y="${y + 5}" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="${SUB}">${a.count}회</text>`;
  }).join('');
  const areaSection = input.topAreas.length > 0
    ? `<text x="60" y="${areaTop - 28}" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${SUB}">자주 간 동네</text>${areaRows}`
    : '';

  // ── 취향 칩 ──
  const chipsTop = areaTop + Math.min(3, input.topAreas.length) * 44 + 36;
  const chips = renderChips(input.tasteTags.slice(0, 4), 60, chipsTop);
  const chipsSection = input.tasteTags.length > 0
    ? `<text x="60" y="${chipsTop - 26}" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${SUB}">우리 취향</text>${chips}`
    : '';

  const blurbSvg = blurbLines
    .map((line, i) => `<text x="60" y="${170 + i * 30}" font-family="Arial, sans-serif" font-size="20" fill="${SUB}">${escapeSvg(line)}</text>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="720" height="860" viewBox="0 0 720 860" role="img" aria-label="단톡방 MBTI ${escapeSvg(code)} ${escapeSvg(typeName)}">
  <rect width="720" height="860" rx="40" fill="#f7f3e2"/>
  <rect x="16" y="16" width="688" height="828" rx="32" fill="#fffdf3" stroke="#e7e0c4" stroke-width="2"/>

  <!-- 헤더 -->
  <text x="60" y="80" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${ACCENT}">우리 단톡방 MBTI 결산</text>
  <text x="60" y="128" font-family="Arial, sans-serif" font-size="38" font-weight="700" fill="${INK}">${escapeSvg(typeName)}</text>
  ${blurbSvg}

  <!-- 코드 배지 -->
  <g transform="translate(640,86)">
    <rect x="-78" y="-30" width="78" height="52" rx="14" fill="#eef6e3" stroke="${ACCENT}" stroke-width="2"/>
    <text x="-39" y="6" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="#4f7a2e" letter-spacing="2">${escapeSvg(code)}</text>
  </g>

  <line x1="60" y1="212" x2="660" y2="212" stroke="#ece6cf" stroke-width="2"/>

  <!-- 4축 슬라이더 -->
  ${axisRows}

  <line x1="60" y1="${areaTop - 56}" x2="660" y2="${areaTop - 56}" stroke="#ece6cf" stroke-width="2"/>

  <!-- 자주 간 동네 -->
  ${areaSection}

  <!-- 취향 -->
  ${chipsSection}

  <!-- 결산 통계 strip -->
  ${statLine ? `<text x="60" y="820" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="${SUB}">${escapeSvg(statLine)}</text>` : ''}

  <text x="660" y="820" text-anchor="end" font-family="Arial, sans-serif" font-size="16" fill="#b9c0ad">MOYO · 단톡방 결산</text>
</svg>`;
}

/** 칩(둥근 태그)들을 가로로 배치. 폭이 넘치면 다음 줄로. */
function renderChips(tags: string[], startX: number, y: number): string {
  let x = startX;
  let row = 0;
  const parts: string[] = [];
  for (const tag of tags) {
    const w = 28 + tag.length * 20;
    if (x + w > 660) {
      x = startX;
      row += 1;
    }
    const cy = y + row * 50;
    parts.push(`
    <rect x="${x}" y="${cy}" width="${w}" height="38" rx="19" fill="#eef6e3" stroke="#cfe3b6" stroke-width="1.5"/>
    <text x="${x + w / 2}" y="${cy + 25}" text-anchor="middle" font-family="Arial, sans-serif" font-size="19" font-weight="700" fill="#4f7a2e">${escapeSvg(tag)}</text>`);
    x += w + 14;
  }
  return parts.join('');
}

function wrapText(text: string, maxChars: number): string[] {
  if (!text) {
    return [];
  }
  const words = text.split(/\s+/u);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (current.length + word.length + 1 > maxChars && current.length > 0) {
      lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function escapeSvg(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
