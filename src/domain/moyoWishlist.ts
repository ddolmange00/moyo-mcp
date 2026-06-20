import { formatDate, type Moyo, type WishlistPlace } from './moyo.js';
import { areaAliases } from './moyoMemory.js';

// "담아둬/찜/가보고싶다"처럼 위시리스트에 *추가*하려는 능동 액션 단서.
const addActionCues = ['가고싶', '가보고싶', '가봐야', '가보자', '다음에가', '다음엔가', '담에가', '나중에가', '언젠가가', '가고픈', '찜', '담아둬', '담아놔', '담아둠', '저장해', '위시리스트추가', '위시추가', '버킷리스트추가'];
const recommendCues = ['추천', '찾아', '골라', '어디갈까', '어디가지', '알려줘'];
// "우리 위시리스트 뭐 있어" 조회 단서.
const showCues = ['위시리스트', '위시보여', '가고싶은곳', '가보고싶은곳', '다음에갈곳', '다음에갈데', '버킷리스트', '찜한곳', '찜목록', '담아둔곳'];

// 직전 추천을 가리키는 표현은 장소명이 아니므로 걸러서 placeholder가 되게 한다(호출 측이 직전 카드를 해석).
const fillerWords = ['우리', '다음에', '다음엔', '담에', '나중에', '언젠가', '저기', '거기', '그', '좀', '한번', '꼭', '진짜', '제일', '같이', '다같이', '여기', '방금', '방금거', '거', '위에', '그곳', '이곳', '그거', '이거'];

/** 구체 장소를 못 뽑았을 때의 자리표시 이름. 호출 측은 이걸 보고 직전 추천을 참조하거나 되묻는다. */
export const WISHLIST_PLACEHOLDER = '가고 싶은 곳';

/** "다음에 성수 어니언 가보고 싶어"류의 위시리스트 추가 의도. 능동 액션이 핵심. */
export function detectAddWishlistText(compactText: string): boolean {
  // 추천 요청("가고싶은데 추천")은 위시 추가가 아니다.
  if (recommendCues.some((c) => compactText.includes(c))) {
    return false;
  }
  return addActionCues.some((c) => compactText.includes(c));
}

/** "우리 위시리스트 보여줘"류의 위시리스트 조회 의도. 추가 액션이 있으면 조회가 아니다. */
export function detectShowWishlistText(compactText: string): boolean {
  if (addActionCues.some((c) => compactText.includes(c))) {
    return false;
  }
  return showCues.some((c) => compactText.includes(c));
}

/** 자유로운 한국어에서 위시리스트 장소를 best-effort로 추출한다. */
export function parseWishlistPlace(userText: string, today: string, addedBy?: string): WishlistPlace {
  let core = userText.replace(/^모요야[,\s]*/u, '').trim();
  // 의도 단서(동사 어간) 앞까지가 장소. 공백 유무에 강하도록 어간으로 자른다.
  // 짧은 단서(찜/위시)는 장소명("찜닭")을 잘라먹을 수 있어 긴 형태만 사용.
  let cutAt = core.length;
  for (const cue of ['가보고', '가보', '가고', '가봐', '가자', '담아둬', '담아놔', '담아', '저장해', '위시리스트', '버킷리스트']) {
    const idx = core.indexOf(cue);
    if (idx >= 0 && idx < cutAt) {
      cutAt = idx;
    }
  }
  core = core.slice(0, cutAt);

  const tokens = core
    .split(/\s+/u)
    .map((t) => t.trim())
    // 숫자/번호 참조("2번", "3")와 직전 추천 지시어는 장소명에서 제외.
    .filter((t) => t.length > 0 && !fillerWords.includes(t) && !/^\d+번?$/u.test(t));
  const name = tokens.join(' ').trim();
  const area = areaAliases.find((alias) => name.includes(alias));
  const resolvedName = name || area || WISHLIST_PLACEHOLDER;

  return {
    id: `wish-${resolvedName.replace(/\s/g, '')}-${today}`,
    name: resolvedName,
    area,
    addedBy,
    date: today
  };
}

/** 위시리스트에 장소를 추가한다. 같은 id면 갱신(중복 방지). 최신순. */
export function addWishlistPlace(moyo: Moyo, place: WishlistPlace): Moyo {
  const existing = moyo.wishlist ?? [];
  const deduped = existing.filter((entry) => entry.id !== place.id);
  return { ...moyo, wishlist: [place, ...deduped] };
}

/** 위시리스트 텍스트 요약. */
export function summarizeWishlist(moyo: Moyo): string {
  const list = (moyo.wishlist ?? []).filter((w) => !w.done);
  if (list.length === 0) {
    return '아직 위시리스트가 비어 있어요.\n"다음에 성수 어니언 카페 가보고 싶어"처럼 말하면 우리 단톡방 위시리스트에 담아둘게요. 나중에 그 동네 추천할 때 1순위로 꺼내줄게요!';
  }
  const lines = list.slice(0, 10).map((w, i) => {
    const where = w.area ? ` · ${w.area}` : '';
    const who = w.addedBy ? ` (${w.addedBy})` : '';
    return `${i + 1}. ${w.name}${where}${who}`;
  });
  return `📌 우리 단톡방 위시리스트 (${list.length})\n${lines.join('\n')}\n\n그 동네로 추천 부르면 위시리스트부터 챙겨줄게요.`;
}

/** 특정 지역과 관련된 위시리스트 항목을 찾는다(추천에 끼워넣기용). */
export function findWishlistForArea(moyo: Moyo, location: string | undefined): WishlistPlace[] {
  if (!location) {
    return [];
  }
  const compact = location.replace(/\s/g, '');
  return (moyo.wishlist ?? []).filter((w) => {
    if (w.done) {
      return false;
    }
    const hay = `${w.area ?? ''}${w.name}`.replace(/\s/g, '');
    return areaAliases.some((a) => compact.includes(a) && hay.includes(a)) || hay.includes(compact) || (w.area ? compact.includes(w.area) : false);
  });
}

/** 위시리스트 추가 확인 멘트. */
export function formatWishlistAdded(place: WishlistPlace): string {
  const where = place.area ? ` (${place.area})` : '';
  return `📌 "${place.name}"${where} 위시리스트에 담았어요.\n다음에 ${place.area ?? '그 근처'} 갈 때 1순위로 꺼내줄게요. "우리 위시리스트 보여줘"로 언제든 확인!`;
}

export { formatDate };
