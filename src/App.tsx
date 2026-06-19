import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cake,
  Camera,
  Bed,
  ChevronLeft,
  Droplets,
  Flower2,
  Footprints,
  Gift,
  HandHeart,
  Heart,
  Image,
  MapPin,
  MoreHorizontal,
  MessageCircle,
  Plus,
  PartyPopper,
  Ribbon,
  Send,
  Shirt,
  ShowerHead,
  Sparkles,
  Smartphone,
  Sprout,
  Utensils
} from 'lucide-react';
import {
  addBirthday,
  addEvent,
  applyRoomTimePassage,
  askMemory,
  createMoyo,
  equipDecoration,
  formatDate,
  gainExperience,
  getCelebrations,
  performCareAction,
  type CareAction,
  type Decoration,
  type Moyo,
  type MoyoChatInput,
  type MoyoChatResult
} from './domain/moyo';
import { talkToMoyoWithRecommendations, type EnhancedMoyoChatResult } from './services/moyoChatService';
import type { MoyoPlaceRecommendationResult } from './services/placeRecommendation';
import { getPlatformSupportMatrix } from './platform/platformSupport';

const demoDate = '2026-08-12';
const initialMoyo = createMoyo('kakao-room-moyo', '2026-08-01');
const platformSupport = getPlatformSupportMatrix();
const demoParticipants = ['민수', '지현', '대표님'];
const demoLocationHints = ['대표님: 정자역', '민수: 별내역', '지현: 망우역'];

const decorationLabels: Record<Decoration, string> = {
  ribbon: '리본',
  hat: '모자',
  flower: '꽃'
};

const careActionLabels: Record<CareAction, string> = {
  feed: '밥 주기',
  water: '물 주기',
  walk: '산책',
  wash: '씻기기',
  play: '놀아주기',
  pet: '쓰다듬기',
  sleep: '재워주기'
};

interface RecentChatCall {
  text: string;
  intent: MoyoChatResult['intent'];
  xpDelta: number;
  impactText: string;
  stateChanged: boolean;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'moyo';
  name: string;
  text: string;
  cards?: NonNullable<EnhancedMoyoChatResult['cards']>;
}

interface RoomActivity {
  id: string;
  action: CareAction;
  label: string;
  xpDelta: number;
  impactText: string;
}

function App() {
  const [moyo, setMoyo] = useState<Moyo>(initialMoyo);
  const [phoneView, setPhoneView] = useState<'chat' | 'room'>('chat');
  const [status, setStatus] = useState('단톡방이 만들어지고 MOYO가 태어났어요.');
  const [memoryAnswer, setMemoryAnswer] = useState('MOYO가 아직 질문을 기다리고 있어요.');
  const [birthdayRegistered, setBirthdayRegistered] = useState(false);
  const [tripRegistered, setTripRegistered] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatBubble, setChatBubble] = useState(
    'MOYO\n"장소와 조건을 말해주면 바로 비교할 수 있는 후보를 말랑하게 골라줄게요.\n건물, 극장, 카페, 맛집을 물어보면 위치를 확인하고 답할게요."'
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { id: 'seed-user-midpoint', sender: 'user', name: '대표님', text: '모요야 강남이랑 홍대 중간 맛집 추천해줘' },
    {
      id: 'seed-moyo-midpoint',
      sender: 'moyo',
      name: 'MOYO',
      text: '좋아요, 강남 · 홍대 출발지를 기준으로 합정 주변 맛집을 찾았어요.\n\n추천 장소\n1. 합정 말랑식당\n   강남-홍대 중간 후보\n   추천 이유: 두 역 사이에서 만나기 쉬운 위치예요\n2. 상수 포근카페\n   조용한 대화 후보\n   추천 이유: 식사 뒤 이동하기 좋은 카페예요\n3. 당산 새싹라운지\n   인원 많은 모임 후보\n   추천 이유: 단톡방 인원이 많을 때 쓰기 좋아요\n\n선택 포인트\n- 강남과 홍대 사이 이동 부담을 나눠 갖기 좋은 후보\n- 식사 뒤 카페까지 이어가기 쉬운 동선\n\n다음 조건\n모요야 웨이팅 적고 단체석 있는 곳으로 다시 골라줘'
    }
  ]);
  const [recentChats, setRecentChats] = useState<RecentChatCall[]>([]);
  const [lastPlaceQuery, setLastPlaceQuery] = useState<MoyoPlaceRecommendationResult['query'] | null>(null);
  const [roomAction, setRoomAction] = useState<CareAction | 'idle'>('idle');
  const [roomTarget, setRoomTarget] = useState<CareAction | 'idle'>('idle');
  const [roomActivityLog, setRoomActivityLog] = useState<RoomActivity[]>([]);
  const [roomTimeNotice, setRoomTimeNotice] = useState('');
  const [isChatPending, setIsChatPending] = useState(false);
  const messageListRef = useRef<HTMLDivElement | null>(null);

  const celebrations = useMemo(() => getCelebrations(moyo, demoDate), [moyo]);
  const xpInLevel = moyo.experience % 100;
  const lastChat = recentChats[0];
  const moyoClassName = buildMoyoCreatureClassName(moyo, lastChat?.intent);
  const roomHabitatClassName = buildRoomHabitatClassName(moyo, roomTarget, roomAction);
  const roomTargetClassName = buildRoomTargetClassName(roomTarget);
  const roomIdleClassName = roomAction === 'idle' && roomTarget === 'idle' ? 'room-idle-roam' : '';
  const roomSpeech = roomSpeechForAction(roomAction, status);
  const isPhoneOnlyMode = typeof window !== 'undefined' && window.location.pathname === '/phone';

  useEffect(() => {
    if (!isPhoneOnlyMode || phoneView !== 'chat') {
      return;
    }

    const messageList = messageListRef.current;
    if (!messageList) {
      return;
    }

    messageList.scrollTop = messageList.scrollHeight;
  }, [chatMessages.length, phoneView, isPhoneOnlyMode]);

  useEffect(() => {
    if (roomAction === 'idle' && roomTarget === 'idle') {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setRoomAction('idle');
      setRoomTarget('idle');
    }, 1800);

    return () => window.clearTimeout(timeoutId);
  }, [roomAction, roomTarget]);

  const runCareAction = (action: CareAction) => {
    const result = performCareAction(moyo, action, demoDate);
    setMoyo(result.moyo);
    setStatus(result.message);
  };

  const runRoomCareAction = (action: CareAction) => {
    const beforeMoyo = moyo;
    const result = performCareAction(beforeMoyo, action, demoDate);
    const impact = buildInteractionImpact(beforeMoyo, result.moyo);

    setMoyo(result.moyo);
    setStatus(result.message);
    if (result.allowed) {
      setRoomAction(action);
      setRoomTarget(action);
      setRoomActivityLog((current) => [
        {
          id: `${action}-${Date.now()}`,
          action,
          label: careActionLabels[action],
          xpDelta: result.moyo.experience - beforeMoyo.experience,
          impactText: impact.text
        },
        ...current
      ].slice(0, 4));
    }
  };

  const openMoyoRoom = () => {
    const passage = applyRoomTimePassage(moyo, demoDate);
    setMoyo(passage.moyo);
    setStatus(passage.moodText);
    setRoomAction('idle');
    setRoomTarget('idle');
    setRoomTimeNotice(passage.daysPassed > 0 ? `${passage.daysPassed}일 동안 방에서 지냈어요` : '');
    setPhoneView('room');
  };

  const runChatCall = async (text: string) => {
    const normalizedText = text.trim();
    if (!normalizedText || isChatPending) {
      return;
    }

    setIsChatPending(true);
    setChatMessages((current) => [
      ...current,
      { id: `user-${Date.now()}-${current.length}`, sender: 'user', name: '대표님', text: normalizedText }
    ]);

    try {
      const beforeMoyo = moyo;
      const chatRequest = {
        roomId: moyo.roomId,
        userText: normalizedText,
        today: demoDate,
        participants: demoParticipants,
        locationHints: demoLocationHints,
        previousPlaceQuery: lastPlaceQuery ?? undefined
      };
      const result = isPhoneOnlyMode
        ? await talkToMoyoWithServerFallback(beforeMoyo, chatRequest)
        : await talkToMoyoWithRecommendations(beforeMoyo, chatRequest, {
          restApiKey: ''
        });
      const impact = buildInteractionImpact(beforeMoyo, result.updatedMoyo);
      setMoyo(result.updatedMoyo);
      setChatBubble(result.bubbleText);
      setStatus(`${normalizedText} 호출로 +${result.xpDelta} XP`);
      if (result.placeQuery && !result.placeQuery.needsClarification) {
        setLastPlaceQuery(result.placeQuery);
      }
      setChatMessages((current) => [
        ...current,
        {
          id: `moyo-${Date.now()}-${current.length}`,
          sender: 'moyo',
          name: 'MOYO',
          text: stripMoyoLabel(result.bubbleText),
          cards: result.cards ?? []
        }
      ]);
      setRecentChats((current) => [
        {
          text: normalizedText,
          intent: result.intent,
          xpDelta: result.xpDelta,
          impactText: impact.text,
          stateChanged: impact.stateChanged
        },
        ...current
      ].slice(0, 5));
    } finally {
      setIsChatPending(false);
    }
  };

  const submitChat = () => {
    if (isChatPending) {
      return;
    }

    const text = chatInput;
    setChatInput('');
    void runChatCall(text);
  };

  const registerBirthday = () => {
    if (birthdayRegistered) {
      setStatus('민수님의 생일은 이미 MOYO가 기억하고 있어요.');
      return;
    }

    setMoyo(addBirthday(moyo, { id: 'minsu', name: '민수', date: demoDate }));
    setBirthdayRegistered(true);
    setStatus('민수님의 생일을 저장했어요.');
  };

  const registerTrip = () => {
    if (tripRegistered) {
      setStatus('부산 여행은 이미 추억 타임라인에 있어요.');
      return;
    }

    setMoyo(
      addEvent(moyo, {
        id: 'busan-trip',
        title: '부산 여행',
        date: demoDate,
        type: 'trip',
        participants: 8,
        photoCount: 42
      })
    );
    setTripRegistered(true);
    setStatus('부산 여행을 추억으로 저장했어요.');
  };

  const equip = (decoration: Decoration) => {
    setMoyo(equipDecoration(moyo, decoration));
    setStatus(`${decorationLabels[decoration]}을 장착했어요.`);
  };

  return (
    <main className={isPhoneOnlyMode ? 'app-shell virtual-phone-app' : 'app-shell'} aria-label={isPhoneOnlyMode ? '가상 핸드폰 카카오톡 환경' : undefined}>
      <section className="kakao-demo-panel" aria-label={isPhoneOnlyMode ? '실제 카카오톡 단톡방 시뮬레이터' : '카카오톡 채팅방 데모'}>
        <div className="section-heading kakao-demo-copy">
          <h2>카카오톡 안의 MOYO</h2>
          <p>채팅방에서는 말풍선으로 답하고, 버튼을 누르면 MOYO 방으로 화면이 전환됩니다.</p>
        </div>

        <div className="phone-shell" aria-label="MOYO 카카오톡 모바일 화면">
          <div className="virtual-phone-island" aria-hidden="true" />
          {phoneView === 'chat' ? (
            <div className="kakao-chat-screen">
              <div className="kakao-statusbar">
                <span>9:41</span>
                <span>LTE 100%</span>
              </div>
              <div className="kakao-chat-header">
                <button className="icon-only" type="button" aria-label="뒤로">
                  <ChevronLeft />
                </button>
                <div>
                  <h2>MOYO 단톡방</h2>
                  <span>민수, 지현, 대표님, MOYO</span>
                </div>
                <button className="icon-only" type="button" aria-label="더보기">
                  <MoreHorizontal />
                </button>
              </div>

              <div className="kakao-message-list" ref={messageListRef} aria-busy={isChatPending}>
                <ChatNotice text="MOYO가 단톡방의 추억을 먹고 자라기 시작했어요." />
                {chatMessages.map((message) => (
                  message.sender === 'user'
                    ? <UserBubble key={message.id} name={message.name} text={message.text} />
                    : <MoyoChatBubble key={message.id} text={message.text} cards={message.cards ?? []} />
                ))}
              </div>
              <div className="kakao-action-card" aria-label="MOYO 방 진입">
                <strong>MOYO 방</strong>
                <p>밥, 물, 산책, 재워주기는 채팅 도배 없이 방 안에서만 실행돼요.</p>
                <button type="button" onClick={openMoyoRoom}>
                  MOYO 방 열기
                </button>
              </div>

              {!isPhoneOnlyMode && (
                <div className="quick-chip-row" aria-label="장소 빠른 질문">
                  <button type="button" onClick={() => void runChatCall('모요야 부산 핫플 놀러갈만한 곳 추천해줘')}>핫플</button>
                  <button type="button" onClick={() => void runChatCall('모요야 부산 당일 여행 코스 짜줘')}>여행코스</button>
                  <button type="button" onClick={() => void runChatCall('모요야 동대문구 정자 사이 중간지점에서 영화 볼만한 곳 알려줘')}>영화관</button>
                  <button type="button" onClick={() => void runChatCall('모요야 성수 근처 카페 추천해줘')}>카페</button>
                  <button type="button" onClick={() => void runChatCall('모요야 성수동 디올 건물 찾아줘')}>건물</button>
                  <button type="button" onClick={() => void runChatCall('모요야 판교 근처 주차장 찾아줘')}>주차장</button>
                  <button type="button" onClick={() => void runChatCall('모요야 종로 근처 병원 알려줘')}>병원</button>
                  <button type="button" onClick={() => void runChatCall('모요야 안경 쓰고 후드티 입은 스타일로 꾸며줘')}>꾸미기</button>
                </div>
              )}
              <form
                className="kakao-inputbar"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitChat();
                }}
              >
                <Plus />
                <input
                  aria-label="채팅 메시지 입력"
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder="모요야 성수 근처 카페 추천해줘"
                  disabled={isChatPending}
                />
                <button className="icon-only send-button" type="submit" aria-label="전송" disabled={isChatPending}>
                  <Send />
                </button>
              </form>
            </div>
          ) : (
            <div className="kakao-room-screen">
              <div className="kakao-room-header">
                <button className="icon-text-button" type="button" onClick={() => setPhoneView('chat')}>
                  <ChevronLeft />
                  채팅방으로 돌아가기
                </button>
                <h2>MOYO 방</h2>
              </div>
              <p className="kakao-room-caption">말랑한 방에서 MOYO가 움직이고 있어요.</p>
              <div className="phone-pet-stage">
                <div className={roomHabitatClassName} aria-label="MOYO 생활 공간">
                  <div className="room-speech" aria-label="MOYO 말풍선">{roomSpeech}</div>
                  {roomTimeNotice && <div className="room-time-notice">{roomTimeNotice}</div>}
                  <div className="room-footprints" aria-label="방 안을 돌아다니는 MOYO 발자국" aria-hidden={false}>
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="room-roam-path" aria-label="MOYO 자율 이동 경로">
                    <span />
                    <span />
                    <span />
                  </div>
                  <button className={roomPropClassName('room-bed', roomTarget, 'sleep')} type="button" onClick={() => runRoomCareAction('sleep')}><span>포근 침대</span></button>
                  <button className={roomPropClassName('room-food-bowl', roomTarget, 'feed')} type="button" onClick={() => runRoomCareAction('feed')}>
                    <span>밥그릇</span>
                  </button>
                  {moyo.hunger <= 40 && <i className="room-prop-state room-food-state" aria-label="배고픔이 낮아 비어 보이는 밥그릇" />}
                  <button className={roomPropClassName('room-water-bowl', roomTarget, 'water')} type="button" onClick={() => runRoomCareAction('water')}>
                    <span>물그릇</span>
                  </button>
                  {moyo.thirst <= 40 && <i className="room-prop-state room-water-state" aria-label="목마름이 낮아 비어 보이는 물그릇" />}
                  <button className={roomPropClassName('room-walk-door', roomTarget, 'walk')} type="button" onClick={() => runRoomCareAction('walk')}><span>산책문</span></button>
                  <button className={roomPropClassName('room-wash-mat', roomTarget, 'wash')} type="button" onClick={() => runRoomCareAction('wash')}><span>샤워매트</span></button>
                  <button className={roomPropClassName('room-play-toy', roomTarget, 'play')} type="button" onClick={() => runRoomCareAction('play')}><span>말랑공</span></button>
                  <button className={roomPropClassName('room-pet-cushion', roomTarget, 'pet')} type="button" onClick={() => runRoomCareAction('pet')}><span>쓰담 쿠션</span></button>
                  <div className={`phone-moyo ${moyoClassName} room-action-${roomAction} ${roomTargetClassName} ${roomIdleClassName}`.trim()} aria-label="MOYO 캐릭터">
                    <span className="sprout sprout-left" />
                    <span className="sprout sprout-right" />
                    <span className="decor decor-ribbon" />
                    <span className="decor decor-hat" />
                    <span className="decor decor-flower" />
                    <span className="decor decor-hoodie" />
                    <span className="decor decor-glasses" />
                    <span className="face eye-left" />
                    <span className="face eye-right" />
                    <span className="face mouth" />
                  </div>
                </div>
              </div>
              <div className="phone-room-status">
                <span>Lv {moyo.level}</span>
                <strong>{xpInLevel} / 100 XP</strong>
              </div>
              <div className="phone-room-feedback" aria-label="MOYO 방 상태">
                <strong>{status}</strong>
                <div className="phone-room-stats">
                  <span>배고픔 <b>{moyo.hunger}</b></span>
                  <span>목마름 <b>{moyo.thirst}</b></span>
                  <span>행복도 <b>{moyo.happiness}</b></span>
                  <span>청결도 <b>{moyo.cleanliness}</b></span>
                  <span>에너지 <b>{moyo.energy}</b></span>
                </div>
              </div>
              {roomActivityLog.length > 0 && (
                <div className="phone-room-log" aria-label="MOYO 방 활동 기록">
                  <strong>방금 한 일</strong>
                  {roomActivityLog.map((activity) => (
                    <article key={activity.id}>
                      <span>{activity.label}</span>
                      <em>+{activity.xpDelta} XP</em>
                      <small>{activity.impactText}</small>
                    </article>
                  ))}
                </div>
              )}
              <div className="phone-care-grid">
                <button className={roomCareButtonClassName(moyo, 'feed')} aria-disabled={roomCareDone(moyo, 'feed', demoDate)} type="button" onClick={() => runRoomCareAction('feed')}>밥</button>
                <button className={roomCareButtonClassName(moyo, 'water')} aria-disabled={roomCareDone(moyo, 'water', demoDate)} type="button" onClick={() => runRoomCareAction('water')}>물</button>
                <button className={roomCareButtonClassName(moyo, 'walk')} aria-disabled={roomCareDone(moyo, 'walk', demoDate)} type="button" onClick={() => runRoomCareAction('walk')}>산책</button>
                <button className={roomCareButtonClassName(moyo, 'pet')} aria-disabled={roomCareDone(moyo, 'pet', demoDate)} type="button" onClick={() => runRoomCareAction('pet')}>쓰다듬기</button>
                <button className={roomCareButtonClassName(moyo, 'play')} aria-disabled={roomCareDone(moyo, 'play', demoDate)} type="button" onClick={() => runRoomCareAction('play')}>놀아주기</button>
                <button className={roomCareButtonClassName(moyo, 'wash')} aria-disabled={roomCareDone(moyo, 'wash', demoDate)} type="button" onClick={() => runRoomCareAction('wash')}>씻기기</button>
                <button className={roomCareButtonClassName(moyo, 'sleep')} aria-disabled={roomCareDone(moyo, 'sleep', demoDate)} type="button" onClick={() => runRoomCareAction('sleep')}>재워주기</button>
              </div>
            </div>
          )}
          <div className="virtual-home-indicator" aria-hidden="true" />
        </div>
      </section>

      {!isPhoneOnlyMode && (
        <>
      <section className="kakao-readiness-panel" aria-label="Kakao API 연동 준비">
        <div className="section-heading">
          <h2>Kakao REST 연동 준비</h2>
          <p>장소 추천은 서버/MCP에서 REST API 키로 호출하고, 프론트에는 결과 카드만 전달합니다.</p>
        </div>
        <div className="kakao-readiness-grid">
          <article>
            <strong>Local API</strong>
            <span>/v2/local/search/keyword.json</span>
            <code>Authorization: KakaoAK {'{REST_API_KEY}'}</code>
          </article>
          <article>
            <strong>MOYO 추천 서비스</strong>
            <span>talkToMoyo → recommendMoyoPlaces → Kakao Local</span>
            <code>REST 키는 서버 환경변수에만 보관</code>
          </article>
          <article>
            <strong>iOS Maps SDK</strong>
            <span>iOS Maps SDK는 네이티브 지도 화면 단계에서 사용</span>
            <code>KakaoMapsSDK v2</code>
          </article>
        </div>
      </section>

      <section className="platform-readiness-panel" aria-label="iOS Android Web 구동 준비">
        <div className="section-heading">
          <h2>iOS / Android / Web 구동 준비</h2>
          <p>MOYO의 공통 화면은 React로 유지하고, 앱 패키징은 Capacitor로 묶습니다.</p>
        </div>
        <div className="platform-readiness-grid">
          {platformSupport.map((platform) => (
            <article key={platform.id}>
              <div className="platform-card-title">
                <Smartphone />
                <strong>{platform.label}</strong>
              </div>
              <dl>
                <div>
                  <dt>런타임</dt>
                  <dd>{platform.runtime}</dd>
                </div>
                <div>
                  <dt>지도 화면</dt>
                  <dd>{platform.mapSurface}</dd>
                </div>
                <div>
                  <dt>앱 키</dt>
                  <dd>{platform.appKey}</dd>
                </div>
              </dl>
              <p>{platform.currentStatus}</p>
              <span>{platform.nextNativeStep}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="hero-panel" aria-labelledby="moyo-title">
        <div className="room-strip">
          <span>카카오 단톡방</span>
          <strong>MOYO Room</strong>
          <span>방 생성일 {formatDate(moyo.createdAt)}</span>
        </div>

        <div className="pet-layout">
          <div className="pet-stage" aria-label="MOYO 캐릭터">
            <img className="hero-moyo-image" src="/moyo-playmcp-icon.png" alt="MOYO 캐릭터" />
            <div className={moyoClassName}>
              <span className="sprout sprout-left" />
              <span className="sprout sprout-right" />
              <span className="decor decor-ribbon" />
              <span className="decor decor-hat" />
              <span className="decor decor-flower" />
              <span className="decor decor-hoodie" />
              <span className="decor decor-glasses" />
              <span className="face eye-left" />
              <span className="face eye-right" />
              <span className="face mouth" />
            </div>
          </div>

          <div className="profile-copy">
            <p className="eyebrow">추억을 먹고 자라는 생명체</p>
            <h1 id="moyo-title">MOYO</h1>
            <p className="stage-name">{moyo.stage}</p>
            <div className="level-row">
              <span>Lv {moyo.level}</span>
              <strong>{xpInLevel} / 100 XP</strong>
            </div>
            <div className="xp-track" aria-label="경험치">
              <span style={{ width: `${xpInLevel}%` }} />
            </div>
            <p className="status-line">{status}</p>
          </div>
        </div>

        <div className="stats-grid" aria-label="MOYO 상태">
          <StatBar label="배고픔" value={moyo.hunger} />
          <StatBar label="목마름" value={moyo.thirst} />
          <StatBar label="행복도" value={moyo.happiness} />
          <StatBar label="청결도" value={moyo.cleanliness} />
          <StatBar label="에너지" value={moyo.energy} />
        </div>
      </section>

      <section className="moyo-room-band" aria-label="MOYO 방">
        <div className="room-chat-panel">
          <div className="section-heading">
            <h2>MOYO 말풍선</h2>
            <p>채팅방에서 모요야 하고 부르면 이 말투로 답합니다.</p>
          </div>
          <blockquote className="moyo-bubble">{chatBubble}</blockquote>
          {lastChat && (
            <div className="room-impact-strip" aria-label="MOYO 방 반영">
              <strong>MOYO 방 반영</strong>
              <span>최근 호출: {lastChat.text}</span>
              <span>현재 성장: Lv {moyo.level} · {xpInLevel} / 100 XP</span>
              <span>{lastChat.impactText}</span>
              <em>+{lastChat.xpDelta} XP</em>
            </div>
          )}
          <div className="room-care-dock" aria-label="MOYO 방 돌봄 버튼">
            <RoomCareButton icon={<Utensils />} label="밥" onClick={() => void runChatCall('모요야 밥 먹자')} />
            <RoomCareButton icon={<Droplets />} label="물" onClick={() => void runChatCall('모요야 물 마시자')} />
            <RoomCareButton icon={<Footprints />} label="산책" onClick={() => void runChatCall('모요야 산책 갈래?')} />
            <RoomCareButton icon={<HandHeart />} label="쓰다듬기" onClick={() => void runChatCall('모요야 쓰다듬어줄게')} />
            <RoomCareButton icon={<Bed />} label="재워주기" onClick={() => void runChatCall('모요야 이제 자자')} />
            <RoomCareButton icon={<ShowerHead />} label="씻기기" onClick={() => void runChatCall('모요야 씻기자')} />
          </div>
        </div>

        <div className="recent-chat-panel">
          <div className="section-heading">
            <h2>최근 채팅 호출</h2>
            <p>최근 5개 호출과 XP 영향을 기록합니다.</p>
          </div>
          <div className="sample-chat-grid">
            <ActionButton icon={<MapPin />} label="중간 맛집 추천 호출" onClick={() => void runChatCall('모요야 강남이랑 홍대 중간 맛집 추천해줘')} />
            <ActionButton icon={<Plus />} label="약속 초안 호출" onClick={() => void runChatCall('모요야 토요일 저녁 정자역에서 영화 보고 밥 먹자')} />
            <ActionButton icon={<Cake />} label="생일 축하 호출" onClick={() => void runChatCall('모요야 민수 생일 8월 12일로 기억해줘')} />
            <ActionButton icon={<Sparkles />} label="상태 확인 호출" onClick={() => void runChatCall('모요야 지금 기분 어때?')} />
            <ActionButton icon={<Shirt />} label="AI 꾸미기 호출" onClick={() => void runChatCall('모요야 안경 쓰고 후드티 입은 스타일로 꾸며줘')} />
          </div>
          <div className="recent-chat-list">
            {recentChats.length > 0 ? (
              recentChats.map((chat) => (
                <article className="recent-chat-item" key={`${chat.text}-${chat.intent}-${chat.xpDelta}`}>
                  <strong>{chat.text}</strong>
                  <span>{chat.intent}</span>
                  <span className={chat.stateChanged ? 'impact-changed' : 'impact-stable'}>{chat.impactText}</span>
                  <em>+{chat.xpDelta} XP</em>
                </article>
              ))
            ) : (
              <article className="recent-chat-empty">아직 채팅방 호출이 없어요.</article>
            )}
          </div>
        </div>
      </section>

      <section className="control-band" aria-label="3분 데모 컨트롤">
        <div className="section-heading">
          <h2>데모 흐름</h2>
          <p>탄생, 성장, 돌봄, 생일, 여행, 회상, 꾸미기를 한 화면에서 보여줍니다.</p>
        </div>
        <div className="action-grid">
          <ActionButton icon={<MessageCircle />} label="채팅 +1 XP" onClick={() => setMoyo(gainExperience(moyo, 'chat'))} />
          <ActionButton icon={<Image />} label="사진 업로드 +5 XP" onClick={() => setMoyo(gainExperience(moyo, 'photo'))} />
          <ActionButton icon={<Utensils />} label="밥 주기" onClick={() => runCareAction('feed')} />
          <ActionButton icon={<Footprints />} label="산책 +15 XP" onClick={() => runCareAction('walk')} />
          <ActionButton icon={<ShowerHead />} label="씻기기 +10 XP" onClick={() => runCareAction('wash')} />
          <ActionButton icon={<Heart />} label="놀아주기 +20 XP" onClick={() => runCareAction('play')} />
          <ActionButton icon={<Cake />} label="생일 등록 +20 XP" onClick={registerBirthday} />
          <ActionButton icon={<Camera />} label="부산 여행 저장 +10 XP" onClick={registerTrip} />
          <ActionButton icon={<Sparkles />} label="우리 첫 여행 언제였어?" onClick={() => setMemoryAnswer(askMemory(moyo, '우리 첫 여행 언제였어?'))} />
        </div>
      </section>

      <section className="memory-layout">
        <div className="memory-panel">
          <div className="section-heading">
            <h2>기념일</h2>
            <p>생일, 방 생성일, 이벤트 N주년을 MOYO가 먼저 챙깁니다.</p>
          </div>
          <div className="celebration-list">
            {celebrations.length > 0 ? (
              celebrations.map((message) => (
                <p key={message}>
                  <PartyPopper size={18} />
                  {message}
                </p>
              ))
            ) : (
              <p>
                <Gift size={18} />
                오늘 등록된 기념일을 기다리고 있어요.
              </p>
            )}
          </div>
          <div className="recall-box">
            <strong>MOYO의 대답</strong>
            <p>{memoryAnswer}</p>
          </div>
        </div>

        <div className="memory-panel">
          <div className="section-heading">
            <h2>추억 타임라인</h2>
            <p>단톡방의 기억을 카드 형태로 남깁니다.</p>
          </div>
          <div className="timeline">
            {moyo.memories.length > 0 ? (
              moyo.memories.map((memory) => (
                <article className="memory-card" key={memory.id}>
                  <time>{formatDate(memory.date)}</time>
                  <h3>{memory.title}</h3>
                  <span>참여자 {memory.participants}명</span>
                  <span>사진 {memory.photoCount}장</span>
                </article>
              ))
            ) : (
              <article className="empty-memory">
                <Sprout size={22} />
                <p>여행, 회식, MT 같은 첫 추억을 기다리고 있어요.</p>
              </article>
            )}
          </div>
        </div>

        <div className="memory-panel">
          <div className="section-heading">
            <h2>꾸미기</h2>
            <p>능력치 없이 애착만 만드는 3개 아이템입니다.</p>
          </div>
          <p className="equipped">장착 중: {moyo.equippedDecoration ? decorationLabels[moyo.equippedDecoration] : '없음'}</p>
          {moyo.customLook && <p className="equipped">AI 시안: {moyo.customLook.items.join(', ')}</p>}
          <div className="decor-grid">
            <ActionButton icon={<Ribbon />} label="리본 장착" onClick={() => equip('ribbon')} />
            <ActionButton icon={<Shirt />} label="모자 장착" onClick={() => equip('hat')} />
            <ActionButton icon={<Flower2 />} label="꽃 장착" onClick={() => equip('flower')} />
            <ActionButton icon={<Sparkles />} label="안경+후드티 시안" onClick={() => void runChatCall('모요야 안경 쓰고 후드티 입은 스타일로 꾸며줘')} />
          </div>
        </div>
      </section>
        </>
      )}
    </main>
  );
}

function buildMoyoCreatureClassName(moyo: Moyo, intent?: MoyoChatResult['intent']): string {
  const customItems = moyo.customLook?.items ?? [];
  const customClasses = [
    customItems.some((item) => item.includes('안경') || item.includes('선글라스')) ? 'custom-glasses' : '',
    customItems.some((item) => item.includes('후드') || item.includes('옷')) ? 'custom-hoodie' : ''
  ].filter(Boolean);

  return [
    'moyo-creature',
    `stage-${moyoStageClassName(moyo)}`,
    `condition-${dominantMoyoCondition(moyo)}`,
    `decoration-${moyo.equippedDecoration ?? 'none'}`,
    `motion-${intent ?? 'idle'}`,
    ...customClasses
  ].join(' ');
}

function buildRoomHabitatClassName(
  moyo: Moyo,
  roomTarget: CareAction | 'idle' = 'idle',
  roomAction: CareAction | 'idle' = 'idle'
): string {
  return [
    'phone-room-habitat',
    `room-stage-${moyoStageClassName(moyo)}`,
    buildRoomTargetClassName(roomTarget),
    roomAction === 'idle' && roomTarget === 'idle' ? 'room-idle-alive' : '',
    moyo.hunger <= 50 ? 'room-need-hungry' : '',
    moyo.thirst <= 50 ? 'room-need-thirsty' : '',
    moyo.cleanliness <= 50 ? 'room-need-messy' : '',
    moyo.energy <= 50 ? 'room-need-sleepy' : '',
    moyo.happiness <= 50 ? 'room-need-lonely' : ''
  ].filter(Boolean).join(' ');
}

function buildRoomTargetClassName(roomTarget: CareAction | 'idle'): string {
  if (roomTarget === 'idle') {
    return '';
  }

  const targetByAction: Record<CareAction, string> = {
    feed: 'food',
    water: 'water',
    walk: 'door',
    wash: 'wash',
    play: 'play',
    pet: 'pet',
    sleep: 'bed'
  };
  return `room-target-${targetByAction[roomTarget]}`;
}

function roomPropClassName(baseClassName: string, roomTarget: CareAction | 'idle', action: CareAction): string {
  return [
    'room-prop',
    baseClassName,
    roomTarget === action ? 'room-prop-active' : ''
  ].filter(Boolean).join(' ');
}

function roomCareButtonClassName(moyo: Moyo, action: CareAction): string {
  return roomCareDone(moyo, action, demoDate) ? 'room-care-done' : '';
}

function roomCareDone(moyo: Moyo, action: CareAction, date: string): boolean {
  return moyo.dailyActions[action] === date;
}

function moyoStageClassName(moyo: Moyo): 'sprout' | 'fluffy' | 'flower' {
  if (moyo.stage === '꽃송 모요') {
    return 'flower';
  }
  if (moyo.stage === '뽀송 모요') {
    return 'fluffy';
  }
  return 'sprout';
}

function dominantMoyoCondition(moyo: Moyo): 'hungry' | 'thirsty' | 'messy' | 'sleepy' | 'lonely' | 'cozy' {
  const conditions = [
    { label: 'hungry' as const, value: moyo.hunger },
    { label: 'thirsty' as const, value: moyo.thirst },
    { label: 'messy' as const, value: moyo.cleanliness },
    { label: 'sleepy' as const, value: moyo.energy },
    { label: 'lonely' as const, value: moyo.happiness }
  ].sort((left, right) => left.value - right.value);

  return conditions[0].value <= 60 ? conditions[0].label : 'cozy';
}

function roomSpeechForAction(action: CareAction | 'idle', status: string): string {
  if (status.includes('이미')) {
    return '오늘은 이미 했지만 옆에 있어줘서 좋아요.';
  }

  if (action === 'feed') {
    return '밥 냄새 좋아요. 배가 포근해졌어요.';
  }
  if (action === 'water') {
    return '시원해요. 목마름이 사르르 내려갔어요.';
  }
  if (action === 'walk') {
    return '산책 좋아요! 바깥 냄새를 먹고 행복해졌어요.';
  }
  if (action === 'sleep') {
    return '이불 속에서 충전할게요. 조용히 코 잘래요.';
  }
  if (action === 'wash') {
    return '뽀송뽀송해졌어요. 새싹도 반짝해요.';
  }
  if (action === 'pet') {
    return '쓰다듬 좋다. 말랑 에너지가 찼어요.';
  }
  if (action === 'play') {
    return '같이 놀아서 행복도가 크게 올랐어요.';
  }

  if (status.includes('목이 말라요') || status.includes('밥도 조금 생각나요') || status.includes('졸려요') || status.includes('흐트러졌어요')) {
    return status;
  }

  return '같이 놀 준비 됐어요.';
}

function buildInteractionImpact(before: Moyo, after: Moyo): { text: string; stateChanged: boolean } {
  const changes: string[] = [];

  addNumberDelta(changes, '레벨', after.level - before.level);
  if (after.stage !== before.stage) {
    changes.push(`단계 ${after.stage}`);
  }
  addNumberDelta(changes, '배고픔', after.hunger - before.hunger);
  addNumberDelta(changes, '목마름', after.thirst - before.thirst);
  addNumberDelta(changes, '행복도', after.happiness - before.happiness);
  addNumberDelta(changes, '청결도', after.cleanliness - before.cleanliness);
  addNumberDelta(changes, '에너지', after.energy - before.energy);
  addNumberDelta(changes, '추억', after.memories.length - before.memories.length);
  addNumberDelta(changes, '생일', after.birthdays.length - before.birthdays.length);

  if ((before.customLook?.imagePrompt ?? '') !== (after.customLook?.imagePrompt ?? '')) {
    changes.push('꾸미기 반영');
  }
  if (before.equippedDecoration !== after.equippedDecoration) {
    changes.push('장착 변경');
  }

  if (changes.length === 0) {
    return { text: '상태 변화: 없음', stateChanged: false };
  }

  return { text: `상태 변화: ${changes.join(', ')}`, stateChanged: true };
}

function addNumberDelta(changes: string[], label: string, delta: number) {
  if (delta === 0) {
    return;
  }

  changes.push(`${label} ${delta > 0 ? '+' : ''}${delta}`);
}

function placeCardImageUrl(card: NonNullable<EnhancedMoyoChatResult['cards']>[number]): string | undefined {
  if (card.imageUrl || card.thumbnailUrl) {
    return card.imageUrl ?? card.thumbnailUrl;
  }

  if (!Number.isFinite(card.x) || !Number.isFinite(card.y)) {
    return undefined;
  }

  const params = new URLSearchParams({
    title: card.title,
    address: card.subtitle,
    lat: String(card.y),
    lng: String(card.x)
  });
  return `/api/place-map?${params.toString()}`;
}

async function talkToMoyoWithServerFallback(moyo: Moyo, input: MoyoChatInput): Promise<EnhancedMoyoChatResult> {
  try {
    return await talkToMoyoFromServer(moyo, input);
  } catch {
    return talkToMoyoWithRecommendations(moyo, input, {
      restApiKey: ''
    });
  }
}

async function talkToMoyoFromServer(moyo: Moyo, input: MoyoChatInput): Promise<EnhancedMoyoChatResult> {
  if (typeof fetch !== 'function') {
    throw new Error('fetch unavailable');
  }

  const response = await fetch('/api/talk-to-moyo', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      ...input,
      moyo
    })
  });

  if (!response.ok) {
    throw new Error(`MOYO server request failed: ${response.status}`);
  }

  const result = await response.json() as unknown;
  if (!isEnhancedMoyoChatResult(result)) {
    throw new Error('Invalid MOYO server response');
  }

  return result;
}

function isEnhancedMoyoChatResult(value: unknown): value is EnhancedMoyoChatResult {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<EnhancedMoyoChatResult>;
  return typeof candidate.intent === 'string'
    && typeof candidate.bubbleText === 'string'
    && typeof candidate.xpDelta === 'number'
    && Boolean(candidate.updatedMoyo)
    && typeof candidate.updatedMoyo === 'object';
}

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat-bar">
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="stat-track">
        <span style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function ActionButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button className="action-button" type="button" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function RoomCareButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button className="room-care-button" type="button" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function stripMoyoLabel(text: string): string {
  return text
    .replace(/^MOYO\s*/u, '')
    .replace(/^🌱\s*MOYO\s*/u, '')
    .replace(/^"|"$/gu, '')
    .trim();
}

function ChatNotice({ text }: { text: string }) {
  return <p className="chat-notice">{text}</p>;
}

function UserBubble({ name, text }: { name: string; text: string }) {
  return (
    <div className="chat-row chat-row-user">
      <div className="chat-bubble chat-bubble-user">
        <span>{name}</span>
        <p>{text}</p>
      </div>
    </div>
  );
}

function MoyoChatBubble({ text, cards }: { text: string; cards: NonNullable<EnhancedMoyoChatResult['cards']> }) {
  const bubbleText = cards.length > 0 ? compactCardBackedMoyoText(text) : text;
  return (
    <div className="chat-message-pack chat-message-pack-moyo" aria-label="MOYO 응답 묶음">
      <div className="chat-row chat-row-moyo">
        <img className="chat-avatar-image" src="/moyo-playmcp-icon.png" alt="MOYO 캐릭터" />
        <div className="chat-bubble chat-bubble-moyo">
          <span>MOYO</span>
          <p>{bubbleText}</p>
        </div>
      </div>
      {cards.length > 0 && <MoyoPlaceCards cards={cards} />}
    </div>
  );
}

function compactCardBackedMoyoText(text: string): string {
  const withoutMarkdownLinks = text.replace(/\[([^\]]+)\]\([^)]+\)/gu, '$1');
  const [intro] = withoutMarkdownLinks.split(/\n\n(?:추천 장소|카테고리별 추천|고른 기준|선택 포인트|더 좁히기|다음 조건|동선 메모|코스 메모|다음엔 이렇게 물어봐도 좋아요)/u);
  const cleanedIntro = intro
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join('\n');

  return `${cleanedIntro}\n아래 카드에서 장소 링크와 위치를 바로 확인해봐요.`;
}

function MoyoPlaceCards({ cards }: { cards: NonNullable<EnhancedMoyoChatResult['cards']> }) {
  return (
    <div className="chat-place-cards" aria-label="MOYO 추천 장소">
      {cards.map((card) => (
        <article key={`${card.title}-${card.subtitle}`}>
          {placeCardImageUrl(card) && (
            <img src={placeCardImageUrl(card)} alt={`${card.title} 장소 이미지`} />
          )}
          {card.url ? (
            <a href={card.url} target="_blank" rel="noreferrer">{card.title}</a>
          ) : (
            <strong>{card.title}</strong>
          )}
          <span>{card.subtitle}</span>
          <em>{card.groupLabel ? `${card.groupLabel} · ${card.meta}` : card.meta}</em>
        </article>
      ))}
    </div>
  );
}

export default App;
