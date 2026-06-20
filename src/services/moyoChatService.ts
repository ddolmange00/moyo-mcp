import { talkToMoyo, type Moyo, type MoyoChatInput, type MoyoChatResult } from '../domain/moyo.js';
import {
  recommendMoyoItinerary,
  recommendMoyoPlaces,
  type KakaoLocalClientOptions,
  type MoyoItineraryRecommendationResult,
  type MoyoPlaceRecommendationResult
} from './placeRecommendation.js';
import {
  applyMoyoIntentAnalysis,
  type MoyoIntentAnalysis,
  type MoyoIntentAnalyzer
} from './moyoIntentAnalysis.js';
import { formatGroupTasteBlock, groupTasteSearchCues, rankCardsForGroup } from '../domain/moyoGroupTaste.js';
import type { MemberPreference, PlaceMemory } from '../domain/moyo.js';
import { withCategoryEmoji } from '../domain/categoryEmoji.js';
import { detectNudgeMuteIntent } from '../domain/moyoNudge.js';
import { buildMemoryReferenceLine, findRelatedVisits } from '../domain/moyoMemory.js';
import { analyzeGroupProfile, detectTasteAwarePlaceText, type GroupProfile } from '../domain/moyoGroupProfile.js';
import { findWishlistForArea } from '../domain/moyoWishlist.js';

export interface EnhancedMoyoChatResult extends Omit<MoyoChatResult, 'cards'> {
  cards?: MoyoPlaceRecommendationResult['cards'];
  placeSource?: MoyoPlaceRecommendationResult['source'];
  placeQuery?: MoyoPlaceRecommendationResult['query'];
  intentAnalysis?: MoyoIntentAnalysis;
}

export interface MoyoChatServiceOptions extends KakaoLocalClientOptions {
  intentAnalyzer?: MoyoIntentAnalyzer;
}

export async function talkToMoyoWithRecommendations(
  moyo: Moyo,
  input: MoyoChatInput,
  kakaoOptions: MoyoChatServiceOptions
): Promise<EnhancedMoyoChatResult> {
  const hintedInput = applyLocationHintsForMidpoint(input);
  // 음소거 명령("모요야 조용히")은 직전 장소 검색의 follow-up으로 재작성되면 안 된다.
  const previousAware = detectNudgeMuteIntent(hintedInput.userText) !== null ? hintedInput : applyPreviousPlaceContext(hintedInput);
  // 🎯 취향 맞춤 추천(Part B): "우리가 좋아할 만한/우리 취향" 류 멘트일 때만, 단톡방 프로필을
  // 분석해 지역이 비어 있으면 자주 간 동네를 채워 넣는다(일반 "맛집 추천"은 건드리지 않는다).
  const tasteAware = detectTasteAwarePlaceText(input.userText.replace(/\s/gu, ''));
  const tasteProfile = tasteAware ? analyzeGroupProfile(moyo) : null;
  const tasteHasData = tasteProfile !== null && (tasteProfile.visitCount > 0 || tasteProfile.tasteTags.length > 0);
  const contextualInput = tasteHasData ? applyGroupTasteAwareContext(previousAware, tasteProfile) : previousAware;
  const intentAnalysis = await analyzeIntentSafely(contextualInput, kakaoOptions.intentAnalyzer);
  const effectiveInput = applyMoyoIntentAnalysis(contextualInput, intentAnalysis);
  const result = talkToMoyo(moyo, effectiveInput);

  if (result.intent === 'travel_itinerary') {
    const itinerary = await recommendMoyoItinerary(effectiveInput.userText, kakaoOptions);
    return {
      ...result,
      bubbleText: formatItineraryBubble(itinerary),
      cards: itinerary.cards,
      placeSource: itinerary.source,
      intentAnalysis
    };
  }

  if (result.intent !== 'place_recommendation' && result.intent !== 'midpoint_recommendation' && result.intent !== 'decision_help') {
    const { cards: _unusedCards, ...resultWithoutCards } = result;
    return {
      ...resultWithoutCards,
      intentAnalysis
    };
  }

  // 👥 멤버 취향(=긍정적 기억)을 검색 쿼리에 주입해, 재정렬만 하던 걸 넘어 "취향에 맞는 후보 자체"를
  // 끌어오게 한다(카페 추천에 한정 — 맛집 종류별 분리를 깨지 않도록).
  const placeQueryText = augmentCafeQueryWithGroupTaste(effectiveInput.userText, moyo.memberPreferences ?? []);
  const rawRecommendation = await recommendMoyoPlaces(placeQueryText, kakaoOptions);
  // 🧭 기억 기반 추천의 핵심: 멘트만 붙이는 게 아니라, 실제로 다녀온 곳을 결과에서 빼서
  // "겹치지 않게 새로운 곳"이 진짜가 되게 한다(빼고 나면 후보가 너무 적어질 땐 그대로 둔다).
  const relatedVisits = rawRecommendation.source !== 'needs-clarification'
    ? findRelatedVisits(moyo, rawRecommendation.query.detectedLocation)
    : [];
  const newPlaceCards = excludeVisitedCards(rawRecommendation.cards, relatedVisits);
  // 새 후보가 하나라도 남으면 그걸 쓰고(=진짜 "겹치지 않게"), 다 가본 동네라 0개면 원본을 쓰되
  // "겹치지 않게 골랐다"는 거짓 주장은 하지 않는다.
  const usedNewPlaces = newPlaceCards.length > 0;
  const recommendation = { ...rawRecommendation, cards: usedNewPlaces ? newPlaceCards : rawRecommendation.cards };
  const memoryReference = relatedVisits.length > 0 && usedNewPlaces
    ? buildMemoryReferenceLine(moyo, recommendation.query.detectedLocation)
    : null;
  const withMemoryReference = (text: string): string => (memoryReference ? `${text}\n\n${memoryReference}` : text);
  // 🎯 취향 맞춤 추천일 때만, "왜 이 결을 골랐는지"를 단톡방 누적 데이터로 설명한다.
  const tasteBlock = tasteHasData && tasteProfile && recommendation.source !== 'needs-clarification'
    ? formatTasteAwareBlock(tasteProfile)
    : null;
  const withTaste = (text: string): string => (tasteBlock ? `${tasteBlock}\n\n${text}` : text);
  // 📌 위시리스트 반영: 추천 지역에 "다음에 가보고 싶다"고 담아둔 곳이 있으면 먼저 챙긴다.
  const wishlistHits = recommendation.source !== 'needs-clarification'
    ? findWishlistForArea(moyo, recommendation.query.detectedLocation)
    : [];
  const wishlistLine = wishlistHits.length > 0
    ? `📌 위시리스트 알림\n전에 "${wishlistHits.slice(0, 2).map((w) => w.name).join(', ')}" 가보고 싶다고 담아뒀어요 — 오늘 그 동네니까 1순위로 고려해보세요!`
    : null;
  const withWishlist = (text: string): string => (wishlistLine ? `${text}\n\n${wishlistLine}` : text);
  const groupPreferences = moyo.memberPreferences ?? [];
  // 이미 cuisine/테마로 묶인 결과(groupLabel 보유)엔 그룹취향 블록을 덧붙이지 않는다(장황·노이즈 방지).
  // 멤버 취향은 평면 카테고리(예: 강남 카페)에서 후보를 차별화할 때 가장 유용하다.
  const isCategorized = recommendation.cards.some((card) => card.groupLabel);
  const useGroupRanking = groupPreferences.length > 0
    && recommendation.cards.length > 0
    && recommendation.source !== 'needs-clarification'
    && !isCategorized;

  if (!useGroupRanking) {
    return {
      ...result,
      bubbleText: withWishlist(withTaste(withMemoryReference(formatRecommendationBubble(recommendation)))),
      cards: recommendation.cards,
      placeSource: recommendation.source,
      placeQuery: recommendation.query,
      intentAnalysis
    };
  }

  const ranked = rankCardsForGroup(recommendation.cards, groupPreferences);
  return {
    ...result,
    bubbleText: `${withWishlist(withTaste(withMemoryReference(formatRecommendationBubble({ ...recommendation, cards: ranked.cards }))))}\n\n${formatGroupTasteBlock(ranked, groupPreferences)}`,
    cards: ranked.cards,
    placeSource: recommendation.source,
    placeQuery: recommendation.query,
    intentAnalysis
  };
}

/**
 * "셋이 중간에서 보자"처럼 멤버 위치는 단톡방 맥락(locationHints)에 있고 본문엔 지역이 없을 때,
 * 힌트에서 각자 위치를 뽑아 중간지점 계산이 되도록 본문에 지역을 주입한다.
 * 모요가 "단톡방 멤버들이 어디 있는지 안다"는 차별점을 살린다.
 */
function applyLocationHintsForMidpoint(input: MoyoChatInput): MoyoChatInput {
  const compact = input.userText.replace(/\s/gu, '');
  const wantsMidpoint = includesAnyText(compact, ['중간', '사이', '셋이', '넷이', '다같이', '우리끼리', '다함께']);
  if (!wantsMidpoint || !input.locationHints || input.locationHints.length < 2) {
    return input;
  }

  const areasInText = (input.userText.match(/[가-힣A-Za-z0-9]+역/gu) ?? []).length;
  if (areasInText >= 2) {
    return input;
  }

  const hintAreas = uniqueStrings(input.locationHints
    .map(extractAreaFromHint)
    .filter((area): area is string => Boolean(area)));
  if (hintAreas.length < 2) {
    return input;
  }

  const rest = input.userText.replace(/^모요야[,\s]*/u, '').trim();
  return {
    ...input,
    userText: `모요야 ${hintAreas.join(' ')} 중간 ${rest}`
  };
}

function extractAreaFromHint(hint: string): string | undefined {
  const stationMatches = hint.match(/[가-힣A-Za-z0-9]+(?:역|동|구|시)/gu);
  if (stationMatches && stationMatches.length > 0) {
    return stationMatches[stationMatches.length - 1];
  }
  const afterColon = hint.split(/[:：]/u).pop()?.trim();
  return afterColon && afterColon.length > 0 ? afterColon : undefined;
}

/**
 * 🎯 취향 맞춤 추천(Part B): "우리가 좋아할 만한" 류 멘트에서 지역이 비어 있으면,
 * 단톡방이 자주 간 동네를 채워 넣어 "우리를 아는" 추천이 되게 한다.
 * 사용자가 직접 지역을 말했으면 그 의도를 존중하고 건드리지 않는다.
 */
function applyGroupTasteAwareContext(input: MoyoChatInput, profile: GroupProfile): MoyoChatInput {
  const topArea = profile.topAreas[0]?.area;
  if (!topArea) {
    return input;
  }
  const hasArea = /[가-힣A-Za-z0-9]+(?:역|동|구|시)/u.test(input.userText)
    || profile.topAreas.some((a) => input.userText.includes(a.area));
  if (hasArea) {
    return input;
  }
  const rest = input.userText.replace(/^모요야[,\s]*/u, '').trim();
  return {
    ...input,
    userText: `모요야 ${topArea} ${rest}`
  };
}

/** 취향 맞춤 추천의 "왜 이렇게 골랐는지"를 단톡방 누적 데이터로 설명하는 블록. */
function formatTasteAwareBlock(profile: GroupProfile): string {
  const bits: string[] = [];
  if (profile.topAreas.length > 0) {
    bits.push(`자주 가는 ${profile.topAreas[0].area}`);
  }
  const topCategory = profile.categoryMix.find((c) => c.label !== '그외');
  if (topCategory) {
    bits.push(`${topCategory.label} 위주(${topCategory.pct}%)`);
  }
  if (profile.tasteTags.length > 0) {
    bits.push(`${profile.tasteTags.slice(0, 2).join('·')} 선호`);
  }
  const reason = bits.length > 0
    ? `너희 단톡방은 ${bits.join(', ')}라, 그 결에 맞춰 골랐어.`
    : '우리 단톡방에 쌓인 취향에 맞춰 골랐어.';
  return `🎯 우리 취향 저격 추천\n${reason}`;
}

function applyPreviousPlaceContext(input: MoyoChatInput): MoyoChatInput {
  const previousQuery = input.previousPlaceQuery;
  if (!previousQuery || !isPlaceRefinementText(input.userText) || hasExplicitPlaceContext(input.userText)) {
    return input;
  }

  const context = previousQuery.originLabels && previousQuery.originLabels.length >= 2
    ? `${previousQuery.originLabels.join(' ')} 중간`
    : previousQuery.detectedLocation;
  if (!context) {
    return input;
  }

  const userText = input.userText.trim();
  const refinementText = userText.replace(/^모요야[,\s]*/u, '').trim();
  const category = previousQuery.categoryLabel && !hasPlaceCategoryText(refinementText)
    ? `${previousQuery.categoryLabel} `
    : '';
  const withContext = userText.startsWith('모요야')
    ? userText.replace(/^모요야[,\s]*/u, `모요야 ${context} ${category}`)
    : `모요야 ${context} ${category}${userText}`;

  return {
    ...input,
    userText: withContext
  };
}

function isPlaceRefinementText(text: string): boolean {
  const compact = text.replace(/\s/g, '');
  return compact.includes('다시찾')
    || compact.includes('다시골')
    || compact.includes('다른데')
    || compact.includes('다른곳')
    || compact.includes('딴데')
    || compact.includes('또없')
    || compact.includes('더없')
    || compact.includes('비슷한')
    || compact.includes('방금거')
    || compact.includes('또추천')
    || compact.includes('다시추천')
    || compact.includes('다시보여')
    || compact.includes('그거말고')
    || compact.includes('딴거')
    || compact.includes('위주로')
    || compact.includes('조용')
    || compact.includes('콘센트')
    || compact.includes('후보')
    || compact.includes('후기')
    || compact.includes('리뷰')
    || compact.includes('가까운')
    || compact.includes('예약')
    || compact.includes('웨이팅')
    || compact.includes('문연')
    || compact.includes('영업')
    || compact.includes('지금여는')
    || compact.includes('오래앉')
    || compact.includes('오래있')
    || compact.includes('오래머물')
    || compact.includes('사진')
    || compact.includes('단체석')
    || compact.includes('거기')
    || compact.includes('그근처')
    || compact.includes('여기서');
}

function hasPlaceCategoryText(text: string): boolean {
  const compact = text.replace(/\s/g, '');
  return includesAnyText(compact, [
    '맛집',
    '식당',
    '밥집',
    '카페',
    '커피',
    '영화관',
    '극장',
    '주차장',
    '병원',
    '약국',
    '빵집',
    '술집',
    '공원',
    '전시',
    '꽃집',
    '노래방',
    '볼링장',
    '방탈출'
  ]);
}

function hasExplicitPlaceContext(text: string): boolean {
  const compact = text.replace(/\s/g, '');
  return /[가-힣A-Za-z0-9]+(?:역|동|구|광역시|특별시|해수욕장|공원)/u.test(compact)
    || compact.includes('중간')
    || compact.includes('사이');
}

async function analyzeIntentSafely(
  input: MoyoChatInput,
  intentAnalyzer?: MoyoIntentAnalyzer
): Promise<MoyoIntentAnalysis | undefined> {
  if (!intentAnalyzer) {
    return undefined;
  }

  try {
    return await intentAnalyzer(input);
  } catch {
    return undefined;
  }
}

function formatRecommendationBubble(recommendation: MoyoPlaceRecommendationResult): string {
  if (recommendation.source === 'needs-clarification') {
    return `MOYO\n"${recommendation.reason}\n지역이나 역 이름을 붙여주면 건물, 극장, 카페, 맛집까지 바로 좁혀볼게요."`;
  }

  if (recommendation.cards.length === 0) {
    return formatEmptyRecommendationBubble(recommendation);
  }

  if (recommendation.cards.some((card) => card.groupLabel)) {
    return formatCategorizedRecommendationBubble(recommendation);
  }

  const places = recommendation.cards
    .map((card, index) => formatPlaceLine(card, index, recommendation.query))
    .join('\n');
  const nextPrompt = nextPromptForQuery(recommendation.query);
  const searchScope = formatSearchScope(recommendation);
  return `MOYO\n"${formatRecommendationIntro(recommendation, searchScope)}\n\n추천 장소\n${places}\n\n선택 포인트\n${formatSelectionNotes(recommendation)}\n\n다음 조건\n${nextPrompt}"`;
}

function formatEmptyRecommendationBubble(recommendation: MoyoPlaceRecommendationResult): string {
  const location = recommendation.query.detectedLocation ?? '요청한 지역';
  const category = recommendation.query.categoryLabel ?? '장소';
  const constraints = summarizeQueryConstraints(recommendation.query.query, recommendation.query.constraints);
  const constraintLine = constraints
    ? `조건은 ${constraints}로 이해했어요.`
    : '조건을 조금 더 붙이면 다시 좁혀볼게요.';

  return `MOYO\n"${location} 주변 ${category} 후보가 바로 나오지 않았어요.\n${constraintLine}\n조건을 하나 줄이거나, 가까운 역/동 이름을 더 구체적으로 말해주면 바로 다시 찾아볼게요."`;
}

function formatCategorizedRecommendationBubble(recommendation: MoyoPlaceRecommendationResult): string {
  const groupedPlaces = [...groupCardsByLabel(recommendation.cards).entries()]
    .map(([label, cards]) => {
      const lines = cards
        .map((card, index) => formatPlaceLine(card, index, false))
        .join('\n');
      // 그룹 헤더(한식/카페 등)에 어울리는 이모지 1개만 붙여 스캔성을 높인다.
      return `${withCategoryEmoji(label)}\n${lines}`;
    })
    .join('\n\n');

  const template = categorizedTemplates[recommendation.query.categoryLabel ?? ''];
  const intro = template
    ? `${formatSearchScope(recommendation)}\n${template.intro}`
    : `좋아요, ${formatSearchScope(recommendation)}\n한 종류만 고르면 심심해서 맛집, 카페, 산책, 놀거리를 나눴어요.`;
  const nextPrompt = template?.next ?? '모요야 이 후보들로 당일 여행 코스 짜줘';

  return `MOYO\n"${intro}\n\n카테고리별 추천\n${groupedPlaces}\n\n선택 포인트\n${formatSelectionNotes(recommendation)}\n\n다음 조건\n${nextPrompt}"`;
}

const categorizedTemplates: Record<string, { intro: string; next: string }> = {
  '맛집': {
    intro: '한 가지만 주면 심심하니까 한식·중식·일식·양식·분식·고기처럼 종류별로 나눠봤어요.',
    next: '모요야 이 중에서 한식만(또는 일식·중식·양식) 골라서 다시 추천해줘'
  },
  '회식·모임': {
    intro: '회식·모임에 좋게 단체 식당·고기·술집·2차 카페로 나눠봤어요.',
    next: '모요야 이 중에서 인원 많을 때 단체석 있는 곳으로 좁혀줘'
  },
  '산책': {
    intro: '걷기 좋게 공원·산책로·하천·둘레길로 나누고 쉬어갈 카페도 담았어요.',
    next: '모요야 이 중에서 평지로 걷기 편한 코스만 골라줘'
  },
  '데이트': {
    intro: '데이트 동선으로 분위기 맛집·감성 카페·전시·영화·야경을 나눠봤어요.',
    next: '모요야 이 후보들로 저녁 데이트 코스 짜줘'
  },
  '자전거': {
    intro: '자전거 타기 좋게 자전거길·라이딩 코스·대여소·라이딩 후 카페로 나눴어요.',
    next: '모요야 이 중에서 초보가 타기 좋은 평지 코스로 골라줘'
  }
};

function formatRecommendationIntro(recommendation: MoyoPlaceRecommendationResult, searchScope: string): string {
  const constraintSummary = summarizeQueryConstraints(recommendation.query.query, recommendation.query.constraints);
  const category = recommendation.query.categoryLabel ?? '장소';
  const location = recommendation.query.detectedLocation;
  const conditionLabel = formatConditionLabel(recommendation.query);

  if (recommendation.broadenedFromQuery && constraintSummary) {
    const broadScope = location && category ? `${location} ${category}` : conditionLabel;
    return `${searchScope}\n${constraintSummary} 조건으로 바로 잡히는 후보가 적어서 ${broadScope}까지 넓혀서 봤어요. 링크에서 사진과 후기를 같이 확인하면 좋아요.`;
  }

  if (constraintSummary) {
    if (recommendation.query.originLabels && recommendation.query.originLabels.length >= 2) {
      return `${searchScope}\n요청한 조건은 ${constraintSummary}${directionParticle(constraintSummary)} 반영했어요. ${conditionLabel} 후보 중에서 조건 단서가 있는 곳부터 앞에 뒀어요.`;
    }
    return `${searchScope}\n요청한 조건은 ${constraintSummary}${directionParticle(constraintSummary)} 반영했어요. ${conditionLabel} 후보 중에서 바로 비교하기 좋은 곳부터 골랐어요.`;
  }

  if (recommendation.query.originLabels && recommendation.query.originLabels.length >= 2) {
    return `${searchScope}\n서로 이동 부담이 한쪽으로 치우치지 않게 거리와 업종을 같이 봤어요.`;
  }

  if (category === '영화관') {
    return `${searchScope}\n영화관으로 확인되는 후보만 남겨서 엉뚱한 공연장이나 일반 문화시설은 빼고 봤어요.`;
  }

  return `${searchScope}\n거리, 주소, 업종이 바로 확인되는 후보부터 골랐어요.`;
}

function formatSelectionNotes(recommendation: MoyoPlaceRecommendationResult): string {
  const location = recommendation.query.detectedLocation ?? '요청 지역';
  const category = recommendation.query.categoryLabel ?? '장소';
  const distanceSummary = summarizeCardDistances(recommendation.cards, location, Boolean(recommendation.query.originLabels?.length));
  const categorySummary = summarizeCardCategories(recommendation.cards);
  const notes: string[] = [];

  if (recommendation.query.originLabels && recommendation.query.originLabels.length >= 2) {
    notes.push(`- ${recommendation.query.originLabels.join(', ')} 출발지 사이에서 이동 부담을 나눠 갖기 좋은 ${category} 후보`);
  } else {
    notes.push(`- ${location} 주변에서 바로 만나기 쉬운 ${category} 후보`);
  }

  if (distanceSummary) {
    notes.push(`- 거리 기준: ${distanceSummary}`);
  }

  if (categorySummary) {
    notes.push(`- 업종 단서: ${categorySummary}`);
  }

  const constraintSummary = summarizeQueryConstraints(recommendation.query.query, recommendation.query.constraints);
  if (constraintSummary) {
    notes.push(`- 요청 조건: ${constraintSummary}`);
  }

  return notes.join('\n');
}

function formatItineraryBubble(recommendation: MoyoItineraryRecommendationResult): string {
  if (recommendation.source === 'needs-clarification') {
    return `MOYO\n"${recommendation.reason}\n지역과 기간을 같이 알려주면 바로 코스로 짜줄게요."`;
  }

  const title = `${recommendation.query.region} ${recommendation.query.label} 여행 코스`;
  const days = recommendation.days
    .map((day) => {
      const slots = day.slots
        .map((slot) => `- ${slot.label}: ${formatLinkedTitle(slot.place)}\n  ${slot.place.subtitle}\n  ${slot.note}`)
        .join('\n');
      return recommendation.query.days > 1 ? `${day.day}일차\n${slots}` : slots;
    })
    .join('\n\n');
  const sourceText = recommendation.source === 'kakao-local'
    ? '실제 장소를 명소, 맛집, 카페, 야경으로 나눠 엮었어요.'
    : '명소, 맛집, 카페, 야경을 나눠 친구들이 움직이기 좋게 엮었어요.';

  return `MOYO\n"${sourceText}\n친구들이 같이 움직이기 좋게 너무 빡빡하지 않게 짰어요."\n\n${title}\n${days}\n\n코스 메모\n${recommendation.reason}\n\n다음 조건\n모요야 이 코스에서 비 오는 날 대체 코스도 짜줘`;
}

function nextPromptForQuery(query: MoyoPlaceRecommendationResult['query']): string {
  const queryText = `${query.query} ${(query.constraints ?? []).join(' ')}`;
  if (queryText.includes('주차장')) {
    return '모요야 주차 가능한 카페나 밥집도 같이 찾아줘';
  }
  if (queryText.includes('병원')) {
    return '모요야 지금 문 연 곳 위주로 다시 찾아줘';
  }
  if (queryText.includes('건물') || queryText.includes('빌딩')) {
    return '모요야 이 건물 근처에서 기다릴 카페도 찾아줘';
  }
  if (queryText.includes('영화관')) {
    return '모요야 여기 근처에서 밥 먹고 영화 볼 동선 짜줘';
  }
  if (queryText.includes('카페')) {
    if (queryText.includes('조용') || queryText.includes('콘센트') || queryText.includes('노트북') || queryText.includes('작업') || queryText.includes('오래')) {
      return '모요야 이 중에서 역에서 제일 가깝고 오래 앉기 좋은 곳으로 골라줘';
    }
    return '모요야 조용하고 콘센트 있는 카페 위주로 다시 찾아줘';
  }
  if (queryText.includes('빵집') || queryText.includes('베이커리') || queryText.includes('디저트')) {
    return '모요야 여기서 포장하기 좋은 빵집이랑 앉기 좋은 카페를 같이 찾아줘';
  }
  if (queryText.includes('맛집')) {
    return '모요야 웨이팅 적고 단체석 있는 곳으로 골라줘';
  }
  return '모요야 이 장소까지 가는 방법도 같이 알려줘';
}

function formatSearchScope(recommendation: MoyoPlaceRecommendationResult): string {
  const location = recommendation.query.detectedLocation;
  const category = recommendation.query.categoryLabel;
  if (recommendation.query.originLabels && recommendation.query.originLabels.length >= 2 && category) {
    return `${recommendation.query.originLabels.join(' · ')} 출발지를 기준으로 ${location ?? '중간권역'} 주변 ${category}${objectParticle(category)} 찾았어요.`;
  }
  if (location && category) {
    return `${location} 주변 ${category}${objectParticle(category)} 기준으로 찾았어요.`;
  }
  if (location) {
    return `${location} 주변 후보를 기준으로 찾았어요.`;
  }
  if (category) {
    return `${category} 후보를 기준으로 찾았어요.`;
  }
  return '채팅에서 말한 조건을 기준으로 찾았어요.';
}

function formatPlaceLine(
  card: NonNullable<MoyoPlaceRecommendationResult['cards']>[number],
  index: number,
  queryOrMidpoint: MoyoPlaceRecommendationResult['query'] | boolean
): string {
  const usesMidpoint = typeof queryOrMidpoint === 'boolean'
    ? queryOrMidpoint
    : Boolean(queryOrMidpoint.originLabels?.length);
  const meta = usesMidpoint ? card.meta.replace(/^(\d+m)/u, '중간점 기준 $1') : card.meta;
  const reason = typeof queryOrMidpoint === 'boolean'
    ? undefined
    : formatPlaceReason(card, queryOrMidpoint);
  return `${index + 1}. ${formatLinkedTitle(card)}\n   ${card.subtitle}\n   ${meta}${reason ? `\n   추천 이유: ${reason}` : ''}`;
}

function formatLinkedTitle(card: NonNullable<MoyoPlaceRecommendationResult['cards']>[number]): string {
  return card.url ? `[${card.title}](${card.url})` : card.title;
}

function formatConditionLabel(query: MoyoPlaceRecommendationResult['query']): string {
  const category = query.categoryLabel ?? '장소';
  const location = query.detectedLocation;
  const queryText = `${query.query} ${(query.constraints ?? []).join(' ')}`;
  if ((queryText.includes('조용') && queryText.includes('콘센트') && category === '카페') || query.query.includes('조용한 콘센트 카페')) {
    return location ? `${location} 조용한 콘센트 카페` : '조용한 콘센트 카페';
  }
  if ((queryText.includes('오래 머물기') || queryText.includes('오래앉') || queryText.includes('오래있')) && category === '카페') {
    return location ? `${location} 오래 머물기 좋은 카페` : '오래 머물기 좋은 카페';
  }
  if ((queryText.includes('조용') && category === '카페') || query.query.includes('조용한 카페')) {
    return location ? `${location} 조용한 카페` : '조용한 카페';
  }
  if (location && category) {
    return `${location} ${category}`;
  }
  return query.query;
}

function formatPlaceReason(
  card: NonNullable<MoyoPlaceRecommendationResult['cards']>[number],
  query: MoyoPlaceRecommendationResult['query']
): string {
  const parts: string[] = [];
  const notes: string[] = [];
  const queryText = `${query.query} ${(query.constraints ?? []).join(' ')}`;
  const distance = distanceLabelFromMeta(card.meta);
  const location = query.originLabels && query.originLabels.length >= 2 ? '중간점' : query.detectedLocation;
  if (distance && location) {
    parts.push(`${location}에서 ${distance} 거리`);
  } else if (distance) {
    parts.push(`${distance} 거리`);
  }

  const category = leafCategoryFromMeta(card.meta, card.title);
  if (category && !isGenericCategory(category)) {
    parts.push(`업종은 ${category} 계열`);
  }

  if (queryText.includes('콘센트') && includesAnyText(`${card.title} ${card.subtitle} ${card.meta}`, ['콘센트', '스터디', '작업', '워크', '라운지'])) {
    notes.push('작업/콘센트 조건과 잘 맞는 이름 단서가 있어요');
  }
  if (includesAnyText(queryText, ['오래 머물기', '오래앉', '오래있']) && includesAnyText(`${card.title} ${card.subtitle} ${card.meta}`, ['라운지', '북카페', '스터디', '테마카페', '장소대여'])) {
    notes.push('오래 머물기 좋은 공간 단서가 있어요');
  }

  if (parts.length === 0) {
    return notes.length > 0
      ? notes.join('. ')
      : `${query.categoryLabel ?? '요청한 장소'} 조건에 맞는 후보예요`;
  }

  return [formatFactSentence(parts), ...notes].join('. ');
}

function formatFactSentence(parts: string[]): string {
  const last = parts[parts.length - 1];
  const prefix = parts.slice(0, -1).join('이고 ');
  const ending = last.endsWith('계열') ? '이에요' : '예요';
  return prefix ? `${prefix}이고 ${last}${ending}` : `${last}${ending}`;
}

function summarizeQueryConstraints(query: string, structuredConstraints: string[] = []): string {
  if (structuredConstraints.length > 0) {
    return uniqueStrings(structuredConstraints).join(', ');
  }

  const constraints = [
    { keywords: ['조용'], label: '조용한 분위기' },
    { keywords: ['콘센트', '노트북', '작업', '공부'], label: '작업/콘센트' },
    { keywords: ['후기좋', '리뷰'], label: '후기 좋은 곳' },
    { keywords: ['주차'], label: '주차 편한 곳' },
    { keywords: ['동선'], label: '이동 동선' },
    { keywords: ['단체', '회식', '모임'], label: '여럿이 가기 좋은 곳' },
    { keywords: ['밤', '야경'], label: '저녁/야경' },
    { keywords: ['비', '실내'], label: '실내 위주' },
    { keywords: ['아이', '부모님'], label: '동행자 배려' }
  ]
    .filter((constraint) => includesAnyText(query, constraint.keywords))
    .map((constraint) => constraint.label);

  return uniqueStrings(constraints).join(', ');
}

function summarizeCardDistances(
  cards: NonNullable<MoyoPlaceRecommendationResult['cards']>,
  location: string,
  usesMidpoint: boolean
): string {
  const distances = cards
    .map((card) => distanceNumberFromMeta(card.meta))
    .filter((distance): distance is number => Number.isFinite(distance));
  if (distances.length === 0) {
    // 폴백 카드처럼 실제 거리 데이터가 없으면 "거리 기준" 줄을 만들지 않는다(빈 문구 방지).
    return '';
  }

  const nearest = Math.min(...distances);
  const farthest = Math.max(...distances);
  const origin = usesMidpoint ? '중간점' : location;
  return nearest === farthest
    ? `${origin} 기준 ${nearest}m 거리의`
    : `${origin} 기준 ${nearest}m~${farthest}m 거리의`;
}

function summarizeCardCategories(cards: NonNullable<MoyoPlaceRecommendationResult['cards']>): string {
  const categories = uniqueStrings(cards
    .map((card) => leafCategoryFromMeta(card.meta, card.title))
    .filter((category): category is string => Boolean(category) && !isGenericCategory(category as string)))
    .slice(0, 3);
  return categories.length > 0 ? `${categories.join(', ')} 성격의` : '';
}

/** 폴백 카드의 일반 플레이스홀더 메타('추천 후보' 등)는 업종 단서로 쓰지 않는다. */
function isGenericCategory(category: string): boolean {
  return ['추천 후보', '후보', '추천', '중간권역 후보', '중간권역'].includes(category.trim());
}

function distanceLabelFromMeta(meta: string): string | undefined {
  const distance = distanceNumberFromMeta(meta);
  return Number.isFinite(distance) ? `${distance}m` : undefined;
}

function distanceNumberFromMeta(meta: string): number {
  const match = meta.match(/^(\d+)m/u);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
}

function leafCategoryFromMeta(meta: string, title?: string): string | undefined {
  const categoryText = meta.replace(/^\d+m\s*·\s*/u, '').replace(/^거리 정보 없음\s*·\s*/u, '');
  const parts = categoryText.split('>').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) {
    return undefined;
  }
  // 카카오 카테고리 말단이 브랜드명(상호에 포함, 예: "…>커피전문점>메가MGC커피")이면
  // 업종 대신 한 단계 위의 실제 분류("커피전문점")를 쓴다.
  let index = parts.length - 1;
  if (title) {
    const compactTitle = title.replace(/\s/gu, '');
    while (index > 0 && compactTitle.includes(parts[index].replace(/\s/gu, ''))) {
      index -= 1;
    }
  }
  return parts[index];
}

function groupCardsByLabel(cards: NonNullable<MoyoPlaceRecommendationResult['cards']>): Map<string, NonNullable<MoyoPlaceRecommendationResult['cards']>> {
  const grouped = new Map<string, NonNullable<MoyoPlaceRecommendationResult['cards']>>();
  for (const card of cards) {
    const label = card.groupLabel ?? '추천';
    grouped.set(label, [...(grouped.get(label) ?? []), card]);
  }
  return grouped;
}

function includesAnyText(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

/**
 * 카페 추천 쿼리에 그룹 취향 단서를 끼워, 취향에 맞는 후보 자체를 검색해 오게 한다.
 * 카페 질의에만 적용(맛집 종류별 분리·중간지점은 건드리지 않음). 이미 단서가 있으면 중복 주입 안 함.
 */
function augmentCafeQueryWithGroupTaste(userText: string, preferences: MemberPreference[]): string {
  const compact = userText.replace(/\s/gu, '');
  const isCafeQuery = compact.includes('카페') || compact.includes('커피');
  const isMidpoint = compact.includes('중간') || compact.includes('사이');
  if (!isCafeQuery || isMidpoint || preferences.length === 0) {
    return userText;
  }
  const missing = groupTasteSearchCues(preferences).filter((cue) => !compact.includes(cue));
  if (missing.length === 0) {
    return userText;
  }
  // "…카페/커피…" 바로 앞에 취향 단서를 끼운다.
  return userText.replace(/(카페|커피)/u, `${missing.join(' ')} $1`);
}

/**
 * 이미 다녀온 장소를 추천 결과에서 제거한다(이름 기준 느슨한 매칭).
 * 남는 후보가 없을 수도 있다(호출부가 그 경우 원본 유지 + 거짓 주장 회피를 처리).
 */
function excludeVisitedCards<T extends { title: string }>(cards: T[], visits: PlaceMemory[]): T[] {
  if (visits.length === 0 || cards.length === 0) {
    return cards;
  }
  const visitedKeys = visits.map((visit) => normalizePlaceName(visit.name)).filter((key) => key.length >= 2);
  if (visitedKeys.length === 0) {
    return cards;
  }
  return cards.filter((card) => {
    const title = normalizePlaceName(card.title);
    return !visitedKeys.some((key) => title.includes(key) || key.includes(title));
  });
}

/** 장소명 비교용 정규화: 공백 제거 + 지점·점 등 흔한 꼬리표 제거. */
function normalizePlaceName(name: string): string {
  return name
    .replace(/\s/gu, '')
    .replace(/(본점|지점|점|店)$/u, '')
    .toLowerCase();
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}

function objectParticle(text: string): '을' | '를' {
  const lastChar = text.charCodeAt(text.length - 1);
  if (lastChar < 0xac00 || lastChar > 0xd7a3) {
    return '를';
  }

  return (lastChar - 0xac00) % 28 === 0 ? '를' : '을';
}

function directionParticle(text: string): '으로' | '로' {
  const lastChar = text.charCodeAt(text.length - 1);
  if (lastChar < 0xac00 || lastChar > 0xd7a3) {
    return '로';
  }

  const jong = (lastChar - 0xac00) % 28;
  return jong === 0 || jong === 8 ? '로' : '으로';
}
