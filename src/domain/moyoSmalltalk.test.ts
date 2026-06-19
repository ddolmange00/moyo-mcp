import { describe, expect, it } from 'vitest';
import { createMoyo, talkToMoyo } from './moyo';
import { detectSmalltalk } from './moyoSmalltalk';

const today = '2026-06-19';

describe('smalltalk persona', () => {
  it('detects greeting/thanks/help/identity and ignores task requests', () => {
    expect(detectSmalltalk('안녕')).toBe('greeting');
    expect(detectSmalltalk('고마워')).toBe('thanks');
    expect(detectSmalltalk('도와줘')).toBe('help');
    expect(detectSmalltalk('너이름이뭐야')).toBe('identity');
    expect(detectSmalltalk('날씨어때')).toBe('weather');
    expect(detectSmalltalk('어디서볼까')).toBe('meetupPlace');
    expect(detectSmalltalk('몇시에만날까')).toBe('meetupTime');
    expect(detectSmalltalk('잘자')).toBe('farewell');
    expect(detectSmalltalk('화이팅')).toBe('cheer');
    expect(detectSmalltalk('모요보고싶었어')).toBe('affection');
    expect(detectSmalltalk('강남맛집추천해줘')).toBeNull();
  });

  it('routes a greeting to a warm persona reply, not the generic fallback', () => {
    const result = talkToMoyo(createMoyo('r', '2026-06-01'), { roomId: 'r', userText: '모요야 안녕', today });
    expect(result.intent).toBe('smalltalk');
    expect(result.bubbleText).toContain('모요');
    expect(result.bubbleText).not.toContain('부르면 바로 도와줄게요');
  });

  it('does not hijack real place requests that happen to be polite', () => {
    const result = talkToMoyo(createMoyo('r', '2026-06-01'), { roomId: 'r', userText: '모요야 강남 맛집 추천해줘 고마워', today });
    expect(result.intent).toBe('place_recommendation');
  });

  it('answers differentiation questions with a clear identity pitch', () => {
    expect(detectSmalltalk('넌뭐가특별해')).toBe('pitch');
    expect(detectSmalltalk('다른ai랑뭐가달라')).toBe('pitch');
    expect(detectSmalltalk('왜너써야돼')).toBe('pitch');

    const result = talkToMoyo(createMoyo('r', '2026-06-01'), { roomId: 'r', userText: '모요야 넌 뭐가 특별해?', today });
    expect(result.intent).toBe('smalltalk');
    expect(result.bubbleText).toContain('우리를 아는 추천');
    expect(result.bubbleText).toContain('1:1 AI는 못 하는');
  });
});
