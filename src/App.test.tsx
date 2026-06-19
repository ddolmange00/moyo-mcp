import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { createMoyo } from './domain/moyo';

describe('MOYO MVP app', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    window.history.pushState({}, '', '/');
  });

  function renderAtPath(path: string) {
    window.history.pushState({}, '', path);
    return render(<App />);
  }

  it('renders the home profile with required MOYO stats', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'MOYO', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Lv 1')).toBeInTheDocument();
    expect(screen.getByText('0 / 100 XP')).toBeInTheDocument();
    expect(screen.getByText('배고픔')).toBeInTheDocument();
    expect(screen.getByText('행복도')).toBeInTheDocument();
    expect(screen.getByText('청결도')).toBeInTheDocument();
  });

  it('supports the 3-minute demo flow from chat growth to memory recall', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '채팅 +1 XP' }));
    fireEvent.click(screen.getByRole('button', { name: '밥 주기' }));
    fireEvent.click(screen.getByRole('button', { name: '생일 등록 +20 XP' }));
    fireEvent.click(screen.getByRole('button', { name: '부산 여행 저장 +10 XP' }));
    fireEvent.click(screen.getByRole('button', { name: '우리 첫 여행 언제였어?' }));

    expect(screen.getByText('41 / 100 XP')).toBeInTheDocument();
    expect(screen.getByText('오늘은 민수님의 생일이에요.')).toBeInTheDocument();
    expect(screen.getByText('민수 생일')).toBeInTheDocument();
    expect(screen.getByText('사진 0장')).toBeInTheDocument();
    expect(screen.getByText(/2026.08.12 부산 여행/)).toBeInTheDocument();
    expect(screen.getByText('부산 여행')).toBeInTheDocument();
    expect(screen.getByText('참여자 8명')).toBeInTheDocument();
    expect(screen.getByText('사진 42장')).toBeInTheDocument();
  });

  it('equips one of the three MVP decorations without changing stats', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '리본 장착' }));

    expect(screen.getByText('장착 중: 리본')).toBeInTheDocument();
    expect(screen.getByText('0 / 100 XP')).toBeInTheDocument();
  });

  it('shows MOYO chat bubbles and recent chat calls', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '중간 맛집 추천 호출' }));

    expect(screen.getByText('MOYO 말풍선')).toBeInTheDocument();
    expect((await screen.findAllByText(/합정/)).length).toBeGreaterThan(0);
    expect(screen.getByText('최근 채팅 호출')).toBeInTheDocument();
    expect(screen.getAllByText('모요야 강남이랑 홍대 중간 맛집 추천해줘').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+6 XP').length).toBeGreaterThan(0);
    expect(screen.getAllByText('상태 변화: 없음').length).toBeGreaterThan(0);
    expect(screen.getByText('MOYO 방 반영')).toBeInTheDocument();
    expect(screen.getByText('현재 성장: Lv 1 · 6 / 100 XP')).toBeInTheDocument();
  });

  it('shows state impact when a chat call changes MOYO memories', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '생일 축하 호출' }));

    expect((await screen.findAllByText('상태 변화: 추억 +1, 생일 +1')).length).toBeGreaterThan(0);
    expect(screen.getByText('최근 호출: 모요야 민수 생일 8월 12일로 기억해줘')).toBeInTheDocument();
    expect(screen.getByText('현재 성장: Lv 1 · 21 / 100 XP')).toBeInTheDocument();
    expect(screen.getAllByText('+21 XP').length).toBeGreaterThan(0);
  });

  it('renders MOYO room care buttons for feed, water, walk, pet, sleep, and wash', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: '밥' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '물' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '산책' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '쓰다듬기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '재워주기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '씻기기' })).toBeInTheDocument();
  });

  it('renders a KakaoTalk-like chat room and switches into the MOYO room', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'MOYO 단톡방' })).toBeInTheDocument();
    expect(screen.getAllByText('모요야 강남이랑 홍대 중간 맛집 추천해줘').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/추천 장소/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('MOYO 방 진입')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));

    expect(screen.getByRole('heading', { name: 'MOYO 방' })).toBeInTheDocument();
    expect(screen.getByText('말랑한 방에서 MOYO가 움직이고 있어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '채팅방으로 돌아가기' })).toBeInTheDocument();
  });

  it('shows MOYO image avatars inside the KakaoTalk-like chat', () => {
    render(<App />);

    expect(screen.getAllByAltText('MOYO 캐릭터')).toHaveLength(2);
  });

  it('lets users type a custom place question and receives a MOYO bubble', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 성수 근처 카페 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(await screen.findByText('모요야 성수 근처 카페 추천해줘')).toBeInTheDocument();
    expect((await screen.findAllByText(/성수/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/다음 조건/).length).toBeGreaterThan(0);
  });

  it('attaches place cards to the MOYO message that produced them', async () => {
    const { container } = render(<App />);

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 성수 근처 카페 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(await screen.findByText('모요야 성수 근처 카페 추천해줘')).toBeInTheDocument();
    await screen.findByLabelText('MOYO 추천 장소');

    const moyoPacks = container.querySelectorAll('.chat-message-pack-moyo');
    const lastMoyoPack = moyoPacks[moyoPacks.length - 1];
    expect(lastMoyoPack).toBeTruthy();
    expect(lastMoyoPack.querySelector('.chat-place-cards')).not.toBeNull();
    expect(lastMoyoPack.textContent).toContain('성수');
  });

  it('keeps place recommendation details in cards instead of raw markdown inside the bubble', async () => {
    const { container } = render(<App />);

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 성수 근처 카페 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    await screen.findByLabelText('MOYO 추천 장소');

    const moyoPacks = container.querySelectorAll('.chat-message-pack-moyo');
    const lastMoyoPack = moyoPacks[moyoPacks.length - 1];
    const bubbleText = lastMoyoPack.querySelector('.chat-bubble-moyo p')?.textContent ?? '';

    expect(bubbleText).toContain('성수');
    expect(bubbleText).not.toMatch(/\[[^\]]+\]\([^)]+\)/u);
    expect(bubbleText).not.toContain('추천 장소\n1.');
    expect(bubbleText).not.toContain('고른 기준');
    expect(bubbleText).not.toContain('선택 포인트');
    expect(bubbleText).not.toContain('더 좁히기');
    expect(bubbleText).not.toContain('다음 조건');
    expect(lastMoyoPack.querySelector('.chat-place-cards')?.textContent).toContain('성수');
  });

  it('asks a clarification question when the user does not provide a location', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 맛집 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect((await screen.findAllByText(/어느 지역 근처로 찾을까요/)).length).toBeGreaterThan(0);
  });

  it('offers quick chips for movie, cafe, and building searches', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: '영화관' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '카페' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '건물' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '주차장' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '병원' })).toBeInTheDocument();
  });

  it('lets users trigger a group meetup draft from the KakaoTalk-like chat', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '약속 초안 호출' }));

    expect(await screen.findByText(/약속 초안/)).toBeInTheDocument();
    expect(screen.getAllByText(/토요일 저녁/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/정자역/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/투표 문안/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('+11 XP').length).toBeGreaterThan(0);
  });

  it('does not show internal fallback labels in the KakaoTalk-like recommendation cards', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '주차장' }));

    expect((await screen.findAllByText(/판교 공영주차장/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/fallback/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Kakao Local fallback/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/데모 후보/)).not.toBeInTheDocument();
  });

  it('shows broad hot-place recommendations as grouped categories in the KakaoTalk-like chat', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '핫플' }));

    expect((await screen.findAllByText(/카테고리별 추천/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/바다\/명소/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/맛집/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/카페/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/산책\/야경/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/놀거리/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/fallback/i)).not.toBeInTheDocument();
  });

  it('shows a travel itinerary with separate evening and night-view slots in chat', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '여행코스' }));

    expect((await screen.findAllByText(/부산 당일 여행 코스/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/오전/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/점심/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/오후/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/카페/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/저녁/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/야경/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/저녁\/야경/)).not.toBeInTheDocument();
  });

  it('lets users search detailed building names from the chat input', async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 성수동 디올 건물 찾아줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(await screen.findByText('모요야 성수동 디올 건물 찾아줘')).toBeInTheDocument();
    expect((await screen.findAllByText(/성수동 디올/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/건물/).length).toBeGreaterThan(0);
  });

  it('shows Kakao REST API readiness separate from iOS map SDK usage', () => {
    render(<App />);

    expect(screen.getByText('Kakao REST 연동 준비')).toBeInTheDocument();
    expect(screen.getByText('Local API')).toBeInTheDocument();
    expect(screen.getByText('Authorization: KakaoAK {REST_API_KEY}')).toBeInTheDocument();
    expect(screen.getByText('iOS Maps SDK는 네이티브 지도 화면 단계에서 사용')).toBeInTheDocument();
  });

  it('shows the Web, iOS, and Android runtime plan', () => {
    render(<App />);

    expect(screen.getByText('iOS / Android / Web 구동 준비')).toBeInTheDocument();
    expect(screen.getByText('Vite Web')).toBeInTheDocument();
    expect(screen.getByText('Capacitor iOS shell')).toBeInTheDocument();
    expect(screen.getByText('Capacitor Android shell')).toBeInTheDocument();
    expect(screen.getAllByText('KakaoMapsSDK v2').length).toBeGreaterThan(0);
    expect(screen.getByText('Kakao Map Android SDK')).toBeInTheDocument();
  });

  it('renders a phone-only KakaoTalk environment at /phone', () => {
    renderAtPath('/phone');

    expect(screen.getByLabelText('가상 핸드폰 카카오톡 환경')).toBeInTheDocument();
    expect(screen.getByLabelText('MOYO 카카오톡 모바일 화면')).toBeInTheDocument();
    expect(screen.getByText('9:41')).toBeInTheDocument();
    expect(screen.getByText('LTE 100%')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'MOYO 단톡방' })).toBeInTheDocument();
    expect(screen.getByText('민수, 지현, 대표님, MOYO')).toBeInTheDocument();
    expect(screen.getByLabelText('채팅 메시지 입력')).toBeInTheDocument();
    expect(screen.queryByText('Kakao REST 연동 준비')).not.toBeInTheDocument();
    expect(screen.queryByText('데모 흐름')).not.toBeInTheDocument();
  });

  it('does not show web-demo quick chips in the phone-only KakaoTalk environment', () => {
    renderAtPath('/phone');

    expect(screen.queryByLabelText('장소 빠른 질문')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '핫플' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '여행코스' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '영화관' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '카페' })).not.toBeInTheDocument();
  });

  it('keeps MOYO room launch controls out of the KakaoTalk chat history', () => {
    const { container } = renderAtPath('/phone');
    const messageList = container.querySelector('.kakao-message-list');

    expect(screen.getByRole('button', { name: 'MOYO 방 열기' })).toBeInTheDocument();
    expect(messageList).toBeInTheDocument();
    expect(messageList?.querySelector('.kakao-action-card')).toBeNull();
    expect(messageList?.textContent).not.toContain('채팅방에서 MOYO 방으로');
  });

  it('switches between KakaoTalk chat and MOYO room inside the phone-only environment', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));

    expect(screen.getByRole('heading', { name: 'MOYO 방' })).toBeInTheDocument();
    expect(screen.getByText('말랑한 방에서 MOYO가 움직이고 있어요.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '채팅방으로 돌아가기' }));

    expect(screen.getByRole('heading', { name: 'MOYO 단톡방' })).toBeInTheDocument();
  });

  it('does not post MOYO room care button actions back into the group chat', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '물' }));
    fireEvent.click(screen.getByRole('button', { name: '채팅방으로 돌아가기' }));

    expect(screen.getByRole('heading', { name: 'MOYO 단톡방' })).toBeInTheDocument();
    expect(screen.queryByText('모요야 물 마시자')).not.toBeInTheDocument();
    expect(screen.queryByText('모요야 이제 자자')).not.toBeInTheDocument();
  });

  it('shows care feedback inside the MOYO room without using the group chat as the status surface', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '물' }));

    expect(screen.getByText('물 주기 완료')).toBeInTheDocument();
    expect(screen.getByText('목마름')).toBeInTheDocument();
    expect(screen.getByText('35')).toBeInTheDocument();
    expect(screen.getByText('상태 변화: 목마름 +35')).toBeInTheDocument();
  });

  it('renders the MOYO room as an interactive pet space with props, speech, and an activity log', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));

    expect(screen.getByLabelText('MOYO 생활 공간')).toBeInTheDocument();
    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-stage-sprout');
    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-idle-alive');
    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-need-hungry');
    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-need-thirsty');
    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('stage-sprout');
    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('condition-thirsty');
    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('room-idle-roam');
    expect(screen.getByLabelText('MOYO 자율 이동 경로')).toBeInTheDocument();
    expect(screen.getByText('포근 침대')).toBeInTheDocument();
    expect(screen.getByText('밥그릇')).toBeInTheDocument();
    expect(screen.getByText('물그릇')).toBeInTheDocument();
    expect(screen.getByText('산책문')).toBeInTheDocument();
    expect(screen.getByLabelText('배고픔이 낮아 비어 보이는 밥그릇')).toBeInTheDocument();
    expect(screen.getByLabelText('목마름이 낮아 비어 보이는 물그릇')).toBeInTheDocument();
    expect(screen.getByLabelText('방 안을 돌아다니는 MOYO 발자국')).toBeInTheDocument();
    expect(screen.getByLabelText('MOYO 말풍선')).toHaveTextContent('목이 말라요');

    fireEvent.click(screen.getByRole('button', { name: '산책' }));

    expect(screen.getByLabelText('MOYO 말풍선')).toHaveTextContent('산책 좋아요');
    expect(screen.getByText('방금 한 일')).toBeInTheDocument();
    expect(screen.getAllByText('산책').length).toBeGreaterThan(0);
    expect(screen.getByText('+15 XP')).toBeInTheDocument();
    expect(screen.getByText('상태 변화: 행복도 +20, 에너지 -10')).toBeInTheDocument();
    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('room-action-walk');
    expect(screen.getByLabelText('MOYO 캐릭터')).not.toHaveClass('room-idle-roam');
    expect(screen.getByLabelText('MOYO 생활 공간')).not.toHaveClass('room-idle-alive');
  });

  it('exposes the full room care actions in the phone MOYO room', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));

    expect(screen.getByRole('button', { name: '밥' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '물' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '산책' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '쓰다듬기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '놀아주기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '씻기기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '재워주기' })).toBeInTheDocument();
  });

  it('shows an already-done room speech instead of a success speech for duplicate care actions', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '물' }));
    expect(screen.getAllByText('물 주기')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: '물' }));

    expect(screen.getByText('물 주기는 오늘 이미 했어요.')).toBeInTheDocument();
    expect(screen.getByLabelText('MOYO 말풍선')).toHaveTextContent('오늘은 이미 했지만');
    expect(screen.getByLabelText('MOYO 말풍선')).not.toHaveTextContent('시원해요');
    expect(screen.getAllByText('물 주기')).toHaveLength(1);
  });

  it('applies room time passage and lets room props trigger care actions', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));

    expect(screen.getByText('11일 동안 방에서 지냈어요')).toBeInTheDocument();
    expect(screen.getByLabelText('MOYO 말풍선')).toHaveTextContent('목이 말라요');
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '물그릇' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '물그릇' }));

    expect(screen.getByText('물 주기 완료')).toBeInTheDocument();
    expect(screen.getByLabelText('MOYO 말풍선')).toHaveTextContent('시원해요');
  });

  it('moves MOYO toward the touched room object and marks that object as recently used', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '물그릇' }));

    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-target-water');
    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('room-target-water');
    expect(screen.getByRole('button', { name: '물그릇' })).toHaveClass('room-prop-active');

    fireEvent.click(screen.getByRole('button', { name: '포근 침대' }));

    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-target-bed');
    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('room-target-bed');
    expect(screen.getByRole('button', { name: '포근 침대' })).toHaveClass('room-prop-active');
    expect(screen.getByRole('button', { name: '물그릇' })).not.toHaveClass('room-prop-active');
  });

  it('renders room props for wash, play, and pet actions inside the MOYO room', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));

    const habitat = screen.getByLabelText('MOYO 생활 공간');
    expect(habitat).toContainElement(screen.getByRole('button', { name: '샤워매트' }));
    expect(habitat).toContainElement(screen.getByRole('button', { name: '말랑공' }));
    expect(habitat).toContainElement(screen.getByRole('button', { name: '쓰담 쿠션' }));
  });

  it('moves MOYO to the wash, play, and pet room props with matching feedback', () => {
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '샤워매트' }));

    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-target-wash');
    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('room-target-wash');
    expect(screen.getByRole('button', { name: '샤워매트' })).toHaveClass('room-prop-active');
    expect(screen.getByText(/뽀송뽀송해졌어요/)).toBeInTheDocument();
    expect(within(screen.getByLabelText('MOYO 방 활동 기록')).getByText('씻기기')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '말랑공' }));

    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-target-play');
    expect(screen.getByRole('button', { name: '말랑공' })).toHaveClass('room-prop-active');
    expect(screen.getByText(/같이 놀아서/)).toBeInTheDocument();
    expect(within(screen.getByLabelText('MOYO 방 활동 기록')).getByText('놀아주기')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '쓰담 쿠션' }));

    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-target-pet');
    expect(screen.getByRole('button', { name: '쓰담 쿠션' })).toHaveClass('room-prop-active');
    expect(within(screen.getByLabelText('MOYO 말풍선')).getByText(/쓰다듬/)).toBeInTheDocument();
    expect(within(screen.getByLabelText('MOYO 방 활동 기록')).getByText('쓰다듬기')).toBeInTheDocument();
  });

  it('returns room actions to idle after the reaction and marks completed care buttons', () => {
    vi.useFakeTimers();
    renderAtPath('/phone');

    fireEvent.click(screen.getByRole('button', { name: 'MOYO 방 열기' }));
    fireEvent.click(screen.getByRole('button', { name: '산책' }));

    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('room-action-walk');
    expect(screen.getByLabelText('MOYO 생활 공간')).toHaveClass('room-target-door');
    expect(screen.getByRole('button', { name: '산책' })).toHaveClass('room-care-done');
    expect(screen.getByRole('button', { name: '산책' })).toHaveAttribute('aria-disabled', 'true');

    act(() => {
      vi.advanceTimersByTime(1900);
    });

    expect(screen.getByLabelText('MOYO 캐릭터')).toHaveClass('room-action-idle');
    expect(screen.getByLabelText('MOYO 캐릭터')).not.toHaveClass('room-action-walk');
    expect(screen.getByLabelText('MOYO 생활 공간')).not.toHaveClass('room-target-door');
    expect(screen.getByRole('button', { name: '산책' })).toHaveClass('room-care-done');
  });

  it('prevents duplicate phone chat submissions while a server response is pending', async () => {
    let resolveServer!: (response: Response) => void;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>((resolve) => {
      resolveServer = resolve;
    }));
    renderAtPath('/phone');

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 정자역 근처 극장 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(screen.getByRole('button', { name: '전송' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '전송' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveServer({
      ok: true,
      json: async () => ({
        intent: 'place_recommendation',
        bubbleText: 'MOYO\n"대표님, 정자역 근처 극장을 찾았어요."',
        xpDelta: 6,
        updatedMoyo: createMoyo('kakao-room-moyo', '2026-08-01'),
        cards: [],
        placeQuery: {
          query: '정자역 영화관',
          categoryLabel: '영화관',
          detectedLocation: '정자역',
          needsClarification: false
        }
      })
    } as Response);

    expect(await screen.findByText(/정자역 근처 극장을 찾았어요/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '전송' })).not.toBeDisabled();
  });

  it('understands station midpoint cafe requests in the phone-only chat input', async () => {
    renderAtPath('/phone');

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 별내역 회기역 중간 카페 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(await screen.findByText('모요야 별내역 회기역 중간 카페 추천해줘')).toBeInTheDocument();
    expect((await screen.findAllByText(/별내역-회기역 중간/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/상봉역 포근카페/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/회기역 주변 카페를 기준으로/)).not.toBeInTheDocument();
    expect(screen.queryByText(/강남역 말랑식당/)).not.toBeInTheDocument();
  });

  it('keeps two-station nearby cafe requests in context in the phone-only chat input', async () => {
    renderAtPath('/phone');

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 별내역 망우역 근처 카페' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(await screen.findByText('모요야 별내역 망우역 근처 카페')).toBeInTheDocument();
    expect((await screen.findAllByText(/별내역-망우역 중간/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/망우역 말랑커피/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/별내역 주변 카페를 기준으로/)).not.toBeInTheDocument();
    expect(screen.queryByText(/강남역 말랑식당/)).not.toBeInTheDocument();
  });

  it('uses the server talk API first in the phone-only environment so LLM intent parsing is shared with MCP', async () => {
    const serverMoyo = {
      ...createMoyo('kakao-room-moyo', '2026-08-01'),
      experience: 6
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        intent: 'midpoint_recommendation',
        bubbleText: 'MOYO\n"대표님, LLM 서버가 문맥을 잡아서 별내역-망우역 중간 카페로 찾았어요."\n추천 장소\n1. 망우역 말랑커피\n   조용한 콘센트 후보\n   중간권역 후보',
        xpDelta: 6,
        updatedMoyo: serverMoyo,
        cards: [
          {
            title: '망우역 말랑커피',
            subtitle: '조용한 콘센트 후보',
            meta: '중간권역 후보',
            url: ''
          }
        ],
        placeQuery: {
          query: '별내역-망우역 중간 카페',
          categoryLabel: '카페',
          detectedLocation: '별내역-망우역 중간',
          originLabels: ['별내역', '망우역'],
          needsClarification: false
        },
        intentAnalysis: {
          intent: 'midpoint_recommendation',
          confidence: 0.95,
          rewrittenUserText: '모요야 별내역 망우역 중간 카페 추천해줘'
        }
      })
    } as Response);
    renderAtPath('/phone');

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(await screen.findByText('모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나')).toBeInTheDocument();
    expect(await screen.findByText(/LLM 서버가 문맥을 잡아서/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/talk-to-moyo', expect.objectContaining({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
    }));
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(requestBody).toMatchObject({
      roomId: 'kakao-room-moyo',
      userText: '모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나',
      today: '2026-08-12',
      participants: ['민수', '지현', '대표님'],
      locationHints: ['대표님: 정자역', '민수: 별내역', '지현: 망우역'],
      moyo: {
        roomId: 'kakao-room-moyo',
        name: 'MOYO',
        experience: 0,
        createdAt: '2026-08-01'
      }
    });
  });

  it('renders server place cards as clickable links with images in the phone-only chat', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        intent: 'place_recommendation',
        bubbleText: 'MOYO\n"대표님, 실제 장소 카드로 골랐어요."',
        xpDelta: 6,
        updatedMoyo: createMoyo('kakao-room-moyo', '2026-08-01'),
        cards: [
          {
            title: '메가박스 분당',
            subtitle: '경기 성남시 분당구 황새울로 332',
            meta: '2378m · 영화관',
            url: 'https://place.map.kakao.com/megabox-bundang',
            imageUrl: 'https://example.com/megabox.jpg'
          }
        ],
        placeQuery: {
          query: '정자역 영화관',
          categoryLabel: '영화관',
          detectedLocation: '정자역',
          needsClarification: false
        }
      })
    } as Response);
    renderAtPath('/phone');

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 정자역 근처 극장 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    const link = await screen.findByRole('link', { name: '메가박스 분당' });
    expect(link).toHaveAttribute('href', 'https://place.map.kakao.com/megabox-bundang');
    expect(await screen.findByAltText('메가박스 분당 장소 이미지')).toHaveAttribute('src', 'https://example.com/megabox.jpg');
  });

  it('renders a map preview image when Kakao Local cards do not include a photo', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        intent: 'place_recommendation',
        bubbleText: 'MOYO\n"대표님, 실제 장소 카드로 골랐어요."',
        xpDelta: 6,
        updatedMoyo: createMoyo('kakao-room-moyo', '2026-08-01'),
        cards: [
          {
            title: '카페브릭',
            subtitle: '서울 중랑구 신내역로1길 127-11',
            meta: '329m · 음식점 > 카페',
            url: 'https://place.map.kakao.com/brick',
            x: 127.1086,
            y: 37.6178
          }
        ],
        placeQuery: {
          query: '별내역-망우역 중간 카페',
          categoryLabel: '카페',
          detectedLocation: '별내역-망우역 중간',
          needsClarification: false
        }
      })
    } as Response);
    renderAtPath('/phone');

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 별내역 망우역 근처 카페' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    const image = await screen.findByAltText('카페브릭 장소 이미지');
    expect(image.getAttribute('src')).toContain('/api/place-map?');
    expect(image.getAttribute('src')).toContain('title=%EC%B9%B4%ED%8E%98%EB%B8%8C%EB%A6%AD');
  });

  it('uses the previous place context when the user follows MOYO suggested refinement text', async () => {
    renderAtPath('/phone');

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 별내역 회기역 중간 카페 추천해줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));
    expect(await screen.findByText('모요야 별내역 회기역 중간 카페 추천해줘')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('채팅 메시지 입력'), {
      target: { value: '모요야 조용하고 콘센트 있는 카페 위주로 다시 찾아줘' }
    });
    fireEvent.click(screen.getByRole('button', { name: '전송' }));

    expect(await screen.findByText('모요야 조용하고 콘센트 있는 카페 위주로 다시 찾아줘')).toBeInTheDocument();
    expect(screen.getAllByText(/별내역-회기역 중간/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/상봉역 포근카페/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/약속 초안/)).not.toBeInTheDocument();
    expect(screen.queryByText(/시간 미정/)).not.toBeInTheDocument();
  });
});
