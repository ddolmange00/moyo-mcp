import { describe, expect, it } from 'vitest';
import { addBirthday, createMoyo, gainExperience, talkToMoyo, type Moyo } from './moyo';
import { rememberPlaceVisit } from './moyoMemory';
import { rememberMemberPreference } from './moyoGroupTaste';
import {
  detectForgetMemoryText,
  detectShowMemoryText,
  forgetMoyoMemories,
  summarizeWhatMoyoRemembers
} from './moyoPrivacy';

const today = '2026-06-19';

function loadedMoyo(): Moyo {
  let moyo = gainExperience(createMoyo('room-1', '2026-06-01'), 'play');
  moyo = rememberPlaceVisit(moyo, { id: 'v1', name: '성수 어니언', area: '성수', category: '카페', date: '2026-06-10' });
  moyo = rememberMemberPreference(moyo, { member: '지현', tags: ['조용한 분위기'] });
  moyo = addBirthday(moyo, { id: 'b1', name: '민수', date: '2026-08-12' });
  return moyo;
}

describe('privacy: transparency and forgetting', () => {
  it('detects show/forget intents', () => {
    expect(detectShowMemoryText('뭐기억하고있어')).toBe(true);
    expect(detectForgetMemoryText('기억다지워줘')).toBe(true);
    expect(detectShowMemoryText('강남맛집추천')).toBe(false);
  });

  it('shows only what was explicitly shared, with a privacy reassurance', () => {
    const summary = summarizeWhatMoyoRemembers(loadedMoyo());
    expect(summary).toContain('함께 다녀온 곳 1곳');
    expect(summary).toContain('지현');
    expect(summary).toContain('몰래 들여다보지 않아요');
  });

  it('reassures even when nothing is remembered', () => {
    const summary = summarizeWhatMoyoRemembers(createMoyo('room-1', '2026-06-01'));
    expect(summary).toContain('아직 기억하는 게 없어요');
    expect(summary).toContain('기억 지워줘');
  });

  it('forgets all shared data but keeps the pet growth', () => {
    const moyo = loadedMoyo();
    const forgotten = forgetMoyoMemories(moyo);
    expect(forgotten.placeMemories).toEqual([]);
    expect(forgotten.memberPreferences).toEqual([]);
    expect(forgotten.birthdays).toEqual([]);
    expect(forgotten.availability).toEqual({});
    expect(forgotten.experience).toBe(moyo.experience); // 성장은 유지
    expect(forgotten.level).toBe(moyo.level);
  });

  it('routes show through talkToMoyo', () => {
    const show = talkToMoyo(loadedMoyo(), { roomId: 'room-1', userText: '모요야 뭐 기억해?', today });
    expect(show.intent).toBe('show_memory');
  });

  it('does NOT delete on the first "기억 지워줘" — it asks for confirmation (2-step safety)', () => {
    const moyo = loadedMoyo();
    const first = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 기억 다 지워줘', today });

    expect(first.intent).toBe('forget_memory');
    expect(first.pendingForget).toBe(true);
    expect(first.bubbleText).toContain('정말 다 지울까요');
    expect(first.updatedMoyo.placeMemories).toHaveLength(1); // 아직 안 지움!
  });

  it('deletes only after an affirmative confirmation', () => {
    const moyo = loadedMoyo();
    const confirmed = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 응 지워줘', today, pendingForget: true });
    expect(confirmed.updatedMoyo.placeMemories).toEqual([]);
    expect(confirmed.bubbleText).toContain('다 잊었어요');
  });

  it('scoped "방금 거 잊어줘" removes only the most recent visit, no confirmation', () => {
    let moyo = createMoyo('room-1', '2026-06-01');
    moyo = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 우리 성수 어니언 갔었어', today }).updatedMoyo;
    moyo = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 강남 봉피양 갔었어', today }).updatedMoyo;

    const result = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 방금 거 잊어줘', today });
    expect(result.pendingForget).toBeFalsy(); // 확인 없이 바로
    expect(result.updatedMoyo.placeMemories?.map((visit) => visit.name)).toEqual(['성수 어니언']);
    expect(result.bubbleText).toContain('강남 봉피양');
  });

  it('keeps memories when the confirmation is declined', () => {
    const moyo = loadedMoyo();
    const declined = talkToMoyo(moyo, { roomId: 'room-1', userText: '모요야 아니 놔둬', today, pendingForget: true });
    expect(declined.updatedMoyo.placeMemories).toHaveLength(1);
    expect(declined.bubbleText).toContain('안 지울게요');
  });
});
