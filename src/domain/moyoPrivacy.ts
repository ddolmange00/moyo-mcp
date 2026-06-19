import { formatDate, type Moyo } from './moyo.js';

const showCues = ['뭐기억', '뭘기억', '기억하고있', '기억하는거', '내기억', '기억보여', '나에대해뭐', '뭐알아', '뭐저장', '뭐알고있', '기억뭐'];
const forgetCues = ['잊어줘', '잊어', '기억지워', '기억삭제', '기억다지', '다잊', '전부잊', '기억리셋', '기억초기화', '싹지워', '기억비워'];

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

/** "모요야 뭐 기억하고 있어?"처럼 저장된 것을 투명하게 보고 싶어하는 의도. */
export function detectShowMemoryText(compactText: string): boolean {
  return includesAny(compactText, showCues);
}

/** "모요야 기억 지워줘"처럼 잊어달라는 의도. */
export function detectForgetMemoryText(compactText: string): boolean {
  return includesAny(compactText, forgetCues);
}

/**
 * 모요가 기억하는 것을 투명하게 보여준다. "감시"가 아니라 "알려준 것만 기억"임을 분명히 한다.
 * 프라이버시 안심 문구로 마무리해 거부감을 줄인다.
 */
export function summarizeWhatMoyoRemembers(moyo: Moyo): string {
  const visits = moyo.placeMemories ?? [];
  const preferences = moyo.memberPreferences ?? [];
  const birthdays = moyo.birthdays ?? [];
  const availabilityMembers = Object.keys(moyo.availability ?? {});

  const lines: string[] = [];
  if (visits.length > 0) {
    const recent = visits.slice(0, 3).map((visit) => visit.name).join(', ');
    lines.push(`· 함께 다녀온 곳 ${visits.length}곳 (최근: ${recent})`);
  }
  if (preferences.length > 0) {
    lines.push(`· 멤버 취향: ${preferences.map((pref) => `${pref.member}(${pref.tags.length}개)`).join(', ')}`);
  }
  if (birthdays.length > 0) {
    lines.push(`· 생일: ${birthdays.map((birthday) => `${birthday.name} ${formatDate(birthday.date).slice(5)}`).join(', ')}`);
  }
  if (availabilityMembers.length > 0) {
    lines.push(`· 약속 가능일: ${availabilityMembers.join('·')}님 답변 받아둠`);
  }

  const body = lines.length > 0
    ? `🌱 제가 기억하는 건 이게 다예요(전부 여러분이 직접 알려준 것):\n${lines.join('\n')}`
    : '아직 기억하는 게 없어요. "우리 어제 성수 갔었어"처럼 알려주면 그때부터만 기억할게요.';

  return `${body}\n\n저는 불러줄 때만 답하고, 단톡방을 몰래 들여다보지 않아요. 언제든 "기억 지워줘"라고 하면 싹 잊을게요. 🧹`;
}

/** 모요가 기억하는 단톡방 정보를 모두 비운다. 펫의 성장(레벨·XP)은 그대로 둔다. */
export function forgetMoyoMemories(moyo: Moyo): Moyo {
  return {
    ...moyo,
    placeMemories: [],
    memberPreferences: [],
    availability: {},
    birthdays: [],
    memories: []
  };
}

export function forgetAck(): string {
  return '🧹 알겠어요, 다 잊었어요. 깨끗하게 비웠어요.\n필요하면 다시 알려주면 그때부터 새로 기억할게요. 저는 늘 여러분이 알려준 것만 기억해요.';
}

/** 삭제 전 잃게 되는 것을 보여주고 한 번 더 확인을 요청한다(실수 방지 2단계). */
export function forgetConfirmPrompt(moyo: Moyo): string {
  const items: string[] = [];
  const visits = moyo.placeMemories?.length ?? 0;
  const preferences = moyo.memberPreferences?.length ?? 0;
  const birthdays = moyo.birthdays?.length ?? 0;
  const availability = Object.keys(moyo.availability ?? {}).length;
  if (visits > 0) {
    items.push(`함께 간 곳 ${visits}곳`);
  }
  if (preferences > 0) {
    items.push(`멤버 취향 ${preferences}개`);
  }
  if (birthdays > 0) {
    items.push(`생일 ${birthdays}개`);
  }
  if (availability > 0) {
    items.push(`약속 가능일 ${availability}명`);
  }
  return `잠깐, 정말 다 지울까요? 🧹\n사라지는 것: ${items.join(', ')}\n실수로 지워지면 안 되니까 한 번 더 확인할게요 — 맞으면 "응 지워줘", 아니면 "아니"라고 해주세요.`;
}

export function hasRememberedData(moyo: Moyo): boolean {
  return (moyo.placeMemories?.length ?? 0) > 0
    || (moyo.memberPreferences?.length ?? 0) > 0
    || (moyo.birthdays?.length ?? 0) > 0
    || Object.keys(moyo.availability ?? {}).length > 0;
}

/** "방금 거/마지막 거"처럼 직전에 기억한 것만 지우려는(가벼운, 비파괴적) 의도. */
export function detectForgetLast(compact: string): boolean {
  return includesAny(compact, ['방금', '마지막', '직전', '방금꺼', '방금거']);
}

/** 가장 최근 방문 기억 한 개만 지운다(확인 불필요, 비파괴적). */
export function forgetLastVisit(moyo: Moyo): { moyo: Moyo; removed?: string } {
  const visits = moyo.placeMemories ?? [];
  if (visits.length === 0) {
    return { moyo };
  }
  const [removed, ...rest] = visits;
  return { moyo: { ...moyo, placeMemories: rest }, removed: removed.name };
}

/** 확인 대기 중 사용자의 응답을 '예/아니오/모호'로 판별한다. */
export function forgetDecision(cleanText: string): 'yes' | 'no' | 'unclear' {
  const compact = cleanText.replace(/\s/gu, '');
  if (includesAny(compact, ['아니', '취소', '싫', '하지마', '놔둬', '됐어', '말고', '그만', '아냐'])) {
    return 'no';
  }
  if (includesAny(compact, ['응', 'ㅇㅇ', '네', '예', '그래', '맞아', '지워', '삭제', '확인', '오케', '콜', '해줘', '부탁', '당연'])) {
    return 'yes';
  }
  return 'unclear';
}
