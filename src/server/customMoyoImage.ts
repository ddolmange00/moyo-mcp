export function createCustomMoyoSvg(items: string[]): string {
  const hasGlasses = items.some((item) => item.includes('안경') || item.includes('선글라스'));
  const hasHoodie = items.some((item) => item.includes('후드') || item.includes('옷'));
  const hasScarf = items.some((item) => item.includes('목도리'));
  const hasCape = items.some((item) => item.includes('망토'));
  const hasHat = items.some((item) => item.includes('모자'));
  const hasRibbon = items.some((item) => item.includes('리본'));
  const hasFlower = items.some((item) => item.includes('꽃'));
  const label = items.length > 0 ? items.join(', ') : 'custom MOYO';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720" role="img" aria-label="${escapeSvg(label)} MOYO">
  <rect width="720" height="720" rx="80" fill="#f6f2df"/>
  <ellipse cx="360" cy="438" rx="210" ry="190" fill="#dff3b8"/>
  <ellipse cx="360" cy="474" rx="176" ry="146" fill="#fff3d7" opacity="0.95"/>
  <path d="M322 238 C286 198 286 158 324 132 C350 168 350 204 322 238Z" fill="#8bcf69"/>
  <path d="M398 238 C434 198 434 158 396 132 C370 168 370 204 398 238Z" fill="#8bcf69"/>
  ${hasHoodie ? '<path d="M186 472 C218 358 286 302 360 302 C434 302 502 358 534 472 C494 420 438 392 360 392 C282 392 226 420 186 472Z" fill="#8aa3d7" opacity="0.9"/><path d="M244 388 C284 334 436 334 476 388" fill="none" stroke="#5c76b2" stroke-width="18" stroke-linecap="round"/>' : ''}
  ${hasCape ? '<path d="M190 430 C120 486 116 596 238 628 C236 544 268 480 342 434Z" fill="#f29a8c" opacity="0.86"/>' : ''}
  <ellipse cx="292" cy="420" rx="24" ry="32" fill="#314538"/>
  <ellipse cx="428" cy="420" rx="24" ry="32" fill="#314538"/>
  ${hasGlasses ? '<circle cx="292" cy="420" r="46" fill="none" stroke="#25384f" stroke-width="14"/><circle cx="428" cy="420" r="46" fill="none" stroke="#25384f" stroke-width="14"/><path d="M338 420 H382" stroke="#25384f" stroke-width="14" stroke-linecap="round"/>' : ''}
  <path d="M326 502 C348 526 372 526 394 502" fill="none" stroke="#e8848f" stroke-width="18" stroke-linecap="round"/>
  ${hasScarf ? '<path d="M236 530 C310 568 414 568 486 530" fill="none" stroke="#f0b14f" stroke-width="34" stroke-linecap="round"/><path d="M440 548 L500 632" stroke="#f0b14f" stroke-width="34" stroke-linecap="round"/>' : ''}
  ${hasHat ? '<path d="M252 296 C252 236 468 236 468 296 Z" fill="#e0709a"/><rect x="244" y="292" width="232" height="24" rx="12" fill="#c84f7d"/><circle cx="360" cy="232" r="16" fill="#ffe08a"/>' : ''}
  ${hasRibbon ? '<g transform="translate(300,286)"><path d="M0 0 L-36 -20 L-36 20 Z" fill="#f3a0bb"/><path d="M0 0 L36 -20 L36 20 Z" fill="#f3a0bb"/><circle r="11" fill="#e06f95"/></g>' : ''}
  ${hasFlower ? '<g transform="translate(430,250)"><circle cx="0" cy="-15" r="11" fill="#ffd34d"/><circle cx="14" cy="-5" r="11" fill="#ffd34d"/><circle cx="9" cy="13" r="11" fill="#ffd34d"/><circle cx="-9" cy="13" r="11" fill="#ffd34d"/><circle cx="-14" cy="-5" r="11" fill="#ffd34d"/><circle r="9" fill="#ff914d"/></g>' : ''}
  <text x="360" y="668" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#314538">${escapeSvg(label)}</text>
</svg>`;
}

function escapeSvg(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
