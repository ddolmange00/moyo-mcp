import { describe, expect, it } from 'vitest';
import { addBirthday, createMoyo, talkToMoyo, type Moyo } from './moyo';
import { detectNudgeMuteIntent, selectMoyoNudge, setMoyoNudgeMuted } from './moyoNudge';

const today = '2026-08-12';

function freshMoyo(): Moyo {
  return createMoyo('room-1', '2026-08-01');
}

describe('selectMoyoNudge', () => {
  it('stays silent on an uneventful repeat call (only ambient on first call)', () => {
    const first = selectMoyoNudge(freshMoyo(), today);
    expect(first.line).toContain('🌱');

    const second = selectMoyoNudge(first.moyo, today);
    expect(second.line).toBeNull();
  });

  it('prioritizes a birthday over the ambient first-call line', () => {
    const moyo = addBirthday(freshMoyo(), { id: 'minsu', name: '민수', date: today });
    const result = selectMoyoNudge(moyo, today);
    expect(result.line).toContain('민수');
    expect(result.line).toContain('🎂');
  });

  it('caps the same birthday to once per day', () => {
    const moyo = addBirthday(freshMoyo(), { id: 'minsu', name: '민수', date: today });
    const first = selectMoyoNudge(moyo, today);
    expect(first.line).toContain('생일');

    const second = selectMoyoNudge(first.moyo, today);
    expect(second.line).toBeNull();
  });

  it('edge-triggers a care nudge only when a stat first crosses the threshold', () => {
    const hungry: Moyo = { ...freshMoyo(), hunger: 20, nudgeState: { lastNudgeDates: {}, lowStatKeys: [], lastSeenDate: today } };

    const first = selectMoyoNudge(hungry, today);
    expect(first.line).toContain('배고');

    // still hungry, but already flagged → no repeat nag
    const second = selectMoyoNudge(first.moyo, today);
    expect(second.line).toBeNull();
  });

  it('re-arms the care nudge after the stat recovers and drops again', () => {
    const hungry: Moyo = { ...freshMoyo(), hunger: 20, nudgeState: { lastNudgeDates: {}, lowStatKeys: [], lastSeenDate: today } };
    const flagged = selectMoyoNudge(hungry, today).moyo;

    const recovered = selectMoyoNudge({ ...flagged, hunger: 90 }, today);
    expect(recovered.line).toBeNull();

    const dropsAgain = selectMoyoNudge({ ...recovered.moyo, hunger: 15 }, today);
    expect(dropsAgain.line).toContain('배고');
  });

  it('announces a level up once, then goes quiet', () => {
    const seeded: Moyo = { ...freshMoyo(), nudgeState: { lastNudgeDates: {}, lowStatKeys: [], lastSeenDate: today, lastSeenLevel: 1 } };
    const grown: Moyo = { ...seeded, level: 2, stage: '뽀송 모요' };

    const first = selectMoyoNudge(grown, today);
    expect(first.line).toContain('자랐어요');

    const second = selectMoyoNudge(first.moyo, today);
    expect(second.line).toBeNull();
  });

  it('emits nothing when muted but keeps advancing bookkeeping', () => {
    const muted = setMoyoNudgeMuted(addBirthday(freshMoyo(), { id: 'a', name: '지현', date: today }), true);
    const result = selectMoyoNudge(muted, today);

    expect(result.line).toBeNull();
    expect(result.moyo.nudgeState?.lastSeenDate).toBe(today);
  });

  it('does not append the same stale level-up forever across days', () => {
    const grown: Moyo = { ...freshMoyo(), level: 3, stage: '뽀송 모요', nudgeState: { lastNudgeDates: {}, lowStatKeys: [], lastSeenLevel: 3, lastSeenDate: '2026-08-11' } };
    // level unchanged since last seen → no evolution nudge (ambient may appear as first call of the new day)
    const result = selectMoyoNudge(grown, today);
    expect(result.line).not.toContain('자랐어요');
  });
});

describe('detectNudgeMuteIntent', () => {
  it('detects mute and unmute phrases', () => {
    expect(detectNudgeMuteIntent('모요야 조용히')).toBe(true);
    expect(detectNudgeMuteIntent('모요야 알림 그만')).toBe(true);
    expect(detectNudgeMuteIntent('모요야 수다 켜')).toBe(false);
    expect(detectNudgeMuteIntent('모요야 강남 맛집 추천해줘')).toBeNull();
  });

  it('does NOT mute a normal request that merely contains 조용 (regression)', () => {
    expect(detectNudgeMuteIntent('모요야 성수 조용한 카페 추천해줘')).toBeNull();
  });
});

describe('mute command routing', () => {
  it('routes an explicit mute command to nudge_setting with an acknowledgement', () => {
    const result = talkToMoyo(createMoyo('r', '2026-08-01'), { roomId: 'r', userText: '모요야 조용히', today });
    expect(result.intent).toBe('nudge_setting');
    expect(result.bubbleText).toContain('조용히 있을게요');
  });

  it('keeps a 조용한 카페 request as a place recommendation, not a mute', () => {
    const result = talkToMoyo(createMoyo('r', '2026-08-01'), { roomId: 'r', userText: '모요야 성수 조용한 카페 추천해줘', today });
    expect(result.intent).toBe('place_recommendation');
  });

  it('suggests a reunion when the group has not visited anywhere in 3+ weeks', () => {
    const moyo: Moyo = {
      ...freshMoyo(),
      placeMemories: [{ id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-07-01' }]
    };
    // today=2026-08-12 → 마지막 방문(7/1)에서 42일 경과 → 관계 케어 제안.
    const result = selectMoyoNudge(moyo, today);
    expect(result.line).toContain('함께 다녀온 지');
    expect(result.line).toContain('성수');
  });

  it('does NOT nudge a reunion when a visit is recent', () => {
    const moyo: Moyo = {
      ...freshMoyo(),
      placeMemories: [{ id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-08-10' }]
    };
    const result = selectMoyoNudge(moyo, today);
    expect(result.line ?? '').not.toContain('함께 다녀온 지');
  });

  it('does not repeat the reunion nudge within the 14-day cooldown', () => {
    const moyo: Moyo = {
      ...freshMoyo(),
      placeMemories: [{ id: 'v1', name: '어니언', area: '성수', category: '카페', date: '2026-07-01' }]
    };
    // 1일차: 발동 + 쿨다운 날짜 기록.
    const day1 = selectMoyoNudge(moyo, '2026-08-12');
    expect(day1.line).toContain('함께 다녀온 지');
    // 3일 뒤(쿨다운 내) 첫 호출: 재발동 안 함.
    const day2 = selectMoyoNudge(day1.moyo, '2026-08-15');
    expect(day2.line ?? '').not.toContain('함께 다녀온 지');
  });
});
