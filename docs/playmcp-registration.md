# MOYO PlayMCP 등록 메모

## 현재 데모 Endpoint 만들기

```bash
npm run playmcp:demo
```

명령이 성공하면 터미널에 아래 형식의 Endpoint가 출력됩니다.

```text
https://새로운-터널.ngrok-free.dev/mcp
```

이 주소를 PlayMCP의 MCP Endpoint에 입력합니다.

주의: 이 주소는 ngrok 임시 터널 주소라 장기 운영 보장이 없습니다. 터널이 꺼지면 `npm run playmcp:demo`를 다시 실행하고 새 Endpoint를 PlayMCP에 다시 입력해야 합니다. 예선 제출 직전에는 동일 MCP 서버를 Render, Railway, Fly.io, Cloud Run 같은 고정 HTTPS 서버로 배포한 뒤 Endpoint를 교체해야 합니다.

## PlayMCP 입력값

### MCP 설명

```text
MOYO는 카카오톡 단톡방에 사는 AI 펫입니다. "모요야"로 부르면 답하고, 부를수록 추억을 먹고 자랍니다(XP·레벨). 단순 추천 봇과 다른 점: ① 우리를 아는 추천 — 단톡방이 함께 다녀온 장소를 기억했다가 다음 추천에 엮어줍니다. ② 그룹 취향 균형 — 멤버별 취향을 모아 아무도 소외되지 않게 후보를 고르고 충족/미충족을 정직하게 보여줍니다. ③ 추억 지도 — 함께 다녀온 곳을 지도로 그려줍니다. 그 외 맛집·카페·영화관·중간지점 추천(조건+이유), 여행/산책 코스, 일정·생일·기념일 챙김, 밥/물/산책/재워주기 돌봄을 처리합니다. 단톡방(roomId)별로 성장과 기억이 영구 저장됩니다.
```

### 대화 예시

```text
모요야 강남이랑 홍대 중간 맛집 추천해줘
```

```text
모요야 지현이는 조용한 카페 좋아해
```

```text
모요야 우리 어제 성수 어니언 카페 갔었어
```

```text
모요야 우리 추억 지도 보여줘
```

```text
모요야 민수 생일 8월 12일로 기억해줘
```

### 인증 방식

```text
인증 사용하지 않음
```

## 서버 실행

```bash
npm run playmcp:demo
```

이 명령은 다음 작업을 자동으로 수행합니다.

- ngrok 임시 터널 생성
- `.env`의 `MOYO_ALLOWED_HOSTS`, `MOYO_PUBLIC_BASE_URL` 갱신
- MOYO MCP 서버 실행
- `/health`와 MOYO 이미지 응답 검증
- PlayMCP에 붙여 넣을 `/mcp` Endpoint 출력

## LLM 의도 파악 설정

채팅 문맥을 규칙만으로 쪼개지 않고 LLM이 먼저 해석하게 하려면 서버 환경변수에 아래 값 중 하나를 넣습니다.

```bash
MOYO_LLM_INTENT_API_KEY=sk-...
MOYO_LLM_INTENT_MODEL=gpt-5.5
MOYO_LLM_INTENT_ENDPOINT=https://api.openai.com/v1/chat/completions
```

표준 OpenAI 이름도 같이 지원합니다.

```bash
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-5.5
```

`/health` 응답의 `llmIntentConfigured`가 `true`이면 PlayMCP, `/api/talk-to-moyo`, `/phone` 시뮬레이터가 같은 LLM 의도 파서를 사용합니다. `false`이면 규칙 기반 안전망으로 동작합니다.

**아키텍처(LLM 1차 + 규칙 폴백):** 키워드 매칭으로 의도를 다 잡는 건 한계가 있어, 자연어 이해(NLU)는 LLM에 맡깁니다. LLM 의도 파서가 메시지를 전체 의도(장소·중간지점·약속조율·기억·돌봄·잡담 등)로 분류하고 깔끔한 모요 명령으로 정규화하면(신뢰도 0.55↑), 그 의도로 바로 라우팅합니다. 영속 저장·집계·중간점 계산·성장 같은 **결정론적 로직은 코드가 담당**(LLM이 못/안 하는 부분 = 차별화의 본체). LLM이 없거나 저신뢰면 키워드 규칙이 받쳐줍니다(무료·즉시·테스트된 안전망). 참고: PlayMCP/Kakao Tools에서는 호스트 LLM이 이미 도구 호출 단계의 NLU를 수행하므로, 이 내장 파서는 bare 호출이나 약한 호스트 대비 보강용입니다.

## 동작 확인

```bash
curl https://출력된-터널.ngrok-free.dev/health
```

```bash
curl -I https://출력된-터널.ngrok-free.dev/assets/moyo-playmcp-icon.png
```

```bash
curl -X POST https://출력된-터널.ngrok-free.dev/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## 예선 배포 (ngrok 금지)

위 `npm run playmcp:demo`의 ngrok 터널은 **로컬 개발 확인용**입니다. 예선 제출은 카카오 클라우드 고정 HTTPS + MemStore로 올립니다(안정성 심사). 절차: [deploy-kakaocloud.md](./deploy-kakaocloud.md).

## 실제 카카오톡 접목 범위 & 능동 발신 제약

공개 Kakao REST API만으로 일반 단톡방의 모든 메시지를 읽고 자동 응답하는 구조는 확인되지 않았습니다. 현재 구현은 PlayMCP에 원격 MCP로 등록해 Kakao Tools/ChatGPT·Claude 커넥터 흐름에서 MOYO 도구를 호출하는 경로를 기준으로 합니다. 본선 진출작은 Kakao Tools를 통해 카카오톡 이용자에게 직접 노출됩니다.

**능동 발신(모요가 먼저 단톡방에 메시지)은 카카오 정책상 제약됩니다** — 알림톡은 승인된 정보성 템플릿만, 친구톡/채널은 사전 채널 추가 동의 전제, 메시지 API는 같은 서비스 내 친구 최대 5명. 따라서 MOYO는 생일 축하·돌봄 알림을 **pull 방식**으로 구현합니다: 누군가 모요를 호출할 때 그날 쌓인 기념일/돌봄 필요를 응답에 곁들여(응답당 최대 1줄, 빈도 제어) 자연스럽게 전달합니다.
