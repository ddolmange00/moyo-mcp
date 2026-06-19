# MOYO Group Room Phase 1-7 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build MOYO as a group-chat-first AI pet that helps with meetup decisions, remembers shared moments, celebrates directly in the room, and grows from useful group interactions.

**Architecture:** Keep `talk_to_moyo` as the MCP-facing router and strengthen the group-room loop: chat intent -> useful response -> XP/state update -> optional cards -> MOYO room reflection. Personal-only drafting features stay out of the group MVP.

**Tech Stack:** TypeScript, React, Vite, Vitest, Kakao Local REST API, TourAPI enrichment, Vercel API routes.

---

### Phase 1: Group Chat Role Boundary

**Files:**
- Modify: `src/domain/moyo.ts`
- Test: `src/domain/moyo.test.ts`

- [x] **Step 1: Write the failing test**

```ts
it('celebrates birthdays directly in group chat without drafting three message options', () => {
  const moyo = createMoyo('room-1', '2026-08-01');

  const result = talkToMoyo(moyo, {
    roomId: 'room-1',
    userText: '모요야 민수 생일 8월 12일로 기억해줘',
    today: '2026-08-12'
  });

  expect(result.intent).toBe('birthday');
  expect(result.bubbleText).toContain('민수님');
  expect(result.bubbleText).toContain('생일');
  expect(result.bubbleText).toContain('모요가 기억하고 있었어요');
  expect(result.bubbleText).not.toContain('3안');
  expect(result.bubbleText).not.toContain('말풍선도 준비');
  expect(result.bubbleText).not.toContain('후보');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- src/domain/moyo.test.ts --run`
Expected: FAIL because current birthday response says a birthday bubble will be prepared later.

- [x] **Step 3: Write minimal implementation**

Change the birthday branch in `talkToMoyo()` so the group chat response is MOYO's direct celebration.

```ts
moyoBubble(`오늘은 ${birthday.name}님의 생일이에요.\n모요가 기억하고 있었어요.\n\n${birthday.name}님, 오늘 맛있는 거 많이 먹고 좋은 하루 보내요!`)
```

- [x] **Step 4: Run test to verify it passes**

Run: `npm test -- src/domain/moyo.test.ts --run`
Expected: PASS.

### Phase 2: Meetup Decision Package

**Files:**
- Modify: `src/domain/moyo.ts`
- Modify: `src/services/moyoChatService.ts`
- Test: `src/domain/moyo.test.ts`

- [x] **Step 1: Add tests for "약속/일정"**

Test that “토요일 저녁 정자역에서 영화 보고 밥 먹자” routes to `schedule` or `place_recommendation` with a response that includes schedule draft fields: time, place, participants, and next action.

- [x] **Step 2: Implement schedule draft response**

Return a group-chat-friendly MOYO bubble with:
- 약속 초안
- 아직 미정인 것
- 투표 문안
- XP delta

- [x] **Step 3: Add KakaoTalk-like demo trigger**

Add a "약속 초안 호출" button to the recent chat calls panel so the Phase 2 loop is visible in the app demo.

### Phase 3: Fair Midpoint Recommendation

**Files:**
- Modify: `src/services/placeRecommendation.ts`
- Modify: `src/services/moyoChatService.ts`
- Test: `src/services/placeRecommendation.test.ts`

- [x] **Step 1: Add test for multi-origin midpoint**

Use a fake Kakao fetcher and assert that `회기역 정자역 중간 근처 극장 추천` returns movie-theater cards and mentions origin labels.

- [x] **Step 2: Implement fairness copy**

Include origin labels, midpoint area, and "이동 부담을 나눠 갖는 후보" in response text.

### Phase 4: Category Place Recommendation

**Files:**
- Modify: `src/services/placeRecommendation.ts`
- Test: `src/services/placeRecommendation.test.ts`

- [x] **Step 1: Add tests for broad hotplace queries**

Assert that “부산 놀러갈만한 곳 추천” returns grouped cards for 명소, 맛집, 카페, 산책/야경, 놀거리.

- [x] **Step 2: Ensure fallback also groups**

When API keys are absent, return category-grouped demo cards rather than three generic places.

### Phase 5: Travel Course Quality

**Files:**
- Modify: `src/services/placeRecommendation.ts`
- Modify: `src/services/moyoChatService.ts`
- Test: `src/services/placeRecommendation.test.ts`

- [x] **Step 1: Add tests for 당일/1박2일/2박3일**

Assert slots include 오전, 점심, 오후, 카페, 저녁, 야경 and that each slot links to a place.

- [x] **Step 2: Add course variants later only if MVP response remains concise**

Keep MVP focused on one clear itinerary, with "비 오는 날 대체 코스" as a follow-up prompt.

### Phase 6: Birthday and Anniversary Group Celebration

**Files:**
- Modify: `src/domain/moyo.ts`
- Modify: `src/App.tsx`
- Test: `src/domain/moyo.test.ts`
- Test: `src/App.test.tsx`

- [x] **Step 1: Keep group room direct**

MOYO directly celebrates in the group room. It does not offer three copy options in the group MVP.

- [x] **Step 2: Record memory**

Birthday registration should remain a remembered event and XP source. Rich private drafting belongs to the later "나만의 채팅방" scope.

### Phase 7: MOYO Growth Log

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Test: `src/App.test.tsx`

- [x] **Step 1: Show interaction impact**

Recent calls should show intent, XP delta, and whether MOYO state changed.

- [x] **Step 2: Tie loop together**

For the demo, make the visible loop: call MOYO -> useful group response -> XP increase -> MOYO room bubble/state update.

---

## Scope Boundary

Group chat MVP includes direct celebration, useful recommendations, scheduling help, memory cards, care actions, and growth feedback.

"축하 문구 3안", gift suggestion drafting, and polished message copy selection are intentionally deferred to a later personal "나만의 채팅방" mode because those are private drafting tasks and feel awkward inside a group chat.
