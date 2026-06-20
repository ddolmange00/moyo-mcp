import {
  fullYearsBetween,
  sameMonthDay,
  type Moyo,
  type MoyoNudgeState,
  type MoyoNudgeType,
  type PlaceMemory
} from './moyo.js';

export interface MoyoNudgeResult {
  /** 응답에 곁들일 한 줄. 없으면 null(= 침묵). */
  line: string | null;
  /** 빈도 상태가 갱신된 모요. 호출 측은 이걸 저장해야 한다. */
  moyo: Moyo;
}

interface NudgeCandidate {
  type: MoyoNudgeType;
  score: number;
  line: string;
}

const lowStatThreshold = 30;

const careStatLabels: Array<{ key: keyof Pick<Moyo, 'hunger' | 'thirst' | 'energy' | 'cleanliness' | 'happiness'>; line: string }> = [
  { key: 'hunger', line: '🍚 모요가 배고파해요. 방에서 밥 챙겨줄래요?' },
  { key: 'thirst', line: '💧 모요가 목말라해요. 방에서 물 줄래요?' },
  { key: 'energy', line: '🌙 모요가 졸려해요. 방에서 재워줄래요?' },
  { key: 'cleanliness', line: '🫧 모요가 꼬질해졌어요. 방에서 씻겨줄래요?' },
  { key: 'happiness', line: '🥺 모요가 조금 심심해해요. 방에서 놀아줄래요?' }
];

function emptyNudgeState(): MoyoNudgeState {
  return { lastNudgeDates: {}, lowStatKeys: [] };
}

/**
 * 응답에 곁들일 "오늘의 모요" 한 줄을 고른다. 핵심 규칙:
 * - 응답당 최대 1줄 (절대 쌓지 않음)
 * - 우선순위: 생일 > 기념일 > 진화 > 위급돌봄 > 가벼운 근황
 * - 생일/기념일/진화는 방·타입별 하루 1회 캡
 * - 위급돌봄은 edge-trigger(임계선을 "처음 넘은" 호출에만), 매번 ❌
 * - 가벼운 근황은 "오늘 첫 호출"에만
 * - muted면 전부 침묵(단, 백로그가 쌓이지 않게 상태 기록은 갱신)
 *
 * 부수적 상태(마지막 관측 레벨/날짜/저스탯 플래그)는 어떤 줄을 골랐든 항상 갱신한다.
 */
export function selectMoyoNudge(moyo: Moyo, today: string): MoyoNudgeResult {
  const previous = moyo.nudgeState ?? emptyNudgeState();
  const isFirstCallToday = previous.lastSeenDate !== today;

  const currentLowKeys = careStatLabels
    .filter((stat) => moyo[stat.key] <= lowStatThreshold)
    .map((stat) => stat.key as string);
  const newlyLowKeys = currentLowKeys.filter((key) => !previous.lowStatKeys.includes(key));
  const leveledUp = previous.lastSeenLevel !== undefined && moyo.level > previous.lastSeenLevel;

  // 어떤 줄을 고르든 항상 advance 시키는 부기 상태.
  const advancedState: MoyoNudgeState = {
    ...previous,
    lastNudgeDates: { ...previous.lastNudgeDates },
    lastSeenDate: today,
    lastSeenLevel: moyo.level,
    lowStatKeys: currentLowKeys
  };

  if (previous.muted) {
    return { line: null, moyo: { ...moyo, nudgeState: advancedState } };
  }

  const candidates = collectCandidates({
    moyo,
    today,
    previous,
    isFirstCallToday,
    newlyLowKeys,
    leveledUp
  });

  const chosen = candidates.sort((left, right) => right.score - left.score)[0];
  if (!chosen) {
    return { line: null, moyo: { ...moyo, nudgeState: advancedState } };
  }

  if (isDailyCapped(chosen.type)) {
    advancedState.lastNudgeDates[chosen.type] = today;
  }

  return { line: chosen.line, moyo: { ...moyo, nudgeState: advancedState } };
}

/** "모요야 조용히/수다 켜"로 곁들임을 끄고 켠다. */
export function setMoyoNudgeMuted(moyo: Moyo, muted: boolean): Moyo {
  const state = moyo.nudgeState ?? emptyNudgeState();
  return { ...moyo, nudgeState: { ...state, muted } };
}

// 모호한 문구('조용히' 등)는 메시지 전체가 그 명령일 때만(정확 일치) 음소거한다.
// "조용히 노트북 펼 데 없나", "조용한 카페 추천" 같은 정상 요청을 잘못 음소거하지 않기 위함.
const muteWhole = new Set(['조용히', '조용히해', '조용히해줘', '조용히있어', '조용히좀', '좀조용히', '조용', '조용해', '쉿', '닥쳐', '입다물어', '말그만', '그만말해', '말그만해']);
// 명시적 알림 제어어는 더 긴 문장 안에 있어도 음소거(오탐 위험 낮음).
const muteContains = ['알림그만', '알림끄', '알림꺼', '수다그만', '곁들임그만', '잔소리그만'];
const unmuteContains = ['수다켜', '알림켜', '수다켜줘', '다시수다', '말해도돼'];

/** 사용자 텍스트에서 곁들임 음소거 토글 의도를 감지한다. 토글 아니면 null. */
export function detectNudgeMuteIntent(userText: string): boolean | null {
  const compact = userText.replace(/^모요야[,\s]*/u, '').replace(/\s/g, '');
  if (unmuteContains.some((phrase) => compact.includes(phrase))) {
    return false;
  }
  if (muteWhole.has(compact) || muteContains.some((phrase) => compact.includes(phrase))) {
    return true;
  }
  return null;
}

function collectCandidates(input: {
  moyo: Moyo;
  today: string;
  previous: MoyoNudgeState;
  isFirstCallToday: boolean;
  newlyLowKeys: string[];
  leveledUp: boolean;
}): NudgeCandidate[] {
  const { moyo, today, previous, isFirstCallToday, newlyLowKeys, leveledUp } = input;
  const candidates: NudgeCandidate[] = [];

  const birthday = moyo.birthdays.find((entry) => sameMonthDay(entry.date, today));
  if (birthday && !firedToday(previous, 'birthday', today)) {
    candidates.push({
      type: 'birthday',
      score: 100,
      line: `🎂 오늘 ${birthday.name}님 생일이에요! 케이크나 꽃집 찾아줄까요?`
    });
  }

  const anniversaryLine = anniversaryLineFor(moyo, today);
  if (anniversaryLine && !firedToday(previous, 'anniversary', today)) {
    candidates.push({ type: 'anniversary', score: 80, line: anniversaryLine });
  }

  if (leveledUp && !firedToday(previous, 'evolution', today)) {
    candidates.push({
      type: 'evolution',
      score: 70,
      line: `🌟 모요가 Lv ${moyo.level} · ${moyo.stage}(으)로 자랐어요!`
    });
  }

  const careStat = careStatLabels.find((stat) => newlyLowKeys.includes(stat.key as string));
  if (careStat) {
    candidates.push({ type: 'care', score: 60, line: careStat.line });
  }

  // 💌 관계 케어: 마지막 공동 방문이 오래됐고, 첫 호출이며, 최근 14일 안에 같은 제안을 안 했을 때만.
  const reunionLine = reunionLineFor(moyo, today);
  const reunionOnCooldown = daysBetween(previous.lastNudgeDates.reunion ?? '0000-00-00', today) < 14;
  if (reunionLine && isFirstCallToday && !reunionOnCooldown) {
    candidates.push({ type: 'reunion', score: 35, line: reunionLine });
  }

  if (isFirstCallToday) {
    candidates.push({ type: 'ambient', score: 20, line: '🌱 오늘도 불러줘서 좋아요. 옆에서 자라고 있을게요.' });
  }

  return candidates;
}

/** 마지막 공동 방문 이후 21일 넘게 지났으면, 좋아하는 동네로 모임을 제안하는 한 줄. */
function reunionLineFor(moyo: Moyo, today: string): string | null {
  const visits = moyo.placeMemories ?? [];
  const dates = visits.map((v) => v.date).filter(Boolean).sort();
  if (dates.length === 0) {
    return null;
  }
  const days = daysBetween(dates[dates.length - 1], today);
  if (days < 21) {
    return null;
  }
  const area = topAreaOf(visits);
  const where = area ? `좋아하는 ${area}` : '좋아하던 동네';
  return `💌 우리 함께 다녀온 지 ${days}일 됐어요. ${where}에 새로 가볼 만한 곳 찾아줄까요?`;
}

function topAreaOf(visits: PlaceMemory[]): string | undefined {
  const count = new Map<string, number>();
  for (const v of visits) {
    if (v.area) {
      count.set(v.area, (count.get(v.area) ?? 0) + 1);
    }
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function daysBetween(a: string, b: string): number {
  const pa = /^(\d{4})-(\d{2})-(\d{2})/u.exec(a);
  const pb = /^(\d{4})-(\d{2})-(\d{2})/u.exec(b);
  if (!pa || !pb) {
    return 0;
  }
  const ua = Date.UTC(Number(pa[1]), Number(pa[2]) - 1, Number(pa[3]));
  const ub = Date.UTC(Number(pb[1]), Number(pb[2]) - 1, Number(pb[3]));
  return Math.round((ub - ua) / 86400000);
}

function anniversaryLineFor(moyo: Moyo, today: string): string | null {
  const roomAge = fullYearsBetween(moyo.createdAt, today);
  if (roomAge > 0 && sameMonthDay(moyo.createdAt, today)) {
    return `🎉 이 단톡방이 생긴 지 ${roomAge}주년이에요. 모요가 다 기억하고 있어요.`;
  }

  for (const memory of moyo.memories.filter((entry) => entry.type !== 'birthday')) {
    const years = fullYearsBetween(memory.date, today);
    if (years > 0 && sameMonthDay(memory.date, today)) {
      return `📸 ${memory.title} ${years}주년이에요. 그날의 추억, 모요가 간직하고 있어요.`;
    }
  }

  return null;
}

function firedToday(state: MoyoNudgeState, type: MoyoNudgeType, today: string): boolean {
  return state.lastNudgeDates[type] === today;
}

function isDailyCapped(type: MoyoNudgeType): boolean {
  // reunion은 발동 날짜를 기록해야 14일 쿨다운 판정이 가능하므로 포함(실제 게이트는 14일).
  return type === 'birthday' || type === 'anniversary' || type === 'evolution' || type === 'reunion';
}
