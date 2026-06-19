import { categoryEmoji } from '../domain/categoryEmoji.js';

export interface MemoryMapStop {
  name: string;
  date?: string;
  category?: string;
}

export interface MemoryMapImageInput {
  stops: MemoryMapStop[];
  total?: number;
}

const markerColors = ['#3fba63', '#f5a623', '#5aa9e6', '#e06c9f', '#9b7ede'];

const WIDTH = 720;
const PER_ROW = 4;
const MARGIN_X = 96;
const HEADER_H = 116;
const ROW_H = 132;
const MAX_STOPS = 12;
const dx = (WIDTH - 2 * MARGIN_X) / (PER_ROW - 1);

/**
 * 단톡방이 함께 다녀온 장소들을 "지렁이"처럼 굽이굽이(왼→오, 한 줄 끝나면 아래로, 다시 오→왼)
 * 이어지는 길 위의 정류장으로 그린 추억 지도 SVG. 장소가 늘면 줄이 아래로 늘어난다.
 */
export function createMemoryMapSvg(input: MemoryMapImageInput): string {
  const stops = input.stops.slice(0, MAX_STOPS);
  const total = input.total ?? stops.length;
  const subtitle = total > 0
    ? `함께 다녀온 ${total}곳${total > stops.length ? ` (최근 ${stops.length}곳)` : ''}`
    : '아직 추억을 모으는 중';

  const points = stops.map((_, index) => positionFor(index));
  const rows = points.length > 0 ? Math.max(...points.map((p) => p.row)) + 1 : 1;
  const height = HEADER_H + rows * ROW_H + 8;

  // 지렁이 길: 정류장 중심을 차례로 잇는다(줄 끝에서 아래로 꺾임).
  const path = points.length > 1
    ? `<path d="M ${points.map((p) => `${p.cx} ${p.cy}`).join(' L ')}" fill="none" stroke="#b5d8cd" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 16"/>`
    : '';

  const nodes = stops.map((stop, index) => {
    const { cx, cy } = points[index];
    const color = markerColors[index % markerColors.length];
    const name = escapeXml(trimToLength(stop.name, 9));
    const meta = escapeXml(trimToLength(metaLine(stop), 14));
    const order = index + 1;
    return `<g>
    <circle cx="${cx}" cy="${cy}" r="16" fill="${color}"/>
    <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="800" fill="#ffffff">${order}</text>
    <text x="${cx}" y="${cy + 40}" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" font-weight="700" fill="#23423f">${name}</text>
    <text x="${cx}" y="${cy + 60}" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#6b817d">${meta}</text>
  </g>`;
  }).join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="단톡방 추억 지도">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6ffe7"/>
      <stop offset="1" stop-color="#e8f4ff"/>
    </linearGradient>
  </defs>
  <rect width="${WIDTH}" height="${height}" rx="28" fill="url(#bg)"/>
  <text x="40" y="58" font-family="Arial, sans-serif" font-size="26" font-weight="800" fill="#23423f">🌱 우리 단톡방 추억 지도</text>
  <text x="42" y="88" font-family="Arial, sans-serif" font-size="17" fill="#49625f">${escapeXml(subtitle)}</text>
  ${path}
  ${nodes}
</svg>`;
}

/** 지렁이(부스트로페돈) 배치: 짝수 줄은 왼→오, 홀수 줄은 오→왼으로 이어 붙인다. */
function positionFor(index: number): { cx: number; cy: number; row: number } {
  const row = Math.floor(index / PER_ROW);
  const posInRow = index % PER_ROW;
  const col = row % 2 === 0 ? posInRow : PER_ROW - 1 - posInRow;
  return {
    cx: MARGIN_X + col * dx,
    cy: HEADER_H + row * ROW_H,
    row
  };
}

function metaLine(stop: MemoryMapStop): string {
  const date = shortDate(stop.date);
  const emoji = categoryEmoji(stop.category);
  const category = stop.category ? `${emoji}${category2(emoji, stop.category)}` : '';
  return [date, category].filter(Boolean).join(' · ');
}

/** 이모지가 붙으면 라벨 사이에 살짝 공백을 준다(없으면 라벨만). */
function category2(emoji: string, category: string): string {
  return emoji ? ` ${category}` : category;
}

/** YYYY-MM-DD → MM.DD (없으면 빈 문자열). */
function shortDate(date?: string): string {
  if (!date) {
    return '';
  }
  const match = date.match(/^\d{4}-(\d{2})-(\d{2})$/u);
  return match ? `${match[1]}.${match[2]}` : date;
}

function trimToLength(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
