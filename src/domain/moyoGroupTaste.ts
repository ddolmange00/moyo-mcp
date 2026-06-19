import { type MemberPreference, type Moyo } from './moyo.js';

/** 추천 후보의 최소 형태. MoyoPlaceCard도 이 형태를 만족하므로 도메인 결합을 피한다. */
export interface RankableCard {
  title: string;
  subtitle: string;
  meta: string;
}

interface TasteTag {
  /** 저장/표시용 정식 라벨. */
  label: string;
  /** 짧은 표시 라벨(✓/△ 옆). */
  short: string;
  /** 취향 발화에서 이 태그를 감지하는 키워드. */
  intentKeywords: string[];
  /** 후보 카드 텍스트(카카오 category_name 포함)가 이 태그를 만족하는지 판단하는 단서. */
  cardKeywords: string[];
  /** 검색 쿼리에 끼워 넣어 "취향에 맞는 후보 자체"를 끌어오는 단서(공백 없는 짧은 형태). */
  searchCue: string;
}

const tasteTags: TasteTag[] = [
  { label: '조용한 분위기', short: '조용', intentKeywords: ['조용', '한적', '시끄럽지'], cardKeywords: ['스터디', '북카페', '라운지', '조용', '정원', '한옥', '테라스'], searchCue: '조용한' },
  { label: '작업/콘센트', short: '콘센트', intentKeywords: ['콘센트', '노트북', '작업', '공부', '코딩'], cardKeywords: ['콘센트', '스터디', '작업', '워크', '라운지'], searchCue: '콘센트' },
  { label: '주차 편한 곳', short: '주차', intentKeywords: ['주차', '차', '운전'], cardKeywords: ['주차'], searchCue: '주차' },
  { label: '여럿이 가기 좋은 곳', short: '단체석', intentKeywords: ['단체', '여럿', '많이', '회식', '모임'], cardKeywords: ['단체', '룸', '연회', '홀', '대형', '파티', '모임'], searchCue: '단체석' },
  { label: '사진 남기기 좋은 곳', short: '사진', intentKeywords: ['사진', '감성', '인스타', '예쁜', '뷰'], cardKeywords: ['뷰', '전망', '루프탑', '테라스', '정원', '감성', '오션뷰', '통유리'], searchCue: '감성' },
  { label: '디저트 좋은 곳', short: '디저트', intentKeywords: ['디저트', '빵', '케이크', '달달'], cardKeywords: ['디저트', '베이커리', '케이크', '빵', '파티세리', '제과', '브런치', '도넛', '와플', '빙수', '마카롱'], searchCue: '디저트' }
];

/** 멤버 취향들을 검색에 끼워 넣을 단서(최대 2개, 가장 많이 겹치는 순)로 변환한다. */
export function groupTasteSearchCues(preferences: MemberPreference[], max = 2): string[] {
  const counts = new Map<string, number>();
  for (const pref of preferences) {
    for (const label of pref.tags) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([label]) => tasteTags.find((tag) => tag.label === label)?.searchCue)
    .filter((cue): cue is string => Boolean(cue))
    .slice(0, max);
}

const preferenceCues = ['좋아', '선호', '취향', '원하', '싫어', '필요'];
const preferenceSearchCues = ['추천', '갈만한', '갈만', '코스', '중간', '찾아', '다시', '위주', '근처', '주변', '어디갈', '알려줘', '해줘', '골라'];
const nonNameStems = ['있는', '없는', '같은', '좋은', '이런', '저런', '그런', '거기', '여기', '우리'];

export interface GroupCardRanking {
  card: RankableCard;
  /** 이 카드로 1개 이상 취향이 충족되는 멤버들. */
  happyMembers: string[];
  /** 충족된 취향 short 라벨. */
  satisfied: string[];
  /** 그룹 전체가 원했지만 이 카드가 못 채운 취향 short 라벨. */
  missing: string[];
  /** least-misery: 가장 불만족한 멤버의 충족 태그 수. */
  minMemberScore: number;
  /** 전체 충족 합(동점 보조). */
  totalScore: number;
}

export interface GroupRankResult<T extends RankableCard> {
  cards: T[];
  rankings: GroupCardRanking[];
  /** 모든 멤버가 1개 이상 충족되는 후보가 있는가. */
  everyoneCovered: boolean;
}

/** "지현이는 조용한 카페 좋아해"류에서 멤버 취향을 추출. 멤버/태그를 못 잡으면 null. */
export function parseMemberPreference(userText: string): MemberPreference | null {
  const normalized = userText.replace(/^모요야[,\s]*/u, '').trim();
  const memberMatch = normalized.match(/([가-힣A-Za-z]{1,6}?)(?:이는|는|은|이가|가)\s/u);
  const member = memberMatch?.[1];
  const tags = tasteTags
    .filter((tag) => tag.intentKeywords.some((keyword) => normalized.includes(keyword)))
    .map((tag) => tag.label);

  if (!member || tags.length === 0) {
    return null;
  }

  return { member, tags: [...new Set(tags)] };
}

/** 멤버 취향을 추가/병합한다. 같은 멤버면 태그 합집합으로 갱신. */
export function rememberMemberPreference(moyo: Moyo, preference: MemberPreference): Moyo {
  const existing = moyo.memberPreferences ?? [];
  const prior = existing.find((entry) => entry.member === preference.member);
  const merged: MemberPreference = prior
    ? { member: preference.member, tags: [...new Set([...prior.tags, ...preference.tags])], dealbreakers: mergeDealbreakers(prior, preference) }
    : preference;
  const memberPreferences = [...existing.filter((entry) => entry.member !== preference.member), merged];
  return { ...moyo, memberPreferences };
}

export function detectRememberPreferenceText(compactText: string): boolean {
  if (includesAny(compactText, preferenceSearchCues)) {
    return false;
  }
  const memberMatch = compactText.match(/([가-힣]{2,4})(?:이는|는|은|이가|가)/u);
  if (!memberMatch || nonNameStems.includes(memberMatch[1])) {
    return false;
  }
  const hasPreferenceCue = preferenceCues.some((cue) => compactText.includes(cue));
  const hasTaste = tasteTags.some((tag) => tag.intentKeywords.some((keyword) => compactText.includes(keyword)));
  return hasPreferenceCue && hasTaste;
}

/**
 * 그룹 취향으로 후보를 재정렬한다. 핵심: 취향은 하드필터가 아니라 점수 → 결과가 0이 되지 않는다.
 * 정렬은 least-misery(가장 불만족한 멤버 최대화) 우선, 전체 충족 합 보조.
 */
export function rankCardsForGroup<T extends RankableCard>(cards: T[], preferences: MemberPreference[]): GroupRankResult<T> {
  const activePrefs = preferences.filter((pref) => pref.tags.length > 0);
  const allWantedLabels = [...new Set(activePrefs.flatMap((pref) => pref.tags))];

  const scored = cards.map((card, index) => {
    const text = `${card.title} ${card.subtitle} ${card.meta}`;
    const memberScores = activePrefs.map((pref) => pref.tags.filter((tag) => cardSatisfiesTag(text, tag)).length);
    const satisfiedLabels = allWantedLabels.filter((label) => cardSatisfiesTag(text, label));
    const ranking: GroupCardRanking = {
      card,
      happyMembers: activePrefs.filter((pref) => pref.tags.some((tag) => cardSatisfiesTag(text, tag))).map((pref) => pref.member),
      satisfied: satisfiedLabels.map(shortLabel),
      missing: allWantedLabels.filter((label) => !satisfiedLabels.includes(label)).map(shortLabel),
      minMemberScore: memberScores.length > 0 ? Math.min(...memberScores) : 0,
      totalScore: memberScores.reduce((sum, value) => sum + value, 0)
    };
    return { card, ranking, index };
  });

  const ordered = [...scored].sort((left, right) => {
    if (left.ranking.minMemberScore !== right.ranking.minMemberScore) {
      return right.ranking.minMemberScore - left.ranking.minMemberScore;
    }
    if (left.ranking.totalScore !== right.ranking.totalScore) {
      return right.ranking.totalScore - left.ranking.totalScore;
    }
    return left.index - right.index;
  });

  return {
    cards: ordered.map((entry) => entry.card),
    rankings: ordered.map((entry) => entry.ranking),
    everyoneCovered: activePrefs.length > 0 && ordered.length > 0 && ordered[0].ranking.minMemberScore > 0
  };
}

/** 추천 응답에 곁들일 "그룹 취향 반영" 블록. 정직하게 충족/미충족을 공개한다. */
export function formatGroupTasteBlock<T extends RankableCard>(result: GroupRankResult<T>, preferences: MemberPreference[]): string {
  const activePrefs = preferences.filter((pref) => pref.tags.length > 0);
  if (activePrefs.length === 0 || result.rankings.length === 0) {
    return '';
  }

  const roster = activePrefs.map((pref) => `${pref.member}=${pref.tags.map(shortLabel).join('·')}`).join(', ');

  // 어떤 후보도 취향 단서가 없으면 △만 반복돼 노이즈가 되므로, 가벼운 안내로 대체한다.
  const anySatisfied = result.rankings.some((ranking) => ranking.satisfied.length > 0 || ranking.happyMembers.length > 0);
  if (!anySatisfied) {
    return `👥 멤버 취향(${roster})도 반영하고 싶었는데, 이 후보들엔 딱 맞는 단서가 약했어요.\n"조용한 카페"처럼 취향을 콕 집어 불러주면 더 잘 골라줄게요!`;
  }

  const header = result.everyoneCovered
    ? '모두의 취향이 겹치는 곳부터 올렸어요.'
    : '완벽히 다 맞는 곳은 없어서, 가장 많이 겹치는 순으로 골랐어요.';

  const lines = result.rankings.slice(0, 3).map((ranking, index) => {
    const satisfiedPart = ranking.satisfied.length > 0 ? ranking.satisfied.map((tag) => `${tag}✓`).join(' ') : '취향 단서 약함';
    const missingPart = ranking.missing.length > 0 ? ` · ${ranking.missing.map((tag) => `${tag}△`).join(' ')}` : '';
    const memberPart = ranking.happyMembers.length > 0 ? ` (${ranking.happyMembers.join('·')})` : '';
    return `${index + 1}. ${ranking.card.title} — ${satisfiedPart}${missingPart}${memberPart}`;
  });

  return `👥 그룹 취향 반영\n등록된 취향: ${roster}\n${header}\n${lines.join('\n')}`;
}

function cardSatisfiesTag(cardText: string, tagLabel: string): boolean {
  const tag = tasteTags.find((entry) => entry.label === tagLabel);
  const keywords = tag?.cardKeywords ?? [tagLabel];
  return keywords.some((keyword) => cardText.includes(keyword));
}

function shortLabel(tagLabel: string): string {
  return tasteTags.find((entry) => entry.label === tagLabel)?.short ?? tagLabel;
}

function mergeDealbreakers(prior: MemberPreference, next: MemberPreference): string[] | undefined {
  const merged = [...new Set([...(prior.dealbreakers ?? []), ...(next.dealbreakers ?? [])])];
  return merged.length > 0 ? merged : undefined;
}

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}
