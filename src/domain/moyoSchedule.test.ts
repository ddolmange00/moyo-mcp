import { describe, expect, it } from 'vitest';
import { createMoyo, talkToMoyo, type Moyo } from './moyo';
import {
  detectAvailabilityText,
  detectBestMeetingText,
  parseAvailability,
  recordAvailability,
  summarizeBestMeeting
} from './moyoSchedule';

const today = '2026-06-19';

describe('parseAvailability', () => {
  it('parses simple available days', () => {
    expect(parseAvailability('나 토요일 일요일 가능해', today)).toMatchObject({ available: ['토', '일'], unavailable: [] });
  });

  it('splits mixed positive and negative days by clause', () => {
    const parsed = parseAvailability('나는 일요일은 안되고 토요일 수요일 가능', today);
    expect(parsed.available.sort()).toEqual(['수', '토']);
    expect(parsed.unavailable).toEqual(['일']);
  });

  it('handles weekday/weekend words and pure negatives', () => {
    expect(parseAvailability('난 주말 돼', today)).toMatchObject({ available: ['토', '일'], unavailable: [] });
    expect(parseAvailability('평일은 안돼', today)).toMatchObject({ unavailable: ['월', '화', '수', '목', '금'] });
  });

  it('converts specific dates to weekdays and captures time-of-day', () => {
    // 2026-06-27 is a Saturday, 2026-06-25 is a Thursday
    expect(parseAvailability('나 27일 저녁 가능', '2026-06-19')).toMatchObject({ available: ['토'], times: ['저녁'] });
    expect(parseAvailability('난 6월 25일 돼', '2026-06-19')).toMatchObject({ available: ['목'] });
  });

  it('splits a mixed date sentence by clause (25일 안되고 28일 가능)', () => {
    // 2026-06-25 Thu, 2026-06-28 Sun
    const parsed = parseAvailability('6월 25일은 안되고 28일 저녁 가능', '2026-06-19');
    expect(parsed.available).toEqual(['일']);
    expect(parsed.unavailable).toContain('목');
    expect(parsed.times).toEqual(['저녁']);
  });
});

describe('intent detection', () => {
  it('detects availability submissions and best-date requests', () => {
    expect(detectAvailabilityText('나토요일가능해')).toBe(true);
    expect(detectBestMeetingText('약속언제가좋아')).toBe(true);
    expect(detectAvailabilityText('강남맛집추천')).toBe(false);
  });

  it('detects natural "when should we meet" phrasings (regression)', () => {
    expect(detectBestMeetingText('우리언제만나는게제일좋아')).toBe(true);
    expect(detectBestMeetingText('언제보는게좋을까')).toBe(true);
    expect(detectBestMeetingText('며칠이좋아')).toBe(true);
    // "어디서 만나는게 좋아"는 중간지점(장소) 질문이지 날짜 질문이 아니다
    expect(detectBestMeetingText('어디서만나는게좋아')).toBe(false);
  });

  it('routes a natural best-date question through talkToMoyo (not fallback)', () => {
    let moyo = createMoyo('room-1', '2026-06-01');
    moyo = recordAvailability(moyo, '민수', parseAvailability('토요일 가능', today));
    const result = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 우리 언제 만나는게 제일 좋아?', today });
    expect(result.intent).toBe('best_meeting');
  });
});

describe('summarizeBestMeeting (집계 → 최적 날짜)', () => {
  function pollMoyo(): Moyo {
    let moyo = createMoyo('room-1', '2026-06-01');
    moyo = recordAvailability(moyo, '민수', parseAvailability('토요일 일요일 가능', today));
    moyo = recordAvailability(moyo, '지현', parseAvailability('금요일 토요일 돼', today));
    moyo = recordAvailability(moyo, '대표', parseAvailability('일요일은 안되고 토요일 수요일 가능', today));
    return moyo;
  }

  it('picks the day with the most available members', () => {
    const summary = summarizeBestMeeting(pollMoyo());
    expect(summary).toContain('토요일이 제일 좋아요');
    expect(summary).toContain('3/3명');
  });

  it('excludes a member from a day they marked unavailable', () => {
    const moyo = pollMoyo();
    expect(moyo.availability?.['대표'].unavailable).toContain('일');
    const summary = summarizeBestMeeting(moyo);
    // 일요일 후보에 대표가 들어가면 안 된다
    const sundayLine = summary.split('\n').find((line) => line.includes('일요일')) ?? '';
    expect(sundayLine).not.toContain('대표');
  });

  it('guides when no availability is collected yet', () => {
    expect(summarizeBestMeeting(createMoyo('room-1', '2026-06-01'))).toContain('아직 가능한 날을 받은 게 없어요');
  });
});

describe('availability flow via talkToMoyo', () => {
  it('records a sender availability then recommends the best date', () => {
    let moyo = createMoyo('room-1', '2026-06-01');
    moyo = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 나 토요일 가능해', today, sender: '민수' }).updatedMoyo;
    moyo = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 나 토요일 일요일 돼', today, sender: '지현' }).updatedMoyo;

    const result = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 약속 언제가 좋아?', today });
    expect(result.intent).toBe('best_meeting');
    expect(result.bubbleText).toContain('토요일');
    expect(result.bubbleText).toContain('2/2명');
  });
});
