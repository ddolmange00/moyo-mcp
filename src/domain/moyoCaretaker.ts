import { type ChatIntent, type Moyo } from './moyo.js';

/**
 * 집사 기여 랭킹. 단톡방에서 누가 모요를 많이 부르고 돌봤는지 사람 단위로 집계한다.
 * 본선(이용자 투표) 호출 유도 장치 — "이번 주 집사 1위" 경쟁심을 자극한다.
 * 발신자 식별(sender)이 있을 때만 집계되며, 없으면 조용히 건너뛴다.
 */
export function recordCaretakerContribution(
  moyo: Moyo,
  sender: string | undefined,
  intent: ChatIntent,
  xpDelta: number,
  today: string
): Moyo {
  const name = sender?.trim();
  if (!name) {
    return moyo;
  }

  const caretakers = { ...(moyo.caretakers ?? {}) };
  const prev = caretakers[name] ?? { name, calls: 0, cares: 0, xp: 0, lastSeen: today };
  caretakers[name] = {
    name,
    calls: prev.calls + 1,
    cares: prev.cares + (intent === 'care' ? 1 : 0),
    xp: prev.xp + Math.max(0, xpDelta),
    lastSeen: today
  };
  return { ...moyo, caretakers };
}

const rankingCues = [
  '집사랭킹', '집사순위', '집사누구', '집사왕', '집사목록', '집사기록', '집사가누구',
  '누가제일많이', '누가많이돌', '누가많이불', '누가제일많', '기여순위', '돌봄순위', '랭킹보여', '랭킹알려'
];

/** "모요야 집사 랭킹" / "누가 제일 많이 돌봤어?"류 의도. */
export function detectCaretakerRankingText(compactText: string): boolean {
  return rankingCues.some((cue) => compactText.includes(cue));
}

/** 집사 랭킹 요약. 기여(XP) 순으로 상위 5명. */
export function summarizeCaretakerRanking(moyo: Moyo): string {
  const caretakers = Object.values(moyo.caretakers ?? {});
  if (caretakers.length === 0) {
    return '아직 집사 기록이 없어요.\n모요를 불러주거나 돌봐주면 집사 랭킹이 쌓여요! 단톡방에서 모요를 부른 사람 기준으로 집계돼요.';
  }

  const ranked = [...caretakers]
    .sort((left, right) => right.xp - left.xp || right.calls - left.calls || left.name.localeCompare(right.name))
    .slice(0, 5);
  const medals = ['🥇', '🥈', '🥉'];
  const lines = ranked.map((caretaker, index) =>
    `${medals[index] ?? `${index + 1}.`} ${caretaker.name} — 호출 ${caretaker.calls}·돌봄 ${caretaker.cares} (${caretaker.xp} XP)`);

  return `🏆 우리 단톡방 모요 집사 랭킹\n${lines.join('\n')}\n\n모요를 부를수록, 돌볼수록 순위가 올라가요.`;
}
