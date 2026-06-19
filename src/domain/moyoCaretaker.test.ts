import { describe, expect, it } from 'vitest';
import { createMoyo, talkToMoyo, type Moyo } from './moyo';
import { detectCaretakerRankingText, recordCaretakerContribution, summarizeCaretakerRanking } from './moyoCaretaker';

const today = '2026-08-12';

describe('recordCaretakerContribution', () => {
  it('credits calls, care actions, and xp to the sender', () => {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = recordCaretakerContribution(moyo, '지현', 'place_recommendation', 6, today);
    moyo = recordCaretakerContribution(moyo, '지현', 'care', 10, today);

    const zihyun = moyo.caretakers?.['지현'];
    expect(zihyun).toMatchObject({ name: '지현', calls: 2, cares: 1, xp: 16 });
  });

  it('does nothing without a sender', () => {
    const moyo = createMoyo('room-1', '2026-08-01');
    expect(recordCaretakerContribution(moyo, undefined, 'status', 1, today).caretakers).toEqual({});
  });

  it('never credits negative xp', () => {
    const moyo = recordCaretakerContribution(createMoyo('room-1', '2026-08-01'), '민수', 'status', -5, today);
    expect(moyo.caretakers?.['민수'].xp).toBe(0);
  });
});

describe('summarizeCaretakerRanking', () => {
  it('guides when there is no record yet', () => {
    expect(summarizeCaretakerRanking(createMoyo('room-1', '2026-08-01'))).toContain('아직 집사 기록이 없어요');
  });

  it('ranks caretakers by xp with medals', () => {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = recordCaretakerContribution(moyo, '지현', 'care', 30, today);
    moyo = recordCaretakerContribution(moyo, '민수', 'status', 5, today);
    const summary = summarizeCaretakerRanking(moyo);
    expect(summary).toContain('🥇 지현');
    expect(summary).toContain('🥈 민수');
    expect(summary.indexOf('지현')).toBeLessThan(summary.indexOf('민수'));
  });
});

describe('caretaker_ranking intent', () => {
  it('routes ranking questions and reflects stored caretakers', () => {
    const seeded: Moyo = recordCaretakerContribution(createMoyo('room-1', '2026-08-01'), '대표', 'care', 20, today);
    const result = talkToMoyo(seeded, { roomId: 'room-1', userText: '모요야 집사 랭킹 보여줘', today });
    expect(result.intent).toBe('caretaker_ranking');
    expect(result.bubbleText).toContain('대표');
  });

  it('detects ranking phrasings', () => {
    expect(detectCaretakerRankingText('집사랭킹보여줘')).toBe(true);
    expect(detectCaretakerRankingText('누가제일많이돌봤어')).toBe(true);
    expect(detectCaretakerRankingText('성수카페추천해줘')).toBe(false);
  });
});
