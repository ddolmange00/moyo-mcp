import {
  detectMemoryMapText,
  detectRememberVisitText,
  parsePlaceVisit,
  rememberPlaceVisit,
  summarizeMemoryMap
} from './moyoMemory.js';
import { detectRememberPreferenceText, parseMemberPreference, rememberMemberPreference } from './moyoGroupTaste.js';
import { detectCaretakerRankingText, summarizeCaretakerRanking } from './moyoCaretaker.js';
import { detectNudgeMuteIntent } from './moyoNudge.js';
import { detectSmalltalk, smalltalkReply } from './moyoSmalltalk.js';
import {
  availabilityAck,
  detectAvailabilityText,
  detectBestMeetingText,
  parseAvailability,
  recordAvailability,
  summarizeBestMeeting
} from './moyoSchedule.js';
import {
  detectForgetLast,
  detectForgetMemoryText,
  detectShowMemoryText,
  forgetAck,
  forgetConfirmPrompt,
  forgetDecision,
  forgetLastVisit,
  forgetMoyoMemories,
  hasRememberedData,
  summarizeWhatMoyoRemembers
} from './moyoPrivacy.js';
import { analyzeGroupProfile, detectGroupAnalysisText, formatGroupAnalysis } from './moyoGroupProfile.js';
import {
  addWishlistPlace,
  detectAddWishlistText,
  detectShowWishlistText,
  formatWishlistAdded,
  parseWishlistPlace,
  summarizeWishlist,
  WISHLIST_PLACEHOLDER
} from './moyoWishlist.js';

export type MoyoStage = '새싹 모요' | '뽀송 모요' | '꽃송 모요';

export type ExperienceSource =
  | 'chat'
  | 'photo'
  | 'event'
  | 'birthday'
  | 'feed'
  | 'water'
  | 'walk'
  | 'play'
  | 'pet'
  | 'sleep'
  | 'wash'
  | 'place'
  | 'customize';

export type CareAction = 'feed' | 'water' | 'walk' | 'wash' | 'play' | 'pet' | 'sleep';

export type Decoration = 'ribbon' | 'hat' | 'flower';

export interface MoyoCustomLook {
  items: string[];
  theme: string;
  imagePrompt: string;
}

export type MemoryEventType = 'birthday' | 'trip' | 'dinner' | 'mt' | 'graduation' | 'work' | 'event';

export interface MemoryEvent {
  id: string;
  title: string;
  date: string;
  type: MemoryEventType;
  participants: number;
  photoCount: number;
}

export interface Birthday {
  id: string;
  name: string;
  date: string;
}

/** 집사 기여 집계. 단톡방에서 사람 단위로 모요를 부르고 돌본 기록. */
export interface CaretakerStats {
  name: string;
  calls: number;
  cares: number;
  xp: number;
  lastSeen: string;
}

/** 멤버별 취향. 추천을 그룹 단위로 정교화한다. tags는 소프트 점수, dealbreakers는 하드 필터. */
export interface MemberPreference {
  member: string;
  tags: string[];
  dealbreakers?: string[];
}

/** 단톡방이 함께 다녀온 장소 기억. 추천을 "우리를 아는 친구의 제안"으로 만드는 핵심 데이터. */
export interface PlaceMemory {
  id: string;
  name: string;
  area?: string;
  category?: string;
  date: string;
  members?: string[];
}

/** 단톡방이 "다음에 가보고 싶다"고 모아둔 곳(위시리스트). 그룹 공유 기억 → 추천에 반영. */
export interface WishlistPlace {
  id: string;
  name: string;
  area?: string;
  addedBy?: string;
  date: string;
  done?: boolean;
}

export interface Moyo {
  roomId: string;
  name: 'MOYO';
  level: number;
  experience: number;
  hunger: number;
  thirst: number;
  happiness: number;
  cleanliness: number;
  energy: number;
  stage: MoyoStage;
  createdAt: string;
  lastConditionDate?: string;
  memories: MemoryEvent[];
  birthdays: Birthday[];
  dailyActions: Partial<Record<CareAction, string>>;
  equippedDecoration: Decoration | null;
  customLook?: MoyoCustomLook;
  /** 곁들임 멘트("오늘의 모요") 빈도 제어 상태. 구버전 스냅샷 호환을 위해 optional. */
  nudgeState?: MoyoNudgeState;
  /** 단톡방이 함께 다녀온 장소들. 추천을 기억 기반으로 만든다. optional(구버전 호환). */
  placeMemories?: PlaceMemory[];
  /** 멤버별 취향. 그룹 추천 정렬(least-misery)에 쓴다. optional(구버전 호환). */
  memberPreferences?: MemberPreference[];
  /** 집사 기여 집계(사람 이름 → 통계). 본선 호출 유도용 랭킹. optional(구버전 호환). */
  caretakers?: Record<string, CaretakerStats>;
  /** 멤버별 약속 가능 요일 집계(이름 → {가능, 불가, 선호시간대}). 최적 약속날짜 산출에 쓴다. optional(구버전 호환). */
  availability?: Record<string, { available: string[]; unavailable: string[]; times?: string[] }>;
  /** "다음에 가보고 싶은 곳" 위시리스트. 그룹 공유 기억 → 추천에 반영. optional(구버전 호환). */
  wishlist?: WishlistPlace[];
}

export type MoyoNudgeType = 'birthday' | 'anniversary' | 'evolution' | 'care' | 'ambient' | 'reunion';

export interface MoyoNudgeState {
  /** 하루 1회 캡 대상 타입의 마지막 발동 날짜(YYYY-MM-DD). */
  lastNudgeDates: Partial<Record<MoyoNudgeType, string>>;
  /** "오늘 첫 호출" 판정용 마지막 응답 날짜. */
  lastSeenDate?: string;
  /** 레벨업/진화 감지용 마지막 관측 레벨. */
  lastSeenLevel?: number;
  /** edge-trigger용: 현재 임계치 이하로 내려가 있는 돌봄 스탯 목록. */
  lowStatKeys: string[];
  /** 단톡방이 "모요야 조용히"로 곁들임을 끈 상태. */
  muted?: boolean;
}

export interface CareActionResult {
  allowed: boolean;
  message: string;
  moyo: Moyo;
}

export interface RoomTimePassageResult {
  daysPassed: number;
  moodText: string;
  moyo: Moyo;
}

export type ChatIntent =
  | 'status'
  | 'place_recommendation'
  | 'midpoint_recommendation'
  | 'schedule'
  | 'birthday'
  | 'memory_recall'
  | 'care'
  | 'decision_help'
  | 'travel_itinerary'
  | 'customization'
  | 'remember_visit'
  | 'memory_map'
  | 'remember_preference'
  | 'caretaker_ranking'
  | 'confirm_place'
  | 'submit_availability'
  | 'best_meeting'
  | 'show_memory'
  | 'forget_memory'
  | 'nudge_setting'
  | 'group_analysis'
  | 'add_wishlist'
  | 'show_wishlist'
  | 'smalltalk'
  | 'fallback';

export interface MoyoChatInput {
  roomId: string;
  userText: string;
  today: string;
  participants?: string[];
  locationHints?: string[];
  /** 이 메시지를 보낸 단톡방 멤버 이름(선택). 집사 기여 랭킹 집계에 쓰인다. */
  sender?: string;
  /** 직전 응답이 "기억 삭제" 확인을 요청한 상태인지(2단계 삭제). */
  pendingForget?: boolean;
  /** LLM 의도파서가 분류한 의도(있으면 키워드 규칙보다 우선 사용, 없으면 규칙 폴백). */
  resolvedIntent?: ChatIntent;
  /** 직전 추천에서 보여준 장소 카드(선택). "거기로 하자/방금 거 저장"을 추억으로 저장할 때 쓴다. */
  previousCards?: Array<{ title: string; subtitle?: string; meta?: string }>;
  previousPlaceQuery?: {
    query?: string;
    detectedLocation?: string;
    originLabels?: string[];
    categoryLabel?: string;
  };
}

export interface MoyoChatCard {
  title: string;
  subtitle: string;
  meta: string;
}

export interface MoyoChatResult {
  intent: ChatIntent;
  bubbleText: string;
  xpDelta: number;
  updatedMoyo: Moyo;
  cards?: MoyoChatCard[];
  /** true면 "기억 삭제" 확인 대기 상태로 들어간다(다음 응답에서 '응/아니'로 확정). */
  pendingForget?: boolean;
}

const experienceBySource: Record<ExperienceSource, number> = {
  chat: 1,
  photo: 5,
  event: 10,
  birthday: 20,
  feed: 10,
  water: 5,
  walk: 15,
  play: 20,
  pet: 10,
  sleep: 10,
  wash: 10,
  place: 5,
  customize: 10
};

const allowedDecorations: Decoration[] = ['ribbon', 'hat', 'flower'];

export function createMoyo(roomId: string, createdAt: string): Moyo {
  return refreshProgress({
    roomId,
    name: 'MOYO',
    level: 1,
    experience: 0,
    hunger: 100,
    thirst: 100,
    happiness: 100,
    cleanliness: 100,
    energy: 100,
    stage: '새싹 모요',
    createdAt,
    memories: [],
    birthdays: [],
    dailyActions: {},
    equippedDecoration: null,
    nudgeState: { lastNudgeDates: {}, lowStatKeys: [] },
    placeMemories: [],
    memberPreferences: [],
    caretakers: {},
    availability: {}
  });
}

export function gainExperience(moyo: Moyo, source: ExperienceSource): Moyo {
  return refreshProgress({
    ...moyo,
    experience: moyo.experience + experienceBySource[source]
  });
}

export function applyRoomTimePassage(moyo: Moyo, today: string): RoomTimePassageResult {
  const conditionStartDate = moyo.lastConditionDate ?? moyo.createdAt;
  const daysPassed = Math.max(0, fullDaysBetween(conditionStartDate, today));
  if (daysPassed === 0) {
    return {
      daysPassed,
      moodText: '오늘은 아직 포근해요.',
      moyo: {
        ...moyo,
        lastConditionDate: moyo.lastConditionDate ?? conditionStartDate
      }
    };
  }

  const nextMoyo = {
    ...moyo,
    lastConditionDate: today,
    hunger: clampStat(moyo.hunger - daysPassed * 8),
    thirst: clampStat(moyo.thirst - daysPassed * 10),
    cleanliness: clampStat(moyo.cleanliness - daysPassed * 7),
    energy: clampStat(moyo.energy - daysPassed * 6),
    happiness: clampStat(moyo.happiness - daysPassed * 3)
  };

  return {
    daysPassed,
    moodText: roomMoodText(nextMoyo),
    moyo: refreshProgress(nextMoyo)
  };
}

export function performCareAction(moyo: Moyo, action: CareAction, date: string): CareActionResult {
  if (moyo.dailyActions[action] === date) {
    return {
      allowed: false,
      message: `${careActionLabel(action)}는 오늘 이미 했어요.`,
      moyo
    };
  }

  const cared = applyCareDelta(moyo, action);
  const withExperience = gainExperience(cared, action);

  return {
    allowed: true,
    message: `${careActionLabel(action)} 완료`,
    moyo: {
      ...withExperience,
      dailyActions: {
        ...withExperience.dailyActions,
        [action]: date
      }
    }
  };
}

export function addEvent(moyo: Moyo, event: MemoryEvent): Moyo {
  return gainExperience(
    {
      ...moyo,
      memories: [...moyo.memories, event].sort((a, b) => a.date.localeCompare(b.date))
    },
    'event'
  );
}

export function addBirthday(moyo: Moyo, birthday: Birthday): Moyo {
  const birthdayMemory = birthdayMemoryFromBirthday(birthday);
  const birthdays = moyo.birthdays.some((existing) => existing.id === birthday.id)
    ? moyo.birthdays.map((existing) => (existing.id === birthday.id ? birthday : existing))
    : [...moyo.birthdays, birthday];
  const memories = [
    ...moyo.memories.filter((memory) => memory.id !== birthdayMemory.id),
    birthdayMemory
  ].sort((a, b) => a.date.localeCompare(b.date));

  return gainExperience(
    {
      ...moyo,
      birthdays,
      memories
    },
    'birthday'
  );
}

export function askMemory(moyo: Moyo, question: string): string {
  const normalizedQuestion = question.replace(/\s/g, '');
  const firstQuestion = normalizedQuestion.includes('첫') || normalizedQuestion.includes('처음');

  const tripQuestion = normalizedQuestion.includes('여행');

  // 이벤트(memories)와 함께 다녀온 장소(placeMemories)를 하나의 타임라인으로 합쳐 회상한다.
  // 사용자는 보통 "우리 어디 갔었어"로 placeMemories를 쌓으므로, 둘을 묶어야 회상이 실제로 동작한다.
  const timeline = [
    ...moyo.memories.map((memory) => ({
      date: memory.date,
      label: memory.title,
      detail: `참여자 ${memory.participants}명${memory.photoCount > 0 ? `, 사진 ${memory.photoCount}장` : ''}`,
      isTrip: memory.type === 'trip'
    })),
    ...(moyo.placeMemories ?? []).map((visit) => ({
      date: visit.date,
      label: `${visit.name}${visit.area ? ` (${visit.area})` : ''}`,
      detail: visit.category ?? '',
      isTrip: (visit.category ?? '').includes('여행')
    }))
  ].sort((left, right) => left.date.localeCompare(right.date));

  if (timeline.length === 0) {
    return '아직 모요가 기억하는 추억이 없어요.\n"모요야 우리 어제 성수 어니언 카페 갔었어"처럼 알려주면 차곡차곡 기억해둘게요.';
  }

  // "여행"을 물으면 여행/이동 추억만, 그 외엔 전체. 여행만 추렸는데 없으면 전체로 폴백.
  const tripScoped = timeline.filter((entry) => entry.isTrip);
  const pool = tripQuestion && tripScoped.length > 0 ? tripScoped : timeline;
  const picked = firstQuestion ? pool[0] : pool[pool.length - 1];
  const lead = firstQuestion ? '처음 함께한 추억' : '가장 최근 추억';
  return `${lead} — ${formatDate(picked.date)} ${picked.label}${picked.detail ? `\n(${picked.detail})` : ''}\n지금까지 ${timeline.length}개의 추억을 기억하고 있어요 🌱`;
}

export function getCelebrations(moyo: Moyo, today: string): string[] {
  const messages: string[] = [];

  for (const birthday of moyo.birthdays) {
    if (sameMonthDay(birthday.date, today)) {
      messages.push(`오늘은 ${birthday.name}님의 생일이에요.`);
    }
  }

  const roomAge = fullYearsBetween(moyo.createdAt, today);
  if (roomAge > 0 && sameMonthDay(moyo.createdAt, today)) {
    messages.push(`이 단톡방이 만들어진 지 ${roomAge}주년이에요.`);
  }

  for (const memory of moyo.memories.filter((memory) => memory.type !== 'birthday')) {
    const years = fullYearsBetween(memory.date, today);
    if (years > 0 && sameMonthDay(memory.date, today)) {
      messages.push(`${memory.title} ${years}주년이에요. 모요가 그날의 추억을 기억하고 있어요.`);
    }
  }

  return messages;
}

export function equipDecoration(moyo: Moyo, decoration: Decoration): Moyo {
  if (!allowedDecorations.includes(decoration)) {
    throw new Error('MVP decoration only');
  }

  return {
    ...moyo,
    equippedDecoration: decoration
  };
}

export function talkToMoyo(moyo: Moyo, input: MoyoChatInput): MoyoChatResult {
  const cleanText = normalizeMoyoCall(input.userText);
  const startedExperience = moyo.experience;
  const withChatExperience = gainExperience(moyo, 'chat');

  // 2단계 삭제: 직전에 삭제 확인을 물어본 상태라면, 이 메시지를 '예/아니오'로 해석한다.
  if (input.pendingForget) {
    const decision = forgetDecision(cleanText);
    if (decision === 'yes') {
      return buildChatResult(startedExperience, forgetMoyoMemories(withChatExperience), 'forget_memory', moyoBubble(forgetAck()), undefined, false);
    }
    if (decision === 'no') {
      return buildChatResult(startedExperience, withChatExperience, 'forget_memory', moyoBubble('네, 안 지울게요! 기억은 그대로 둘게요 🌱'), undefined, false);
    }
    // 모호하면 평소대로 처리하고 삭제 대기는 해제(서버가 result.pendingForget로 판단).
  }

  const muteSetting = detectNudgeMuteIntent(input.userText);
  if (muteSetting !== null) {
    return buildChatResult(
      startedExperience,
      withChatExperience,
      'nudge_setting',
      moyoBubble(muteSetting
        ? '응, 조용히 있을게요.\n필요하면 "모요야 수다 켜"라고 불러줘요.'
        : '좋아요! 다시 옆에서 살뜰히 챙겨줄게요.')
    );
  }

  // LLM 의도파서가 분류했으면 그걸 1차로, 없으면 키워드 규칙으로 폴백.
  let intent = input.resolvedIntent ?? detectChatIntent(cleanText);
  // 가드: LLM이 add_wishlist로 분류했어도 "추천 요청"류면(결정론 검출기가 거부) 위시 저장 대신 키워드 라우팅.
  // (예: "강남 맛집 추천해줘"가 위시리스트에 통째로 저장되는 것을 방지)
  if (intent === 'add_wishlist' && !detectAddWishlistText(cleanText.replace(/\s/gu, ''))) {
    intent = detectChatIntent(cleanText);
  }

  if (intent === 'status') {
    return buildChatResult(startedExperience, withChatExperience, 'status', statusBubble(withChatExperience));
  }

  if (intent === 'midpoint_recommendation') {
    const cards = midpointCards();
    const updatedMoyo = gainExperience(withChatExperience, 'place');
    return buildChatResult(startedExperience, updatedMoyo, 'midpoint_recommendation', midpointBubble(cards), cards);
  }

  if (intent === 'place_recommendation' || intent === 'decision_help') {
    const cards = placeCards(cleanText);
    const updatedMoyo = gainExperience(withChatExperience, 'place');
    return buildChatResult(startedExperience, updatedMoyo, intent, placeBubble(cards), cards);
  }

  if (intent === 'travel_itinerary') {
    const updatedMoyo = gainExperience(withChatExperience, 'place');
    return buildChatResult(
      startedExperience,
      updatedMoyo,
      'travel_itinerary',
      moyoBubble('여행 코스는 지역, 기간, 식사/카페/야경을 나눠서 짜볼게요.\nKakao Local 연결 후 실제 장소 링크까지 붙여서 보여줄게요.')
    );
  }

  if (intent === 'customization') {
    const customLook = customLookFromText(cleanText);
    const updatedMoyo = gainExperience({ ...withChatExperience, customLook }, 'customize');
    return buildChatResult(startedExperience, updatedMoyo, 'customization', customizationBubble(customLook));
  }

  if (intent === 'birthday') {
    const birthday = birthdayFromText(cleanText, input.today);
    const updatedMoyo = addBirthday(withChatExperience, birthday);
    return buildChatResult(
      startedExperience,
      updatedMoyo,
      'birthday',
      moyoBubble(`오늘은 ${birthday.name}님의 생일이에요.\n모요가 기억하고 있었어요.\n\n${birthday.name}님, 오늘 맛있는 거 많이 먹고 좋은 하루 보내요!\n이 추억은 모요가 조심히 저장해둘게요.`)
    );
  }

  if (intent === 'care') {
    const action = careActionFromText(cleanText);
    const result = performCareAction(withChatExperience, action, input.today);
    return buildChatResult(
      startedExperience,
      result.moyo,
      'care',
      moyoBubble(`${careActionLabel(action)} 완료!\n${careEffectText(action)}\n${result.allowed ? '모요가 더 포근해졌어요.' : '오늘은 이미 했지만, 불러줘서 기뻐요.'}`)
    );
  }

  if (intent === 'best_meeting') {
    return buildChatResult(startedExperience, withChatExperience, 'best_meeting', moyoBubble(summarizeBestMeeting(withChatExperience)));
  }

  if (intent === 'show_memory') {
    return buildChatResult(startedExperience, withChatExperience, 'show_memory', moyoBubble(summarizeWhatMoyoRemembers(withChatExperience)));
  }

  if (intent === 'forget_memory') {
    if (detectForgetLast(cleanText.replace(/\s/gu, ''))) {
      const { moyo: trimmed, removed } = forgetLastVisit(withChatExperience);
      return buildChatResult(
        startedExperience,
        trimmed,
        'forget_memory',
        moyoBubble(removed ? `방금 기억한 '${removed}'은 잊었어요 🧹 나머지는 그대로 둘게요.` : '방금 기억한 장소가 없어요. 지울 게 없네요 🌱'),
        undefined,
        false
      );
    }
    if (!hasRememberedData(withChatExperience)) {
      return buildChatResult(startedExperience, withChatExperience, 'forget_memory', moyoBubble('지울 기억이 아직 없어요 🌱 (모요는 알려준 것만 기억해요.)'), undefined, false);
    }
    return buildChatResult(startedExperience, withChatExperience, 'forget_memory', moyoBubble(forgetConfirmPrompt(withChatExperience)), undefined, true);
  }

  if (intent === 'submit_availability') {
    const parsed = parseAvailability(cleanText, input.today);
    const member = input.sender ?? '나';
    const updatedMoyo = gainExperience(recordAvailability(withChatExperience, member, parsed), 'event');
    return buildChatResult(startedExperience, updatedMoyo, 'submit_availability', moyoBubble(availabilityAck(member, parsed)));
  }

  if (intent === 'confirm_place') {
    const cards = input.previousCards ?? [];
    if (cards.length === 0) {
      return buildChatResult(
        startedExperience,
        withChatExperience,
        'confirm_place',
        moyoBubble('아직 고를 추천이 없어요. 먼저 "강남 맛집 추천"처럼 불러주면 골라드릴게요!')
      );
    }
    const chosen = cards[chosenCardIndex(cleanText, cards.length)];
    const area = input.previousPlaceQuery?.detectedLocation;
    const category = input.previousPlaceQuery?.categoryLabel ?? leafCategoryFromCardMeta(chosen.meta);
    const visit: PlaceMemory = {
      id: `visit-${chosen.title.replace(/\s/gu, '')}-${input.today}`,
      name: chosen.title,
      area: area && !area.includes('중간') ? area : undefined,
      category,
      date: input.today
    };
    const updatedMoyo = gainExperience(rememberPlaceVisit(withChatExperience, visit), 'event');
    return buildChatResult(
      startedExperience,
      updatedMoyo,
      'confirm_place',
      moyoBubble(`좋아요! ${chosen.title}(으)로 정했어요 ✅\n추억으로 저장해뒀어요 — 다음에 ${area ?? '그 근처'} 갈 때 참고해서 골라줄게요.\n추억이 +1 쌓여서 모요가 자랐어요 🌱`)
    );
  }

  if (intent === 'remember_preference') {
    const preference = parseMemberPreference(cleanText);
    if (!preference) {
      return buildChatResult(
        startedExperience,
        withChatExperience,
        'remember_preference',
        moyoBubble('누구의 어떤 취향인지 한 번 더 알려줄래요?\n예: "모요야 지현이는 조용한 카페 좋아해"')
      );
    }
    const updatedMoyo = rememberMemberPreference(withChatExperience, preference);
    return buildChatResult(
      startedExperience,
      updatedMoyo,
      'remember_preference',
      moyoBubble(`📝 ${preference.member}님 취향(${preference.tags.join(', ')}) 기억했어요.\n다음에 다 같이 갈 곳 고를 때, 아무도 소외되지 않게 균형 맞춰서 추천할게요.`)
    );
  }

  if (intent === 'caretaker_ranking') {
    return buildChatResult(startedExperience, withChatExperience, 'caretaker_ranking', moyoBubble(summarizeCaretakerRanking(withChatExperience)));
  }

  if (intent === 'memory_map') {
    return buildChatResult(startedExperience, withChatExperience, 'memory_map', moyoBubble(summarizeMemoryMap(withChatExperience)));
  }

  if (intent === 'group_analysis') {
    return buildChatResult(startedExperience, withChatExperience, 'group_analysis', moyoBubble(formatGroupAnalysis(analyzeGroupProfile(withChatExperience))));
  }

  if (intent === 'show_wishlist') {
    return buildChatResult(startedExperience, withChatExperience, 'show_wishlist', moyoBubble(summarizeWishlist(withChatExperience)));
  }

  if (intent === 'add_wishlist') {
    const parsed = parseWishlistPlace(cleanText, input.today, input.sender);
    const cards = input.previousCards ?? [];
    const refersPrevious = /여기|방금|거기|위에|그곳|이곳|\d+\s*번/u.test(cleanText);
    let place = parsed;
    if (parsed.name === WISHLIST_PLACEHOLDER) {
      // 구체 장소를 못 뽑았는데 직전 추천을 가리키면 그 카드를 담는다(confirm_place와 동일 방식).
      if (cards.length > 0 && refersPrevious) {
        const chosen = cards[chosenCardIndex(cleanText, cards.length)];
        place = {
          id: `wish-${chosen.title.replace(/\s/gu, '')}-${input.today}`,
          name: chosen.title,
          area: input.previousPlaceQuery?.detectedLocation,
          addedBy: input.sender,
          date: input.today
        };
      } else {
        // 장소도 없고 직전 추천도 못 가리키면 저장하지 말고 되묻는다(쓰레기 저장 방지).
        return buildChatResult(
          startedExperience,
          withChatExperience,
          'add_wishlist',
          moyoBubble('어디를 담을까요? "다음에 성수 어니언 카페 가보고 싶어"처럼 장소를 알려주거나, 추천 받은 뒤 "여기 위시리스트에 담아둬"라고 해주세요.')
        );
      }
    }
    const updatedMoyo = gainExperience(addWishlistPlace(withChatExperience, place), 'event');
    return buildChatResult(startedExperience, updatedMoyo, 'add_wishlist', moyoBubble(formatWishlistAdded(place)));
  }

  if (intent === 'remember_visit') {
    const visit = parsePlaceVisit(cleanText, input.today);
    const remembered = rememberPlaceVisit(withChatExperience, visit);
    const updatedMoyo = gainExperience(remembered, 'event');
    return buildChatResult(
      startedExperience,
      updatedMoyo,
      'remember_visit',
      moyoBubble(`📍 ${visit.name} 다녀온 거 기억해뒀어요.\n추억이 +1 쌓여서 모요가 더 자랐어요.\n다음에 ${visit.area ?? '그 근처'} 갈 때 참고해서 골라줄게요.`)
    );
  }

  if (intent === 'memory_recall') {
    return buildChatResult(startedExperience, withChatExperience, 'memory_recall', moyoBubble(askMemory(withChatExperience, cleanText)));
  }

  if (intent === 'schedule') {
    const updatedMoyo = gainExperience(withChatExperience, 'event');
    return buildChatResult(
      startedExperience,
      updatedMoyo,
      'schedule',
      scheduleDraftBubble(cleanText, input.participants)
    );
  }

  if (intent === 'smalltalk') {
    const kind = detectSmalltalk(cleanText.replace(/\s/gu, '')) ?? 'help';
    return buildChatResult(startedExperience, withChatExperience, 'smalltalk', moyoBubble(smalltalkReply(kind, withChatExperience)));
  }

  return buildChatResult(
    startedExperience,
    withChatExperience,
    'fallback',
    moyoBubble('부르면 바로 도와줄게요.\n맛집 추천, 중간지점 찾기, 생일 축하, 추억 회상, 밥 주기까지 할 수 있어요.')
  );
}

export function formatDate(date: string): string {
  return date.split('-').join('.');
}

function refreshProgress(moyo: Moyo): Moyo {
  const level = Math.floor(moyo.experience / 100) + 1;
  return {
    ...moyo,
    level,
    stage: stageForLevel(level)
  };
}

function stageForLevel(level: number): MoyoStage {
  if (level >= 30) {
    return '꽃송 모요';
  }
  if (level >= 10) {
    return '뽀송 모요';
  }
  return '새싹 모요';
}

function applyCareDelta(moyo: Moyo, action: CareAction): Moyo {
  if (action === 'feed') {
    return { ...moyo, hunger: clampStat(moyo.hunger + 30) };
  }
  if (action === 'water') {
    return { ...moyo, thirst: clampStat(moyo.thirst + 35) };
  }
  if (action === 'walk') {
    return { ...moyo, happiness: clampStat(moyo.happiness + 20), energy: clampStat(moyo.energy - 10) };
  }
  if (action === 'wash') {
    return { ...moyo, cleanliness: clampStat(moyo.cleanliness + 30) };
  }
  if (action === 'pet') {
    return { ...moyo, happiness: clampStat(moyo.happiness + 15) };
  }
  if (action === 'sleep') {
    return { ...moyo, energy: clampStat(moyo.energy + 50) };
  }
  return { ...moyo, happiness: clampStat(moyo.happiness + 25) };
}

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function roomMoodText(moyo: Moyo): string {
  const needs: string[] = [];
  if (moyo.thirst <= 75) {
    needs.push('목이 말라요');
  }
  if (moyo.hunger <= 80) {
    needs.push('밥도 조금 생각나요');
  }
  if (moyo.cleanliness <= 80) {
    needs.push('새싹이 살짝 흐트러졌어요');
  }
  if (moyo.energy <= 80) {
    needs.push('조금 졸려요');
  }
  if (needs.length === 0) {
    return '아직 포근하지만 같이 놀면 더 좋아요.';
  }
  return needs.join('. ');
}

function fullDaysBetween(start: string, end: string): number {
  const startDate = Date.parse(`${start}T00:00:00Z`);
  const endDate = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startDate) || !Number.isFinite(endDate) || endDate <= startDate) {
    return 0;
  }
  return Math.floor((endDate - startDate) / 86_400_000);
}

function careActionLabel(action: CareAction): string {
  const labels: Record<CareAction, string> = {
    feed: '밥 주기',
    water: '물 주기',
    walk: '산책',
    wash: '씻기기',
    play: '놀아주기',
    pet: '쓰다듬기',
    sleep: '재워주기'
  };
  return labels[action];
}

function normalizeMoyoCall(userText: string): string {
  return userText.trim().replace(/^모요야[,\s]*/u, '').trim();
}

function birthdayMemoryFromBirthday(birthday: Birthday): MemoryEvent {
  return {
    id: `birthday-${birthday.id}`,
    title: `${birthday.name} 생일`,
    date: birthday.date,
    type: 'birthday',
    participants: 1,
    photoCount: 0
  };
}

function detectChatIntent(text: string): ChatIntent {
  const compact = text.replace(/\s/g, '');
  if (detectGroupAnalysisText(compact)) {
    return 'group_analysis';
  }
  // 위시리스트: 조회("위시리스트 보여줘")가 추가보다 먼저, 둘 다 방문/추천보다 먼저.
  if (detectShowWishlistText(compact)) {
    return 'show_wishlist';
  }
  if (detectAddWishlistText(compact)) {
    return 'add_wishlist';
  }
  if (detectMemoryMapText(compact)) {
    return 'memory_map';
  }
  if (detectCaretakerRankingText(compact)) {
    return 'caretaker_ranking';
  }
  if (detectBestMeetingText(compact)) {
    return 'best_meeting';
  }
  if (detectAvailabilityText(compact)) {
    return 'submit_availability';
  }
  if (detectForgetMemoryText(compact)) {
    return 'forget_memory';
  }
  if (detectShowMemoryText(compact)) {
    return 'show_memory';
  }
  if (detectRememberPreferenceText(compact)) {
    return 'remember_preference';
  }
  if (isRememberVisitText(compact)) {
    return 'remember_visit';
  }
  if (includesAny(compact, ['중간', '어디서만나', '만나는게좋'])) {
    return 'midpoint_recommendation';
  }
  if (isMultiLocationPlaceText(compact)) {
    return 'midpoint_recommendation';
  }
  if (isNaturalMultiLocationCafeText(compact)) {
    return 'midpoint_recommendation';
  }
  if (isPlaceSearchText(compact)) {
    return 'place_recommendation';
  }
  if (isSpecificPlaceLookupText(compact)) {
    return 'place_recommendation';
  }
  if (isThemeExplorationText(compact)) {
    return 'place_recommendation';
  }
  if (isTravelItineraryText(compact)) {
    return 'travel_itinerary';
  }
  if (isCustomizationText(compact)) {
    return 'customization';
  }
  if (isBirthdayPlaceSearchText(compact)) {
    return 'place_recommendation';
  }
  if (isBirthdayText(compact)) {
    return 'birthday';
  }
  if (isGroupMeetupText(compact)) {
    return 'schedule';
  }
  if (isDirectCareText(compact)) {
    return 'care';
  }
  if (isMealPlaceSearchText(compact)) {
    return 'place_recommendation';
  }
  if (includesAny(compact, placeCategoryKeywords())
    || isNaturalCafePlaceText(compact)) {
    return 'place_recommendation';
  }
  if (isDirectCareText(compact)) {
    return 'care';
  }
  if (includesAny(compact, ['첫여행', '기억나', '언제였어', '추억'])) {
    return 'memory_recall';
  }
  if (includesAny(compact, ['기분', '상태', '레벨', '배고'])) {
    return 'status';
  }
  if (includesAny(compact, ['일정', '약속', '회식', 'MT', '여행'])) {
    return 'schedule';
  }
  if (includesAny(compact, ['뭐먹을까', '뭐먹지', '먹을지', '어디갈지', '골라줘', '메뉴골라', '메뉴추천', '뭐시켜'])) {
    return 'decision_help';
  }
  if (isConfirmPlaceText(compact)) {
    return 'confirm_place';
  }
  if (detectSmalltalk(compact)) {
    return 'smalltalk';
  }
  return 'fallback';
}

function isConfirmPlaceText(compactText: string): boolean {
  return includesAny(compactText, [
    '거기로하자', '거기로정', '거기로결정', '거기로할', '거기가자', '거기예약', '거기로갈',
    '그걸로하자', '그곳으로', '그걸로할', '그걸로정',
    '정하자', '결정했', '거기저장', '그곳저장', '방금거저장', '방금추천저장', '방금추천한거저장', '추억으로저장', '저장해줘'
  ]) || /[1-9]번으로|[1-9]번저장|첫번째로|두번째로|세번째로|첫번째저장/u.test(compactText);
}

function chosenCardIndex(cleanText: string, count: number): number {
  const compact = cleanText.replace(/\s/gu, '');
  const numbered = compact.match(/([1-9])번/u);
  if (numbered) {
    return Math.min(Number(numbered[1]) - 1, count - 1);
  }
  if (compact.includes('두번째') || compact.includes('2번')) {
    return Math.min(1, count - 1);
  }
  if (compact.includes('세번째') || compact.includes('3번')) {
    return Math.min(2, count - 1);
  }
  return 0;
}

function leafCategoryFromCardMeta(meta?: string): string | undefined {
  if (!meta) {
    return undefined;
  }
  if (meta.includes('카페')) {
    return '카페';
  }
  if (meta.includes('음식점')) {
    return '맛집';
  }
  const leaf = meta.split('>').pop()?.trim();
  return leaf && leaf.length > 0 && leaf.length <= 8 ? leaf : undefined;
}

function isRememberVisitText(compactText: string): boolean {
  if (includesAny(compactText, ['추천', '찾아', '갈만한', '갈만', '어디갈', '알려줘', '어디서만나', '코스'])) {
    return false;
  }
  return detectRememberVisitText(compactText);
}

function isSpecificPlaceLookupText(compactText: string): boolean {
  return includesAny(compactText, ['어디있', '어디야', '어딨', '어딘지', '어디임', '위치가', '위치알려', '어디지']);
}

function isThemeExplorationText(compactText: string): boolean {
  return includesAny(compactText, ['데이트', '자전거', '라이딩', '따릉이', '둘레길', '산책코스', '걷기좋', '회식장소', '워크샵장소']);
}

function isGroupMeetupText(compactText: string): boolean {
  if (isGroupEventPlaceSearchText(compactText)) {
    return false;
  }

  if (includesAny(compactText, ['일정', '약속', '회식', 'MT'])) {
    return true;
  }

  const hasNamedTimeCue = includesAny(compactText, [
    '오늘',
    '내일',
    '모레',
    '이번주',
    '다음주',
    '월요일',
    '화요일',
    '수요일',
    '목요일',
    '금요일',
    '토요일',
    '일요일',
    '오전',
    '점심',
    '오후',
    '저녁',
    '밤'
  ]);
  const hasClockTimeCue = /(?:오전|오후|저녁|밤)?[0-9]{1,2}시/u.test(compactText);
  const hasTimeCue = hasNamedTimeCue || hasClockTimeCue;
  const hasMeetupCue = includesAny(compactText, [
    '만나',
    '보자',
    '먹자',
    '밥먹',
    '놀러',
    '가자'
  ]);

  return hasTimeCue && hasMeetupCue;
}

function isMultiLocationPlaceText(compactText: string): boolean {
  const stationMentions = compactText.match(/[가-힣A-Za-z0-9]+?역/gu) ?? [];
  const hasPlaceCategory = includesAny(compactText, [...placeCategoryKeywords(), '추천']);

  return stationMentions.length >= 2 && hasPlaceCategory;
}

function isNaturalMultiLocationCafeText(compactText: string): boolean {
  if (!isNaturalCafePlaceText(compactText)) {
    return false;
  }

  const knownAreaAliases = ['별내', '망우', '회기', '정자', '강남', '홍대', '동대문', '판교', '성수', '합정'];
  const mentionedAreaCount = knownAreaAliases.filter((area) => compactText.includes(area)).length;
  return mentionedAreaCount >= 2;
}

function isNaturalCafePlaceText(compactText: string): boolean {
  const hasCafeUseCue = includesAny(compactText, ['노트북', '콘센트', '조용', '공부', '작업', '대화', '수다']);
  const hasPlaceNeedCue = includesAny(compactText, ['데없나', '곳없나', '장소없나', '자리있', '펼데', '앉을데']);
  return hasCafeUseCue && hasPlaceNeedCue;
}

function isBirthdayPlaceSearchText(compactText: string): boolean {
  const hasBirthdayCue = includesAny(compactText, ['생일', '축하']);
  const hasPlaceCue = includesAny(compactText, ['케이크', '빵집', '베이커리', '디저트', '꽃집', '선물', '식당', '레스토랑', '파티룸', '장소', '한식집', '밥집']);
  const hasSearchCue = includesAny(compactText, ['찾아', '추천', '살만한', '사갈', '근처', '주변']);
  return hasBirthdayCue && hasPlaceCue && hasSearchCue;
}

function isBirthdayText(compactText: string): boolean {
  return compactText.includes('생일') || compactText.includes('생일축하');
}

function isMealPlaceSearchText(compactText: string): boolean {
  if (hasDirectCarePattern(compactText)) {
    return false;
  }

  const hasMealCue = includesAny(compactText, ['밥', '식사', '점심', '저녁', '한식', '일식', '중식', '양식']);
  const hasSearchCue = includesAny(compactText, ['근처', '주변', '인근', '부근', '찾아', '추천', '동선', '후기좋', '갈만한']);
  return hasMealCue && hasSearchCue;
}

function isDirectCareText(compactText: string): boolean {
  if (isGroupMeetupText(compactText)) {
    return false;
  }

  return hasDirectCarePattern(compactText);
}

function hasDirectCarePattern(compactText: string): boolean {
  return includesAny(compactText, [
    '밥줘',
    '밥주',
    '밥먹자',
    '밥먹어',
    '밥먹이',
    '먹이',
    '물줘',
    '물주',
    '물먹자',
    '물먹여',
    '물마시',
    '산책추천',
    '산책가',
    '산책갈',
    '산책하자',
    '산책시켜',
    '쓰다듬',
    '자자',
    '재워',
    '씻겨',
    '씻기',
    '씻자',
    '씻을',
    '목욕',
    '놀아주'
  ]);
}

function isTravelItineraryText(compactText: string): boolean {
  if (isPlaceSearchText(compactText)) {
    return false;
  }

  return includesAny(compactText, ['여행코스', '코스짜', '코스추천', '당일여행', '1박2일', '2박3일', '박일'])
    || /[0-9]+박[0-9]+일/u.test(compactText);
}

function isCustomizationText(compactText: string): boolean {
  if (isPlaceSearchText(compactText)) {
    return false;
  }

  return includesAny(compactText, [
    '꾸며',
    '커스터마이징',
    '스타일',
    '입혀',
    '안경',
    '선글라스',
    '후드',
    '후드티',
    '옷',
    '목도리',
    '망토'
  ]);
}

function isPlaceSearchText(compactText: string): boolean {
  return isBirthdayPlaceSearchText(compactText)
    || isMealPlaceSearchText(compactText)
    || isGroupEventPlaceSearchText(compactText)
    || includesAny(compactText, placeCategoryKeywords())
    || isNaturalCafePlaceText(compactText);
}

function isGroupEventPlaceSearchText(compactText: string): boolean {
  const hasGroupEventCue = includesAny(compactText, ['회식', 'MT', '생일파티', '합격축하']);
  const hasPlaceCue = includesAny(compactText, ['장소', '식당', '맛집', '카페', '술집', '고기집', '횟집', '단체석', '룸', '숙소', '펜션']);
  const hasSearchCue = includesAny(compactText, ['추천', '찾아', '근처', '주변', '살만한', '좋은']);
  return hasGroupEventCue && hasPlaceCue && hasSearchCue;
}

function placeCategoryKeywords(): string[] {
  return [
    '맛집',
    '카페',
    '벚꽃',
    '꽃구경',
    '봄꽃',
    '핫플',
    '핫플레이스',
    '관광지',
    '관광',
    '명소',
    '가볼만한',
    '나들이',
    '구경장소',
    '빵집',
    '베이커리',
    '디저트',
    '케이크',
    '소금빵',
    '갈만한',
    '주차장',
    '주차',
    '병원',
    '의원',
    '건물',
    '빌딩',
    '영화관',
    '극장',
    '술집',
    '맥주',
    '호프',
    '펍',
    '와인바',
    '이자카야',
    '꽃집',
    '꽃다발',
    '약국',
    '편의점',
    '마트',
    '공원',
    '산책할',
    '산책로',
    '산책길',
    '전시',
    '전시회',
    '미술관',
    '박물관',
    '갤러리',
    '회식장소',
    '회식장',
    '단체석',
    '노래방',
    '볼링장',
    '방탈출',
    '회의실',
    '세미나실',
    '모임공간',
    '공간대여',
    '스터디룸',
    '파티룸',
    '선물',
    '선물샵',
    '소품샵',
    '안경점',
    '매장',
    '쇼핑몰'
  ];
}

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

function buildChatResult(startedExperience: number, updatedMoyo: Moyo, intent: ChatIntent, bubbleText: string, cards?: MoyoChatCard[], pendingForget?: boolean): MoyoChatResult {
  return {
    intent,
    bubbleText,
    xpDelta: updatedMoyo.experience - startedExperience,
    updatedMoyo,
    cards,
    pendingForget
  };
}

function moyoBubble(text: string): string {
  return `MOYO\n"${text}"`;
}

function statusBubble(moyo: Moyo): string {
  return moyoBubble(
    `지금은 ${moyo.stage}, Lv ${moyo.level}이에요.\n배고픔 ${moyo.hunger}, 목마름 ${moyo.thirst}, 행복도 ${moyo.happiness}, 에너지 ${moyo.energy}예요.`
  );
}

function placeBubble(cards: MoyoChatCard[]): string {
  return moyoBubble(
    `말랑하게 고른 추천 장소예요.\n\n추천 장소\n${cards.map((card, index) => `${index + 1}. ${card.title} - ${card.subtitle}`).join('\n')}`
  );
}

function midpointBubble(cards: MoyoChatCard[]): string {
  return moyoBubble(
    `합정 근처가 말랑하게 좋아 보여요.\n강남과 홍대 사이에서 이동 부담이 적은 편이에요.\n\n추천 장소\n${cards.map((card, index) => `${index + 1}. ${card.title} - ${card.subtitle}`).join('\n')}`
  );
}

function scheduleDraftBubble(text: string, participants: string[] = []): string {
  const timeLabel = detectScheduleTimeLabel(text);
  const placeLabel = detectSchedulePlaceLabel(text);
  const activityLabel = detectScheduleActivityLabel(text);
  const participantLabel = participants.length > 0 ? participants.join(', ') : '단톡방 멤버';
  const nextActionPlace = placeLabel === '장소 미정' ? '만날 곳' : placeLabel;

  return moyoBubble(
    `약속 초안\n- 시간: ${timeLabel}\n- 장소: ${placeLabel}\n- 할 일: ${activityLabel}\n- 참석자: ${participantLabel}\n\n아직 미정\n- 정확한 시작 시간\n- 영화관/맛집 후보\n- 참석 가능 인원\n\n투표 문안\n"${timeLabel}에 ${placeLabel}에서 ${activityLabel} 괜찮아요?"\n\n다음 행동\n모요야 ${nextActionPlace} 근처 영화관이랑 맛집 후보도 같이 찾아줘`
  );
}

function detectScheduleTimeLabel(text: string): string {
  const compact = text.replace(/\s/g, '');
  const weekday = ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일']
    .find((day) => compact.includes(day));
  const day = weekday
    ?? (compact.includes('오늘') ? '오늘'
      : compact.includes('내일') ? '내일'
      : compact.includes('모레') ? '모레'
      : compact.includes('이번주') ? '이번 주'
      : compact.includes('다음주') ? '다음 주'
      : undefined);
  const time = ['오전', '점심', '오후', '저녁', '밤'].find((item) => compact.includes(item));
  const exactTime = compact.match(/(\d{1,2})시/u)?.[1];

  return [day, exactTime ? `${exactTime}시` : time].filter(Boolean).join(' ') || '시간 미정';
}

function detectSchedulePlaceLabel(text: string): string {
  const placeMatch = text.match(/([가-힣A-Za-z0-9]+(?:역|동|구|시|광역시|해수욕장|공원|극장|영화관|카페|식당))에서/u);
  return placeMatch?.[1] ?? '장소 미정';
}

function detectScheduleActivityLabel(text: string): string {
  const compact = text.replace(/\s/g, '');
  const activities: string[] = [];
  if (includesAny(compact, ['영화', '극장', '시네마'])) {
    activities.push('영화 보기');
  }
  if (includesAny(compact, ['밥먹', '먹자', '맛집', '식당'])) {
    activities.push('밥 먹기');
  }
  if (includesAny(compact, ['카페', '커피'])) {
    activities.push('카페 가기');
  }
  if (includesAny(compact, ['산책', '걷자'])) {
    activities.push('산책하기');
  }
  return activities.length > 0 ? activities.join(' + ') : '할 일 미정';
}

function placeCards(text: string): MoyoChatCard[] {
  if (text.includes('카페')) {
    return [
      { title: '홍대 포근카페', subtitle: '조용한 대화용 카페', meta: 'Kakao Local 후보' },
      { title: '연남 말랑라운지', subtitle: '디저트와 단체 좌석', meta: 'Kakao Local 후보' },
      { title: '합정 새싹커피', subtitle: '역에서 가까운 만남 장소', meta: 'Kakao Local 후보' }
    ];
  }

  return [
    { title: '강남역 말랑식당', subtitle: '단톡방 모임용 한식 맛집', meta: 'Kakao Local 후보' },
    { title: '역삼 포근분식', subtitle: '가볍게 만나기 좋은 곳', meta: 'Kakao Local 후보' },
    { title: '신논현 새싹키친', subtitle: '대화하기 좋은 저녁 장소', meta: 'Kakao Local 후보' }
  ];
}

function midpointCards(): MoyoChatCard[] {
  return [
    { title: '합정 말랑식당', subtitle: '강남-홍대 중간 후보', meta: '이동시간 편차 낮음' },
    { title: '상수 포근카페', subtitle: '조용한 대화 후보', meta: '대중교통 접근 좋음' },
    { title: '당산 새싹라운지', subtitle: '인원 많은 모임 후보', meta: 'Kakao Mobility 비교 후보' }
  ];
}

function customLookFromText(text: string): MoyoCustomLook {
  const compact = text.replace(/\s/g, '');
  const candidates = [
    { keyword: '선글라스', label: '선글라스' },
    { keyword: '안경', label: '안경' },
    { keyword: '후드티', label: '후드티' },
    { keyword: '후드', label: '후드티' },
    { keyword: '리본', label: '리본' },
    { keyword: '모자', label: '모자' },
    { keyword: '꽃', label: '꽃' },
    { keyword: '목도리', label: '목도리' },
    { keyword: '망토', label: '망토' },
    { keyword: '옷', label: '옷' }
  ];
  const items = [...new Set(candidates
    .filter((candidate) => compact.includes(candidate.keyword))
    .map((candidate) => candidate.label))];
  const resolvedItems = items.length > 0 ? items : ['사용자 요청 스타일'];
  const theme = `${resolvedItems.join(', ')} MOYO`;

  return {
    items: resolvedItems,
    theme,
    imagePrompt: `MOYO, a soft round light green and cream unidentified cute digital creature with two sprouts on its head, not an animal and not a human, customized with ${resolvedItems.join(', ')}. Keep the same MOYO character silhouette, fluffy texture, warm KakaoTalk sticker mood.`
  };
}

function customizationBubble(customLook: MoyoCustomLook): string {
  return moyoBubble(
    `커스터마이징 시안\n아이템: ${customLook.items.join(', ')}\n말랑한 MOYO 원형은 유지하고, 요청한 스타일만 얹어서 보여줄게요.\n이미지 생성 프롬프트도 준비했어요.`
  );
}

function birthdayFromText(text: string, today: string): Birthday {
  const nameMatch = text.match(/([가-힣A-Za-z0-9]+)\s*생일/u);
  const dateMatch = text.match(/(\d{1,2})월\s*(\d{1,2})일/u);
  const year = today.slice(0, 4);
  const month = dateMatch ? dateMatch[1].padStart(2, '0') : today.slice(5, 7);
  const day = dateMatch ? dateMatch[2].padStart(2, '0') : today.slice(8, 10);
  const name = nameMatch?.[1] ?? '친구';
  return {
    id: `${name}-${month}-${day}`,
    name,
    date: `${year}-${month}-${day}`
  };
}

function careActionFromText(text: string): CareAction {
  if (text.includes('물')) {
    return 'water';
  }
  if (text.includes('산책')) {
    return 'walk';
  }
  if (text.includes('쓰다듬')) {
    return 'pet';
  }
  if (text.includes('자자') || text.includes('재워')) {
    return 'sleep';
  }
  if (text.includes('씻')) {
    return 'wash';
  }
  return 'feed';
}

function careEffectText(action: CareAction): string {
  const effects: Record<CareAction, string> = {
    feed: '배고픔이 회복됐어요.',
    water: '목마름이 회복됐어요.',
    walk: '행복도가 올라갔어요.',
    wash: '청결도가 올라갔어요.',
    play: '행복도가 크게 올라갔어요.',
    pet: '행복도가 포근하게 올라갔어요.',
    sleep: '에너지가 회복됐어요.'
  };
  return effects[action];
}

export function sameMonthDay(left: string, right: string): boolean {
  return left.slice(5) === right.slice(5);
}

export function fullYearsBetween(start: string, end: string): number {
  return Number(end.slice(0, 4)) - Number(start.slice(0, 4));
}
