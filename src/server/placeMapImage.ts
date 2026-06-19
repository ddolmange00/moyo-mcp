export interface PlaceMapImageInput {
  title?: string;
  address?: string;
  lat?: string | number;
  lng?: string | number;
}

export function createPlaceMapSvg(input: PlaceMapImageInput): string {
  const title = escapeXml(trimToLength(input.title || 'MOYO 추천 장소', 36));
  const address = escapeXml(trimToLength(input.address || '주소 정보 없음', 44));
  const lat = formatCoordinate(input.lat);
  const lng = formatCoordinate(input.lng);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="360" viewBox="0 0 720 360" role="img" aria-label="${title} 지도 이미지">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6ffe7"/>
      <stop offset="1" stop-color="#e8f4ff"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="12" stdDeviation="12" flood-color="#25504d" flood-opacity="0.18"/>
    </filter>
  </defs>
  <rect width="720" height="360" rx="28" fill="url(#bg)"/>
  <path d="M46 250 C130 200, 176 296, 250 236 S410 166, 500 218 S612 252, 674 184" fill="none" stroke="#b5d8cd" stroke-width="18" stroke-linecap="round"/>
  <path d="M42 130 H676 M110 52 V306 M264 42 V318 M438 44 V318 M606 56 V308" stroke="#d5e7dd" stroke-width="8" stroke-linecap="round" opacity="0.8"/>
  <circle cx="360" cy="168" r="58" fill="#7fd77e" filter="url(#shadow)"/>
  <path d="M360 92 C392 128 414 156 414 184 C414 222 390 250 360 250 C330 250 306 222 306 184 C306 156 328 128 360 92Z" fill="#3fba63"/>
  <circle cx="360" cy="166" r="22" fill="#fff9d7"/>
  <rect x="68" y="248" width="584" height="72" rx="20" fill="#ffffff" opacity="0.92"/>
  <text x="96" y="280" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#23423f">${title}</text>
  <text x="96" y="308" font-family="Arial, sans-serif" font-size="17" fill="#49625f">${address}</text>
  <text x="484" y="308" font-family="Arial, sans-serif" font-size="15" fill="#6b817d">lat ${lat} · lng ${lng}</text>
</svg>`;
}

function trimToLength(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

function formatCoordinate(value: string | number | undefined): string {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue.toFixed(4) : '-';
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
