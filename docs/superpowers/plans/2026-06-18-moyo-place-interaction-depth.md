# MOYO Place Interaction Depth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make MOYO ask for missing user/location details, search buildings/theaters/cafes/restaurants with category-aware Kakao Local requests, show a visible MOYO image, and support richer KakaoTalk-style interactions without uploading to PlayMCP.

**Architecture:** Keep the existing React + TypeScript + MCP server structure. Add focused parsing and response helpers around `placeRecommendation.ts`, keep Kakao REST API keys server-side, and improve the demo UI with a real chat input, detail cards, and MOYO avatar rendering.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Express MCP server, Kakao Local REST API request builders.

---

### Task 1: Location Query Parsing

**Files:**
- Modify: `src/services/placeRecommendation.ts`
- Modify: `src/services/placeRecommendation.test.ts`

- [ ] **Step 1: Write failing tests**

Add tests for:
- "동대문구 정자 사이 중간지점에서 영화 볼만한 곳" -> `query: "왕십리 영화관"`, category `CT1`
- "성수 근처 카페" -> `query: "성수 카페"`, category `CE7`
- "강남 파이낸스센터 건물 찾아줘" -> `query: "강남 파이낸스센터"`, mode `keyword`
- "맛집 추천해줘" with no location -> returns `needsClarification: true`

- [ ] **Step 2: Run red test**

Run: `npm test -- --run src/services/placeRecommendation.test.ts`

Expected: FAIL because `categoryGroupCode`, `needsClarification`, and building query behavior are not implemented.

- [ ] **Step 3: Implement parser**

Extend `MoyoPlaceQuery` with `categoryGroupCode?: KakaoCategoryGroupCode`, `needsClarification?: boolean`, `clarificationQuestion?: string`, and `detectedLocation?: string`.

- [ ] **Step 4: Run green test**

Run: `npm test -- --run src/services/placeRecommendation.test.ts`

Expected: PASS.

### Task 2: Kakao Local Request Depth

**Files:**
- Modify: `src/integrations/kakao.ts`
- Modify: `src/integrations/kakao.test.ts`
- Modify: `src/services/placeRecommendation.ts`
- Modify: `src/services/placeRecommendation.test.ts`

- [ ] **Step 1: Write failing tests**

Add tests proving:
- category search includes `category_group_code`, `x`, `y`, `radius`, `size`
- client uses category search when category and coordinates are present
- client falls back to keyword search when category coordinates are missing

- [ ] **Step 2: Run red test**

Run: `npm test -- --run src/integrations/kakao.test.ts src/services/placeRecommendation.test.ts`

Expected: FAIL because category size and category client branch are incomplete.

- [ ] **Step 3: Implement request/client branch**

Add category size support and a `searchCategory()` method. In `recommendMoyoPlaces`, call category search only when a category and coordinates are available.

- [ ] **Step 4: Run green test**

Run: `npm test -- --run src/integrations/kakao.test.ts src/services/placeRecommendation.test.ts`

Expected: PASS.

### Task 3: MOYO Answer Quality

**Files:**
- Modify: `src/services/moyoChatService.ts`
- Modify: `src/services/moyoChatService.test.ts`
- Modify: `src/server/moyoServer.ts`
- Modify: `src/server/moyoServer.test.ts`

- [ ] **Step 1: Write failing tests**

Add tests proving:
- unclear place query asks "어느 지역 근처로 찾을까요?"
- place answers include why, exact candidates, address/meta, and next action prompts
- MCP result is text-only and includes public MOYO image URL when configured

- [ ] **Step 2: Run red test**

Run: `npm test -- --run src/services/moyoChatService.test.ts src/server/moyoServer.test.ts`

Expected: FAIL because clarification and richer format are incomplete.

- [ ] **Step 3: Implement answer formatter**

Return a compact KakaoTalk-style response:
`🌱 MOYO`, quoted answer, `추천 장소`, `왜 여기냐면`, `다음에 이렇게 물어봐도 좋아요`, `+XP`, and image URL.

- [ ] **Step 4: Run green test**

Run: `npm test -- --run src/services/moyoChatService.test.ts src/server/moyoServer.test.ts`

Expected: PASS.

### Task 4: Interactive KakaoTalk-Style UI

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Write failing UI tests**

Add tests proving:
- MOYO avatar image appears in chat
- typing a custom question and pressing send appends user and MOYO bubbles
- unclear place query shows a clarification bubble
- movie/cafe/building quick chips exist

- [ ] **Step 2: Run red test**

Run: `npm test -- --run src/App.test.tsx`

Expected: FAIL because custom input and avatar image are incomplete.

- [ ] **Step 3: Implement UI**

Add a chat composer with quick chips, visible MOYO image avatar, place card preview list, and room action feedback. Keep the first screen as a usable KakaoTalk-like demo.

- [ ] **Step 4: Run green test**

Run: `npm test -- --run src/App.test.tsx`

Expected: PASS.

### Task 5: Verification

**Files:**
- No production edits unless verification reveals a root cause.

- [ ] **Step 1: Run full tests**

Run: `npm test -- --run`

Expected: all tests pass.

- [ ] **Step 2: Run build**

Run: `npm run build`

Expected: TypeScript and Vite build pass.

- [ ] **Step 3: Verify local UI**

Open `http://127.0.0.1:5173/`, submit a movie/cafe/building query, confirm no overlapping text and MOYO image visible.

- [ ] **Step 4: Do not upload**

Do not click PlayMCP submit/review or change PlayMCP registration.
