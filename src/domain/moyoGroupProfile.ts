import { type Moyo, type PlaceMemory, type MemberPreference } from './moyo.js';

/**
 * 단톡방 분석 — "등록된 방문/일정 + 등록된 취향"만으로 단톡방의 성향을 도출한다.
 * 지어내지 않고 누적 데이터에 근거한다. (성장여정·집사MVP는 제외)
 */
export interface GroupProfile {
  visitCount: number;
  topAreas: Array<{ area: string; count: number }>;
  categoryMix: Array<{ label: string; count: number; pct: number }>;
  tasteTags: string[];
  /** 4축 코드(EGQP 형태) + 사람이 읽는 유형명. */
  code: string;
  typeName: string;
  typeEmoji: string;
  blurb: string;
  /** 분석을 뒷받침하는 근거 문장들. */
  evidence: string[];
}

// 카테고리를 미식/카페/그외로 묶는 단서.
const FOOD_CUES = ['한식', '중식', '일식', '양식', '분식', '고기', '구이', '맛집', '식당', '밥집', '술집', '호프', '횟집', '곱창', '삼겹', '국밥', '면', '치킨'];
const CAFE_CUES = ['카페', '커피', '빵', '베이커리', '디저트', '브런치', '제과'];

function categoryBucket(category: string | undefined): '미식' | '카페' | '그외' {
  const c = category ?? '';
  if (CAFE_CUES.some((k) => c.includes(k))) {
    return '카페';
  }
  if (FOOD_CUES.some((k) => c.includes(k))) {
    return '미식';
  }
  return '그외';
}

function tasteShortFromPreferences(preferences: MemberPreference[]): string[] {
  const labels = new Set<string>();
  for (const pref of preferences) {
    for (const tag of pref.tags) {
      labels.add(shortTaste(tag));
    }
  }
  return [...labels];
}

function shortTaste(tag: string): string {
  if (tag.includes('조용')) return '조용한 곳';
  if (tag.includes('콘센트') || tag.includes('작업')) return '작업하기 좋은 곳';
  if (tag.includes('디저트')) return '디저트';
  if (tag.includes('사진') || tag.includes('감성')) return '감성/사진';
  if (tag.includes('단체') || tag.includes('여럿')) return '여럿이 모이기 좋은 곳';
  if (tag.includes('주차')) return '주차 편한 곳';
  return tag;
}

/** 단톡방 프로필 분석. 데이터가 얇으면 빈약함을 그대로 드러낸다(지어내지 않음). */
export function analyzeGroupProfile(moyo: Moyo): GroupProfile {
  const visits: PlaceMemory[] = moyo.placeMemories ?? [];
  const preferences = (moyo.memberPreferences ?? []).filter((pref) => pref.tags.length > 0);
  const hasAvailability = Object.keys(moyo.availability ?? {}).length > 0;

  // 지역 빈도
  const areaCount = new Map<string, number>();
  for (const visit of visits) {
    const area = visit.area?.trim();
    if (area) {
      areaCount.set(area, (areaCount.get(area) ?? 0) + 1);
    }
  }
  const topAreas = [...areaCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([area, count]) => ({ area, count }));

  // 카테고리 분포(미식/카페/그외)
  const buckets = new Map<string, number>();
  for (const visit of visits) {
    const bucket = categoryBucket(visit.category);
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }
  const total = visits.length || 1;
  const categoryMix = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => ({ label, count, pct: Math.round((count / total) * 100) }));

  const tasteTags = tasteShortFromPreferences(preferences);

  // ── 4축 판정 (등록된 데이터 기반) ──
  const distinctAreas = areaCount.size;
  const foodCount = buckets.get('미식') ?? 0;
  const cafeCount = buckets.get('카페') ?? 0;
  const tasteText = preferences.flatMap((pref) => pref.tags).join(' ');

  // 탐험(E) vs 단골(R): 지역이 다양하면 탐험, 같은 동네 반복이면 단골.
  const axisER = distinctAreas >= 3 && distinctAreas >= visits.length * 0.6 ? 'E' : 'R';
  // 미식(G) vs 카페(K): 어느 쪽 방문이 많은가.
  const axisGK = cafeCount > foodCount ? 'K' : 'G';
  // 조용(Q) vs 왁자(N): 취향에 조용/작업/디저트류면 조용, 단체/회식이면 왁자.
  const axisQN = /단체|여럿|회식|모임/.test(tasteText) ? 'N' : 'Q';
  // 계획(P) vs 즉흥(F): 약속 잡기 데이터가 있으면 계획파.
  const axisPF = hasAvailability ? 'P' : 'F';
  const code = `${axisER}${axisGK}${axisQN}${axisPF}`;

  const { typeName, typeEmoji, blurb } = nameType(axisER, axisGK, axisQN, axisPF, topAreas[0]?.area);

  // 근거
  const evidence: string[] = [];
  if (topAreas.length > 0) {
    evidence.push(`자주 간 동네: ${topAreas.map((a) => `${a.area}(${a.count})`).join(', ')}`);
  }
  if (categoryMix.length > 0) {
    evidence.push(`방문 성향: ${categoryMix.map((c) => `${c.label} ${c.pct}%`).join(' · ')}`);
  }
  if (tasteTags.length > 0) {
    evidence.push(`등록된 취향: ${tasteTags.join(', ')}`);
  }
  if (hasAvailability) {
    evidence.push('약속 날짜를 모아 잡은 기록이 있어요(계획파).');
  }

  return { visitCount: visits.length, topAreas, categoryMix, tasteTags, code, typeName, typeEmoji, blurb, evidence };
}

function nameType(er: string, gk: string, qn: string, pf: string, topArea?: string): { typeName: string; typeEmoji: string; blurb: string } {
  const base = gk === 'K' ? '카페러버' : '미식가';
  const emoji = gk === 'K' ? '☕' : '🍚';
  const mover = er === 'E' ? '탐험형' : '단골형';
  const vibe = qn === 'Q' ? '조용히 즐기는' : '왁자하게 모이는';
  const plan = pf === 'P' ? '계획파' : '즉흥파';
  const area = topArea ? `${topArea} ` : '';
  const typeName = `${area}${mover} ${base}`;
  const blurb = `${vibe} ${plan} — ${er === 'E' ? '새로운 동네를 자주 도는' : '익숙한 동네에 정착한'} 단톡방이에요.`;
  return { typeName, typeEmoji: emoji, blurb };
}

/** "모요야 우리 단톡방 분석/MBTI/결산" 류 의도. */
export function detectGroupAnalysisText(compactText: string): boolean {
  return [
    '단톡방분석', '우리분석', '우리단톡방분석', '단톡방mbti', '단톡방MBTI', '우리mbti', '우리MBTI',
    '단톡방성격', '우리성격', '우리어떤단톡방', '우리어떤방', '단톡방유형', '우리유형',
    '우리결산', '단톡방결산', '결산보여', '우리취향분석', '우리입맛'
  ].some((cue) => compactText.includes(cue));
}

/** "우리가 좋아할 만한 / 우리 취향 / 우리 스타일" 처럼 취향 맞춤 추천을 원하는 멘트인지. */
export function detectTasteAwarePlaceText(compactText: string): boolean {
  const tasteCue = ['우리가좋아할', '우리취향', '우리스타일', '우리같은', '우리한테맞', '우리에게맞', '평소우리', '우리답', '취향저격', '취향에맞'];
  const placeCue = ['맛집', '카페', '추천', '갈만', '먹을', '어디갈', '갈데', '가자'];
  return tasteCue.some((c) => compactText.includes(c)) && placeCue.some((c) => compactText.includes(c));
}

/** 단톡방 분석 텍스트 요약. */
export function formatGroupAnalysis(profile: GroupProfile): string {
  if (profile.visitCount === 0 && profile.tasteTags.length === 0) {
    return '아직 우리 단톡방을 분석할 데이터가 없어요.\n"우리 어제 성수 어니언 카페 갔었어"처럼 다녀온 곳이나, "지현이는 조용한 카페 좋아해"처럼 취향을 알려주면, 그걸 모아서 우리 단톡방 유형을 분석해줄게요!';
  }
  const lines: string[] = [];
  lines.push(`${profile.typeEmoji} 우리 단톡방은 "${profile.typeName}" (${profile.code})`);
  lines.push(profile.blurb);
  lines.push('');
  for (const ev of profile.evidence) {
    lines.push(`· ${ev}`);
  }
  lines.push('');
  lines.push('이 분석은 "우리가 좋아할 만한 곳 추천해줘"처럼 부르면 추천에도 그대로 반영돼요.');
  return lines.join('\n');
}
