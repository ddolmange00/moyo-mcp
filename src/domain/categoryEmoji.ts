/**
 * 카테고리/그룹 라벨 텍스트에 어울리는 이모지 하나를 돌려준다(없으면 빈 문자열).
 * "라벨당 1개"만 박아 스캔성을 높이되 산만하지 않게 하는 용도.
 */
const EMOJI_RULES: Array<{ emoji: string; keywords: string[] }> = [
  { emoji: '🍚', keywords: ['한식'] },
  { emoji: '🥢', keywords: ['중식', '중국'] },
  { emoji: '🍣', keywords: ['일식', '스시', '초밥'] },
  { emoji: '🍝', keywords: ['양식', '이탈리', '파스타', '레스토랑'] },
  { emoji: '🍢', keywords: ['분식', '간식'] },
  { emoji: '🥩', keywords: ['고기', '구이', '삼겹', '고깃', '정육'] },
  { emoji: '☕', keywords: ['카페', '커피', '라운지'] },
  { emoji: '🥐', keywords: ['빵', '베이커리', '제과'] },
  { emoji: '🍰', keywords: ['디저트', '케이크'] },
  { emoji: '🍻', keywords: ['회식', '모임'] },
  { emoji: '🍺', keywords: ['술집', '호프', '맥주', '펍', '이자카야', '포차'] },
  { emoji: '🍷', keywords: ['와인'] },
  { emoji: '🚲', keywords: ['자전거', '라이딩', '따릉이'] },
  { emoji: '💕', keywords: ['데이트'] },
  { emoji: '🌳', keywords: ['산책', '공원', '둘레', '하천', '걷기'] },
  { emoji: '🎨', keywords: ['전시', '미술', '갤러리', '박물관'] },
  { emoji: '🎬', keywords: ['영화', '극장', '시네마'] },
  { emoji: '🎤', keywords: ['노래방'] },
  { emoji: '🎳', keywords: ['볼링'] },
  { emoji: '📸', keywords: ['명소', '관광', '전망', '야경'] },
  { emoji: '🌸', keywords: ['벚꽃', '꽃구경', '봄꽃', '나들이'] },
  { emoji: '💊', keywords: ['약국'] },
  { emoji: '🏥', keywords: ['병원', '의원', '진료'] },
  { emoji: '🅿️', keywords: ['주차'] },
  { emoji: '🎁', keywords: ['선물', '소품'] },
  { emoji: '🍽️', keywords: ['맛집', '식당', '음식', '밥집'] }
];

export function categoryEmoji(label: string | undefined): string {
  if (!label) {
    return '';
  }
  for (const rule of EMOJI_RULES) {
    if (rule.keywords.some((keyword) => label.includes(keyword))) {
      return rule.emoji;
    }
  }
  return '';
}

/** 라벨 앞에 이모지를 붙인다(매칭 없으면 라벨 그대로, fallback 지정 가능). */
export function withCategoryEmoji(label: string, fallback = ''): string {
  const emoji = categoryEmoji(label) || fallback;
  return emoji ? `${emoji} ${label}` : label;
}
