import { type Moyo } from './moyo.js';

export interface MemberAvailability {
  available: string[];
  unavailable: string[];
  times: string[];
}

const timeSlots: Array<{ label: string; cues: string[] }> = [
  { label: '오전', cues: ['오전', '아침'] },
  { label: '점심', cues: ['점심', '낮', '정오'] },
  { label: '오후', cues: ['오후'] },
  { label: '저녁', cues: ['저녁', '디너', '밤'] }
];

const weekdayChars = ['일', '월', '화', '수', '목', '금', '토'];

function weekdayFromDate(year: number, month: number, day: number): string | undefined {
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime()) || date.getMonth() !== month - 1) {
    return undefined;
  }
  return weekdayChars[date.getDay()];
}

/** "6월 28일", "25일" 같은 날짜를 today 기준으로 (요일, 위치) hit로 변환한다(구절 분석에 위치 필요). */
function dateHits(compact: string, today: string): Array<{ day: string; index: number }> {
  const baseYear = Number(today.slice(0, 4));
  const baseMonth = Number(today.slice(5, 7));
  const hits: Array<{ day: string; index: number }> = [];

  const monthDay = compact.match(/(\d{1,2})월(\d{1,2})일/u);
  if (monthDay && monthDay.index != null) {
    const day = weekdayFromDate(baseYear, Number(monthDay[1]), Number(monthDay[2]));
    if (day) {
      hits.push({ day, index: monthDay.index });
    }
  }

  for (const match of compact.matchAll(/(?<!\d|월)(\d{1,2})일/gu)) {
    if (match.index == null) {
      continue;
    }
    const day = weekdayFromDate(baseYear, baseMonth, Number(match[1]));
    if (day) {
      hits.push({ day, index: match.index });
    }
  }
  return hits;
}

function extractTimes(compact: string): string[] {
  return timeSlots.filter((slot) => slot.cues.some((cue) => compact.includes(cue))).map((slot) => slot.label);
}

const dayOrder = ['월', '화', '수', '목', '금', '토', '일'];

const dayAliases: Array<{ day: string; cues: string[] }> = [
  { day: '월', cues: ['월요일', '월욜'] },
  { day: '화', cues: ['화요일', '화욜'] },
  { day: '수', cues: ['수요일', '수욜'] },
  { day: '목', cues: ['목요일', '목욜'] },
  { day: '금', cues: ['금요일', '금욜'] },
  { day: '토', cues: ['토요일', '토욜'] },
  { day: '일', cues: ['일요일', '일욜'] }
];

const availabilityCues = ['가능', '된다', '돼', '참석', '갈수있', '갈게', '콜', '오케', '괜찮', '비어'];
const unavailabilityCues = ['안돼', '안된다', '못가', '못감', '불가', '바빠', '힘들', '제외', '빼고', '어려', '안되'];
const bestMeetingCues = ['언제가좋', '언제볼', '언제모', '날짜정', '날짜잡', '약속언제', '다되는날', '다되는', '최적의날', '언제가능', '언제만나', '언제보는게', '몇일이좋', '며칠이좋', '날짜추천', '날짜골라', '언제가다'];

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

function extractDays(compact: string): string[] {
  const found: string[] = [];
  for (const { day, cues } of dayAliases) {
    if (cues.some((cue) => compact.includes(cue))) {
      found.push(day);
    }
  }
  return found;
}

function specialDays(compact: string): string[] {
  const result: string[] = [];
  if (compact.includes('주말')) {
    result.push('토', '일');
  }
  if (compact.includes('평일') || compact.includes('주중')) {
    result.push('월', '화', '수', '목', '금');
  }
  if (includesAny(compact, ['아무때', '다돼', '다가능', '언제든', '아무날', '다비어'])) {
    result.push(...dayOrder);
  }
  return [...new Set(result)];
}

/** "나 토요일 가능해", "난 25일 돼", "평일 안 돼"처럼 멤버 가능여부 제출 의도. */
export function detectAvailabilityText(compact: string): boolean {
  const hasDay = extractDays(compact).length > 0
    || includesAny(compact, ['주말', '평일', '주중', '아무때', '언제든'])
    || /\d{1,2}일/u.test(compact);
  const hasCue = includesAny(compact, [...availabilityCues, ...unavailabilityCues]);
  return hasDay && hasCue;
}

/** "약속 언제가 좋아?", "다 되는 날 잡아줘"처럼 최적 날짜 요청 의도. */
export function detectBestMeetingText(compact: string): boolean {
  return includesAny(compact, bestMeetingCues);
}

/** 긍정 단서('돼')가 부정('안돼') 안에서 잘못 매칭되지 않도록 부정 표현을 먼저 가린다. */
function maskNegations(text: string): string {
  return text.replace(/안된다|안돼|안되|못가|못감|못함|불가|바빠|힘들|어려|제외/gu, '∅');
}

export function parseAvailability(userText: string, today: string): MemberAvailability {
  const compact = userText.replace(/^모요야[,\s]*/u, '').replace(/\s/gu, '');
  const masked = maskNegations(compact);
  const sentencePos = includesAny(masked, availabilityCues);
  const sentenceNeg = includesAny(compact, unavailabilityCues);
  const fallbackNegative = sentenceNeg && !sentencePos;

  // 요일 토큰과 날짜(→요일)를 위치와 함께 모아 구절별로 긍정/부정을 판정한다.
  const dayTokenHits = dayAliases
    .map(({ day, cues }) => {
      const indices = cues.map((cue) => compact.indexOf(cue)).filter((index) => index >= 0);
      return { day, index: indices.length > 0 ? Math.min(...indices) : -1 };
    })
    .filter((hit) => hit.index >= 0);
  const hits = [...dayTokenHits, ...dateHits(compact, today)].sort((left, right) => left.index - right.index);

  const available = new Set<string>();
  const unavailable = new Set<string>();

  hits.forEach((hit, position) => {
    const nextIndex = position + 1 < hits.length ? hits[position + 1].index : compact.length;
    // 다음 항목 직전까지를 이 날의 "구절"로 보고, 그 안의 긍정/부정 단서로 판정한다.
    const clause = compact.slice(hit.index, Math.min(nextIndex + 3, compact.length));
    const clauseNeg = includesAny(clause, unavailabilityCues);
    const clausePos = includesAny(maskNegations(clause), availabilityCues);
    if (clauseNeg && !clausePos) {
      unavailable.add(hit.day);
    } else if (clausePos) {
      available.add(hit.day);
    } else {
      (fallbackNegative ? unavailable : available).add(hit.day);
    }
  });

  for (const day of specialDays(compact)) {
    (fallbackNegative ? unavailable : available).add(day);
  }

  return {
    available: [...available].filter((day) => !unavailable.has(day)),
    unavailable: [...unavailable],
    times: fallbackNegative ? [] : extractTimes(masked)
  };
}

/** 멤버 가능여부를 누적 기록한다. 같은 멤버는 병합, 가능/불가는 서로 덮어쓴다. */
export function recordAvailability(moyo: Moyo, member: string | undefined, parsed: MemberAvailability): Moyo {
  const name = member?.trim();
  if (!name) {
    return moyo;
  }
  const availability = { ...(moyo.availability ?? {}) };
  const prev = availability[name] ?? { available: [], unavailable: [], times: [] };
  availability[name] = {
    available: [...new Set([...prev.available.filter((day) => !parsed.unavailable.includes(day)), ...parsed.available])],
    unavailable: [...new Set([...prev.unavailable.filter((day) => !parsed.available.includes(day)), ...parsed.unavailable])],
    times: [...new Set([...(prev.times ?? []), ...parsed.times])]
  };
  return { ...moyo, availability };
}

export function availabilityAck(member: string | undefined, parsed: MemberAvailability): string {
  const who = member?.trim() ? `${member.trim()}님` : '체크';
  if (parsed.unavailable.length > 0 && parsed.available.length === 0) {
    return `${who} ${parsed.unavailable.map(dayLabel).join('·')}은 어렵다고 체크했어요. 다 모이면 "약속 언제가 좋아?"로 최적 날짜 잡아줄게요!`;
  }
  if (parsed.available.length === 0) {
    return '어떤 날이 가능한지 못 알아들었어요. "나 토요일 일요일 가능해"처럼 알려줄래요?';
  }
  const timeNote = parsed.times.length > 0 ? ` (${parsed.times.join('·')} 선호)` : '';
  return `${who} ${parsed.available.map(dayLabel).join('·')} 가능 체크!${timeNote} 📝\n다른 분들도 알려주면 제일 많이 모이는 날을 잡아줄게요. ("약속 언제가 좋아?")`;
}

/** 모인 가능여부를 종합해 최적 약속 날짜를 추천한다. */
export function summarizeBestMeeting(moyo: Moyo): string {
  const availability = moyo.availability ?? {};
  const members = Object.keys(availability);
  if (members.length === 0) {
    return '아직 가능한 날을 받은 게 없어요.\n각자 "모요야 나 토요일 일요일 가능해"처럼 알려주면, 다 모아서 제일 많이 모이는 날을 딱 잡아줄게요! 📅';
  }

  const scored = dayOrder
    .map((day) => ({
      day,
      can: members.filter((member) => availability[member].available.includes(day) && !availability[member].unavailable.includes(day))
    }))
    .filter((entry) => entry.can.length > 0)
    .sort((left, right) =>
      right.can.length - left.can.length
      || weekendRank(right.day) - weekendRank(left.day)
      || dayOrder.indexOf(left.day) - dayOrder.indexOf(right.day));

  if (scored.length === 0) {
    return '아직 겹치는 날이 안 보여요 🥲 각자 가능한 날을 조금만 더 알려줄래요?';
  }

  const best = scored[0];
  const cantMakeBest = members.filter((member) => !best.can.includes(member));
  const ranking = scored.slice(0, 3)
    .map((entry, index) => `${index === 0 ? '🏆' : `${index + 1}.`} ${dayLabel(entry.day)} — ${entry.can.length}/${members.length}명 (${entry.can.join('·')})`)
    .join('\n');
  const bestTime = mostPreferredTime(moyo, best.can);
  const timeLine = bestTime ? `\n🕐 시간대는 ${bestTime}이 좋겠어요 (가장 많이 선호).` : '';

  return [
    `📅 다 모아보니 약속은 ${dayLabel(best.day)}${bestTime ? ` ${bestTime}` : ''}이 제일 좋아요!`,
    `${best.can.length}/${members.length}명 가능 (${best.can.join('·')})${cantMakeBest.length > 0 ? `\n아쉽게 ${cantMakeBest.join('·')}님은 그날 어려워요.` : ''}${timeLine}`,
    '',
    '후보 순위',
    ranking,
    '',
    '날짜 정해지면 "토요일 저녁 강남에서 보자"처럼 불러줘요 — 장소까지 같이 잡아줄게요!'
  ].join('\n');
}

function mostPreferredTime(moyo: Moyo, members: string[]): string | undefined {
  const availability = moyo.availability ?? {};
  const counts = new Map<string, number>();
  for (const member of members) {
    for (const time of availability[member]?.times ?? []) {
      counts.set(time, (counts.get(time) ?? 0) + 1);
    }
  }
  const ranked = [...counts.entries()].sort((left, right) => right[1] - left[1]);
  return ranked.length > 0 ? ranked[0][0] : undefined;
}

function dayLabel(day: string): string {
  return `${day}요일`;
}

function weekendRank(day: string): number {
  return day === '토' || day === '일' ? 1 : 0;
}
