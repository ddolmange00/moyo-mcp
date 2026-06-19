import { type Moyo } from './moyo.js';

export type SmalltalkKind =
  | 'greeting'
  | 'thanks'
  | 'affection'
  | 'laugh'
  | 'bored'
  | 'wellbeing'
  | 'pitch'
  | 'identity'
  | 'meetupPlace'
  | 'meetupTime'
  | 'farewell'
  | 'cheer'
  | 'help'
  | 'weather';

const smalltalkRules: Array<{ kind: SmalltalkKind; cues: string[] }> = [
  { kind: 'pitch', cues: ['특별', '뭐가달라', '뭐가다른', '다른거랑', '다른ai', '다른에이아이', '다른mcp', '다른봇', '뭐잘해', '뭐잘하', '소개해', '자기소개', '왜써', '왜너', '왜널', '장점', '자랑', '차별', '강점'] },
  { kind: 'meetupPlace', cues: ['어디서볼', '어디서만날', '어디서보', '어디서모', '어디로볼', '어디로모', '장소어디', '어디서모일'] },
  { kind: 'meetupTime', cues: ['몇시에', '몇시쯤', '시간은', '몇시가', '몇시로', '언제볼', '언제모', '몇시에볼'] },
  { kind: 'thanks', cues: ['고마워', '고맙', '감사', 'ㄳ', '땡큐', '쌩큐'] },
  { kind: 'cheer', cues: ['화이팅', '파이팅', '힘내', '응원', '아자아자'] },
  { kind: 'farewell', cues: ['잘자', '굿밤', '자야겠', '들어가볼', '바이', '빠이', '굿나잇', '잘있어'] },
  { kind: 'affection', cues: ['사랑해', '좋아해', '귀여워', '최고', '짱이야', '예뻐', '멋져', '보고싶', '보고팠'] },
  { kind: 'identity', cues: ['이름이뭐', '넌누구', '너누구', '누구야', '뭐하는', '모요가뭐', '정체', '너뭐야'] },
  { kind: 'help', cues: ['도와줘', '뭐할수있', '뭐가능', '뭐해줄', '기능', '사용법', '어떻게써', '메뉴얼', '뭐시킬'] },
  { kind: 'weather', cues: ['날씨', '비와', '비온', '더워', '추워', '미세먼지'] },
  { kind: 'bored', cues: ['심심', '노잼', '재미없', '할거없', '뭐하지', '뭐하고놀'] },
  { kind: 'wellbeing', cues: ['뭐해', '뭐하니', '자니', '잘있었', '잘지냈', '바빠'] },
  { kind: 'laugh', cues: ['ㅋㅋ', 'ㅎㅎ', 'ㅋ ㅋ', '키키', '하하'] },
  { kind: 'greeting', cues: ['안녕', '하이', 'ㅎㅇ', '안뇽', '좋은아침', '굿모닝', '하잉', '방가'] }
];

/** 인사·감사·애정·잡담 등 친근한 펫 잡담 의도를 감지한다. 아니면 null. */
export function detectSmalltalk(compactText: string): SmalltalkKind | null {
  for (const rule of smalltalkRules) {
    if (rule.cues.some((cue) => compactText.includes(cue.replace(/\s/g, '')))) {
      return rule.kind;
    }
  }
  return null;
}

/** MOYO 캐릭터로 따뜻하게 답한다. 같은 종류라도 성장도에 따라 살짝 달라진다. */
export function smalltalkReply(kind: SmalltalkKind, moyo: Moyo): string {
  const pick = (options: string[]): string => options[moyo.experience % options.length];

  switch (kind) {
    case 'greeting':
      return pick([
        '안녕하세요! 🌱 모요예요. 필요할 때 "모요야" 하고 불러주면 톡 나타나요. 맛집·약속·생일 뭐든 도와줄게요!',
        '안녕! 😊 모요 여기 있어요. 어디 갈지 고민되면 지역만 알려줘요, 바로 골라줄게요.',
        '반가워요! 모요는 불러줄 때마다 무럭무럭 자라요. 오늘은 뭐 할까요?'
      ]);
    case 'thanks':
      return pick([
        '헤헤 도움이 됐다니 좋아요. 또 필요하면 언제든 모요 불러줘요!',
        '천만에요! 😊 이런 거라면 얼마든지요. 다음엔 또 어디 찾아줄까요?'
      ]);
    case 'affection':
      return pick([
        '저도 좋아요! 💚 여러분 덕분에 모요가 무럭무럭 자라고 있어요.',
        '꺄 부끄러워요 🌸 사랑 받은 만큼 더 잘 챙겨줄게요!'
      ]);
    case 'laugh':
      return pick([
        'ㅎㅎ 뭐가 그렇게 재밌어요? 저도 같이 웃을래요!',
        '키키 단톡방 분위기 좋네요 🌱 이런 날 갈만한 곳 추천해줄까요?'
      ]);
    case 'bored':
      return pick([
        '심심해요? 지역만 알려주면 갈만한 곳이나 놀거리 잔뜩 찾아줄게요!',
        '그럼 우리 나들이 코스 짤까요? "○○ 데이트 코스"나 "○○ 산책코스"처럼 불러줘요 🌿'
      ]);
    case 'wellbeing':
      return pick([
        '저는 단톡방에서 추억 먹으면서 잘 지내요 🌱 여러분은 오늘 어때요?',
        `지금 Lv ${moyo.level} ${moyo.stage}예요. 불러줄수록 더 자라요. 오늘은 뭐 도와줄까요?`
      ]);
    case 'pitch':
      return [
        '저는 그냥 검색봇이 아니에요 🌱 모요가 특별한 건요:',
        '🧭 우리를 아는 추천 — 단톡방이 함께 다녀온 곳을 기억했다가 다음 추천에 엮어줘요. 1:1 AI는 못 하는 일이에요.',
        '👥 그룹 취향 — 멤버별 취향을 모아 아무도 소외되지 않게 골라줘요(완벽히 맞는 곳이 없어도 0이 안 나와요).',
        '🗺️ 추억 지도 — 함께 다녀온 곳을 한 장의 지도로 그려줘요.',
        '🐣 그리고 부를수록 추억을 먹고 자라는 펫이라, 우리 단톡방만의 모요가 돼요.',
        '걱정 마요 — 저는 "모요야" 하고 불러줄 때만 답하고, 여러분이 직접 알려준 것만 기억해요. 단톡방을 몰래 들여다보지 않아요. 🙆'
      ].join('\n');
    case 'identity':
      return '저는 모요예요 🌱 단톡방에 사는 AI 펫이고, 불러줄수록 추억을 먹고 자라요. 맛집·중간지점·약속·생일·추억까지 챙겨주고, 무엇보다 우리가 함께 다녀온 곳과 멤버 취향을 기억해서 추천해주는 게 특기예요!';
    case 'meetupPlace':
      return '어디서 만날지 정할 땐 "다같이 중간에서 만날 카페"처럼 불러줘요 — 멤버 위치로 중간지점을 잡아줄게요! 아니면 "강남 카페"처럼 지역을 말해줘도 바로 골라드려요.';
    case 'meetupTime':
      return '시간은 단톡방에서 정해서 "토요일 저녁 7시 강남에서 보자"처럼 말해주면, 제가 약속 초안으로 깔끔하게 정리하고 그날 장소까지 찾아줄게요!';
    case 'farewell':
      return pick([
        '잘 자요 🌙 모요도 방에서 코- 잘게요. 내일 또 불러줘요!',
        '들어가요~ 오늘도 단톡방 지켜줘서 고마워요 🌱 다음에 또 만나요!'
      ]);
    case 'cheer':
      return pick([
        '화이팅! 💪 모요가 응원해요. 약속이든 맛집이든 필요하면 바로 불러줘요!',
        '아자아자! 🌟 잘 될 거예요. 모요는 늘 여기 있을게요.'
      ]);
    case 'weather':
      return '날씨는 제가 잘 몰라요 😅 대신 비 오면 실내 놀거리, 맑으면 산책·자전거 코스를 추천해줄게요. 지역만 알려줘요!';
    case 'help':
    default:
      return [
        '저를 이렇게 불러보세요 🌱',
        '· 장소: "강남 맛집 추천" · "성수 카페" · "정자역 회기역 중간 카페"',
        '· 테마: "잠실 데이트 코스" · "남산 산책코스" · "여의도 자전거 코스" · "강남 회식 장소"',
        '· 기억: "지현이는 조용한 카페 좋아해" · "우리 어제 성수 갔었어" · "우리 추억 지도 보여줘"',
        '· 약속조율: 각자 "나 토요일 가능해" → "약속 언제가 좋아?"로 최적 날짜 자동 선정',
        '· 챙김: "민수 생일 8월 12일로 기억해줘" · "집사 랭킹"',
        '· 돌봄: "밥 줘" · "산책 가자"'
      ].join('\n');
  }
}
