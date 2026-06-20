import { formatDate, type Moyo, type PlaceMemory } from './moyo.js';

// 명확한 방문 동사(이것만으로 방문 보고로 본다).
const strongVisitVerbs = ['갔었어', '갔었', '갔어', '갔다왔', '다녀왔', '다녀옴', '다녀와', '가봤', '방문했', '들렀', '먹고왔', '놀다왔'];
// 식사/음주 동사는 흔하지만 모호("밥 먹었어?")해서, 지역·카테고리 단서가 함께 있을 때만 방문으로 본다.
const weakVisitVerbs = ['먹었어', '먹었', '먹음', '마셨어', '마셨', '갔다옴', '놀았어'];
const visitVerbs = [...strongVisitVerbs, ...weakVisitVerbs];
const memoryMapCues = ['추억지도', '추억보여', '추억뭐', '어디어디', '어디갔었', '어디다녔', '다녀온곳', '다녔던곳', '우리갔던', '함께간곳', '추억카드'];

export const areaAliases = [
  '성수동', '성수', '강남', '홍대입구', '홍대', '합정', '연남', '망원', '판교', '잠실', '건대입구', '건대',
  '여의도', '이태원', '종로', '명동', '서울숲', '뚝섬', '신촌', '을지로', '용산', '한남', '부산', '제주',
  '경주', '대구', '인천', '수원', '대전', '광주', '전주', '강릉', '속초', '별내', '망우', '회기', '정자'
];

const categoryRules: Array<{ label: string; keywords: string[] }> = [
  { label: '카페', keywords: ['카페', '커피', '브런치'] },
  { label: '맛집', keywords: ['맛집', '식당', '밥집', '국밥', '고깃집', '고기', '파스타', '횟집', '초밥', '한식', '중식', '일식', '양식', '분식', '치킨', '곱창', '삼겹', '냉면', '라멘', '쌀국수'] },
  { label: '술집', keywords: ['술집', '포차', '이자카야', '와인바', '호프', '펍', '바'] },
  { label: '빵집', keywords: ['빵집', '베이커리', '디저트', '케이크'] },
  { label: '공원', keywords: ['공원', '산책', '한강'] },
  { label: '전시', keywords: ['전시', '미술관', '박물관', '갤러리'] }
];

const fillerWords = ['우리', '저번에', '지난번에', '지난번', '저번', '어제', '오늘', '엊그제', '그제', '그저께', '지난주', '저번주', '다같이', '다함께', '같이', '다', '그때', '예전에', '거기', '갔던'];

/** "모요야 우리 어제 성수 블루보틀 갔었어"류의 방문 보고 의도. */
export function detectRememberVisitText(compactText: string): boolean {
  if (strongVisitVerbs.some((verb) => compactText.includes(verb))) {
    return true;
  }
  // 식사/음주 동사는 지역 또는 카테고리 단서가 함께 있을 때만 방문 보고로 인정한다.
  if (weakVisitVerbs.some((verb) => compactText.includes(verb))) {
    return hasPlaceSignal(compactText);
  }
  return false;
}

/** 방문 보고로 보려면 필요한 장소 단서(지역명 또는 업종 키워드)가 있는지. */
function hasPlaceSignal(compactText: string): boolean {
  if (areaAliases.some((alias) => compactText.includes(alias))) {
    return true;
  }
  return categoryRules.some((rule) => rule.keywords.some((keyword) => compactText.includes(keyword)));
}

/** "모요야 우리 추억 지도 보여줘" / "우리 어디어디 갔었지?"류의 추억 지도 의도. */
export function detectMemoryMapText(compactText: string): boolean {
  return memoryMapCues.some((cue) => compactText.includes(cue));
}

/** 자유로운 한국어 방문 보고에서 PlaceMemory를 best-effort로 추출한다. */
export function parsePlaceVisit(userText: string, today: string): PlaceMemory {
  const normalized = userText.replace(/^모요야[,\s]*/u, '').trim();
  const date = extractVisitDate(normalized, today);

  let core = normalized;
  for (const verb of visitVerbs) {
    const index = core.indexOf(verb);
    if (index >= 0) {
      core = core.slice(0, index);
      break;
    }
  }

  core = core.replace(/(\d{1,2})월\s*(\d{1,2})일/gu, ' ').trim();
  const tokens = core
    .split(/\s+/u)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && !fillerWords.includes(token));

  const name = tokens.join(' ').trim();
  const area = areaAliases.find((alias) => name.includes(alias));
  const category = categoryRules.find((rule) => rule.keywords.some((keyword) => name.includes(keyword)))?.label;
  const resolvedName = name || area || '함께 간 곳';

  return {
    id: `visit-${resolvedName.replace(/\s/g, '')}-${date}`,
    name: resolvedName,
    area,
    category,
    date
  };
}

/** 방문 기억을 추가한다. 같은 id면 갱신(중복 방지). 최신순 정렬. */
export function rememberPlaceVisit(moyo: Moyo, visit: PlaceMemory): Moyo {
  const existing = moyo.placeMemories ?? [];
  const deduped = existing.filter((entry) => entry.id !== visit.id);
  // 새 방문을 맨 앞에 두고 날짜 내림차순 정렬(안정 정렬이라 같은 날짜면 방금 추가한 게 앞).
  const placeMemories = [visit, ...deduped].sort((a, b) => b.date.localeCompare(a.date));
  return { ...moyo, placeMemories };
}

/** 특정 지역과 관련된 과거 방문들을 찾는다(느슨한 포함 매칭). */
export function findRelatedVisits(moyo: Moyo, location: string | undefined): PlaceMemory[] {
  if (!location) {
    return [];
  }
  const compactLocation = location.replace(/\s/g, '');
  return (moyo.placeMemories ?? []).filter((visit) => {
    const haystack = `${visit.area ?? ''}${visit.name}`.replace(/\s/g, '');
    return areaAliases.some((alias) =>
      compactLocation.includes(alias) && haystack.includes(alias))
      || haystack.includes(compactLocation)
      || (visit.area ? compactLocation.includes(visit.area) : false);
  });
}

/**
 * 추천 응답에 곁들일 "우리 기억" 참조 줄. 이 지역에 과거 방문이 있을 때만.
 * 이게 추천을 "검색 결과"에서 "우리를 아는 친구의 제안"으로 바꾸는 차별화 포인트다.
 */
export function buildMemoryReferenceLine(moyo: Moyo, location: string | undefined): string | null {
  const related = findRelatedVisits(moyo, location);
  if (related.length === 0) {
    return null;
  }

  const names = related.slice(0, 3).map((visit) => visit.name);
  return `🧭 우리 기억\n이 근처는 전에 ${names.join(', ')} 다녀온 동네예요. 그때랑 겹치지 않게 새로운 곳 위주로 골라봤어요.`;
}

/** "추억 지도" 텍스트 요약. */
export function summarizeMemoryMap(moyo: Moyo): string {
  const visits = moyo.placeMemories ?? [];
  if (visits.length === 0) {
    return '아직 함께 다녀온 곳을 기억 못 해요.\n"모요야 우리 어제 성수 블루보틀 카페 갔었어"처럼 알려주면 차곡차곡 저장해서 다음 추천에 써먹을게요.';
  }

  const recent = visits.slice(0, 5).map((visit) => `- ${formatDate(visit.date)} ${visit.name}${visit.category ? ` (${visit.category})` : ''}`);
  return `너희가 함께 다녀온 ${visits.length}곳을 기억하고 있어요.\n\n최근 추억\n${recent.join('\n')}\n\n이 기억들로 다음 추천을 골라줄게요.`;
}

function extractVisitDate(text: string, today: string): string {
  const monthDay = text.match(/(\d{1,2})월\s*(\d{1,2})일/u);
  if (!monthDay) {
    return today;
  }
  const month = Number(monthDay[1]);
  const day = Number(monthDay[2]);
  // 존재하지 않는 날짜(2월 30일 등)는 무시하고 오늘로.
  const probe = new Date(Date.UTC(Number(today.slice(0, 4)), month - 1, day));
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return today;
  }
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  let year = Number(today.slice(0, 4));
  let candidate = `${year}-${mm}-${dd}`;
  // 과거 방문 보고인데 올해 날짜가 미래면 전년으로 보정(예: 1월에 "12월 31일 갔었어").
  if (candidate > today) {
    candidate = `${year - 1}-${mm}-${dd}`;
  }
  return candidate;
}
