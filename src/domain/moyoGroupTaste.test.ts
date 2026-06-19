import { describe, expect, it } from 'vitest';
import { createMoyo, talkToMoyo, type Moyo } from './moyo';
import {
  detectRememberPreferenceText,
  formatGroupTasteBlock,
  groupTasteSearchCues,
  parseMemberPreference,
  rankCardsForGroup,
  rememberMemberPreference,
  type RankableCard
} from './moyoGroupTaste';
import { talkToMoyoWithRecommendations } from '../services/moyoChatService';

const today = '2026-08-12';

function card(title: string, subtitle = '', meta = ''): RankableCard {
  return { title, subtitle, meta };
}

describe('parseMemberPreference', () => {
  it('extracts member and tags from a casual statement', () => {
    const pref = parseMemberPreference('모요야 지현이는 조용한 카페 좋아해');
    expect(pref?.member).toBe('지현');
    expect(pref?.tags).toContain('조용한 분위기');
  });

  it('returns null when no member or no taste is present', () => {
    expect(parseMemberPreference('모요야 강남 맛집 추천해줘')).toBeNull();
  });
});

describe('detectRememberPreferenceText', () => {
  it('separates preference statements from recommendation requests', () => {
    expect(detectRememberPreferenceText('민수는콘센트있는데좋아해')).toBe(true);
    expect(detectRememberPreferenceText('성수콘센트카페추천해줘')).toBe(false);
  });
});

describe('remember_preference intent', () => {
  it('stores and merges member preferences', () => {
    const first = talkToMoyo(createMoyo('room-1', '2026-08-01'), {
      roomId: 'room-1',
      userText: '모요야 지현이는 조용한 카페 좋아해',
      today
    });
    expect(first.intent).toBe('remember_preference');
    expect(first.updatedMoyo.memberPreferences?.[0]).toMatchObject({ member: '지현' });

    const second = talkToMoyo(first.updatedMoyo, {
      roomId: 'room-1',
      userText: '모요야 지현이는 콘센트도 필요해',
      today
    });
    const zihyun = second.updatedMoyo.memberPreferences?.find((entry) => entry.member === '지현');
    expect(zihyun?.tags).toEqual(expect.arrayContaining(['조용한 분위기', '작업/콘센트']));
  });
});

describe('groupTasteSearchCues — 취향을 검색 단서로', () => {
  it('turns member preferences into up to 2 search cues, most common first', () => {
    const prefs = [
      { member: '지현', tags: ['조용한 분위기'] },
      { member: '민수', tags: ['디저트 좋은 곳'] },
      { member: '나', tags: ['조용한 분위기'] }
    ];
    const cues = groupTasteSearchCues(prefs);
    expect(cues).toContain('조용한');
    expect(cues.length).toBeLessThanOrEqual(2);
    // 조용(2명)이 디저트(1명)보다 앞.
    expect(cues[0]).toBe('조용한');
  });

  it('returns empty when there are no preferences', () => {
    expect(groupTasteSearchCues([])).toEqual([]);
  });
});

describe('rankCardsForGroup — soft scoring, never zero', () => {
  const prefs = [
    { member: '지현', tags: ['조용한 분위기'] },
    { member: '민수', tags: ['작업/콘센트'] },
    { member: '대표', tags: ['주차 편한 곳'] }
  ];

  it('returns every candidate even when no single place satisfies everyone (anti-zero)', () => {
    const cards = [card('성수 일반카페'), card('성수 콘센트 스터디카페', '조용한 작업'), card('성수 주차 북카페', '주차장 완비')];
    const ranked = rankCardsForGroup(cards, prefs);
    expect(ranked.cards).toHaveLength(3);
    expect(ranked.everyoneCovered).toBe(false);
  });

  it('floats a place that covers everyone (least-misery) to the top', () => {
    const cards = [
      card('성수 일반카페'),
      card('성수 올라운드 스터디 북카페', '주차장 완비 조용한 콘센트 작업 공간')
    ];
    const ranked = rankCardsForGroup(cards, prefs);
    expect(ranked.cards[0].title).toContain('올라운드');
    expect(ranked.everyoneCovered).toBe(true);
  });

  it('formats an honest group block exposing gaps', () => {
    const cards = [card('성수 콘센트 스터디카페', '조용한 작업')];
    const block = formatGroupTasteBlock(rankCardsForGroup(cards, prefs), prefs);
    expect(block).toContain('👥 그룹 취향 반영');
    expect(block).toContain('완벽히 다 맞는 곳은 없어서');
    expect(block).toContain('주차△');
  });
});

describe('group-aware recommendation never collapses to zero (e2e via demo fallback)', () => {
  function groupMoyo(): Moyo {
    let moyo = createMoyo('room-1', '2026-08-01');
    moyo = rememberMemberPreference(moyo, { member: '지현', tags: ['조용한 분위기'] });
    moyo = rememberMemberPreference(moyo, { member: '민수', tags: ['작업/콘센트'] });
    moyo = rememberMemberPreference(moyo, { member: '대표', tags: ['주차 편한 곳'] });
    return moyo;
  }

  it('keeps the full candidate set and appends the group block', async () => {
    const result = await talkToMoyoWithRecommendations(
      groupMoyo(),
      { roomId: 'room-1', userText: '모요야 성수 카페 추천해줘', today },
      { restApiKey: '' }
    );
    expect(result.cards?.length).toBeGreaterThan(0);
    expect(result.bubbleText).toContain('👥 그룹 취향 반영');
  });
});
