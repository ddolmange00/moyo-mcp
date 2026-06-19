# MOYO Structured Place Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace brittle hardcoded place handling with structured MOYO place parsing for buildings, theaters, cafes, restaurants, parking, hospitals, and midpoint-style prompts.

**Architecture:** Keep Kakao REST calls server-side through the existing `placeRecommendation.ts` boundary. Add a deterministic parser that extracts category, area, detail keyword, and known midpoint coordinates before building Kakao Local keyword/category requests.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Express MCP server, Kakao Local REST API.

---

### Task 1: Structured Place Query Parser

**Files:**
- Modify: `src/services/placeRecommendation.ts`
- Test: `src/services/placeRecommendation.test.ts`

- [ ] **Step 1: Write failing tests**

Add tests for:
- `모요야 성수동 디올 건물 찾아줘` -> keyword query `성수동 디올`, detectedLocation `성수동`, category `building`
- `모요야 판교 근처 주차장 찾아줘` -> category code `PK6`, known coordinates around 판교, category search
- `모요야 종로 근처 병원 알려줘` -> category code `HP8`, known coordinates around 종로
- unknown area with category -> clarification, no Kakao call

- [ ] **Step 2: Run red test**

Run: `npm test -- --run src/services/placeRecommendation.test.ts`
Expected: FAIL on unsupported parser cases.

- [ ] **Step 3: Implement parser**

Add data-driven `knownAreas`, `placeCategoryRules`, and `extractDetailedKeyword()` helpers. Keep existing demo cases working.

- [ ] **Step 4: Run green test**

Run: `npm test -- --run src/services/placeRecommendation.test.ts`
Expected: PASS.

### Task 2: Better MOYO Place Response

**Files:**
- Modify: `src/services/moyoChatService.ts`
- Test: `src/services/moyoChatService.test.ts`

- [ ] **Step 1: Write failing tests**

Add tests that parking/hospital/building answers include the detected category and a useful next prompt.

- [ ] **Step 2: Run red test**

Run: `npm test -- --run src/services/moyoChatService.test.ts`
Expected: FAIL until response formatter includes structured query information.

- [ ] **Step 3: Implement response copy**

Use `recommendation.query.categoryLabel`, `detectedLocation`, and `source` to explain what MOYO searched.

- [ ] **Step 4: Run green test**

Run: `npm test -- --run src/services/moyoChatService.test.ts`
Expected: PASS.

### Task 3: UI Demo Coverage

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

- [ ] **Step 1: Write failing tests**

Add quick chips for 주차장 and 병원, and verify direct input for `성수동 디올 건물 찾아줘`.

- [ ] **Step 2: Run red test**

Run: `npm test -- --run src/App.test.tsx`
Expected: FAIL until UI chips and card preview are wired.

- [ ] **Step 3: Implement UI**

Add concise quick chips and preserve existing KakaoTalk-like screen.

- [ ] **Step 4: Run green test**

Run: `npm test -- --run src/App.test.tsx`
Expected: PASS.

### Task 4: Verification

**Files:**
- No production files expected.

- [ ] **Step 1: Run full tests**

Run: `npm test -- --run`
Expected: all tests pass.

- [ ] **Step 2: Run production build**

Run: `npm run build`
Expected: TypeScript and Vite build pass.

- [ ] **Step 3: Browser check**

Use Playwright to enter `모요야 성수동 디올 건물 찾아줘` and verify MOYO image, response bubble, and place card render without console errors.
