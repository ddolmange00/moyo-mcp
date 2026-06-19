# MOYO 카카오 클라우드 배포 가이드 (예선용)

AGENTIC PLAYER 10 예선은 **카카오 클라우드 사용이 요건**입니다. 예선 기간 동안 참가자에게 카카오 클라우드를 통한 MCP 서버가 지원되며(인당 2대), 이 가이드는 그 환경에 MOYO를 고정 HTTPS로 올리는 절차입니다. ngrok 데모는 예선 제출용으로 쓰지 않습니다(안정성 심사 리스크).

## 0. 구성 요약

- **Compute:** 카카오 클라우드 VM 또는 컨테이너 런타임에서 상시구동 Express MCP 서버(`src/server/index.ts`)를 구동
- **Persistence:** 카카오 클라우드 **MemStore**(Redis 호환)에 roomId별 모요 상태 저장 → `MOYO_REDIS_URL`
- 빌드 산출물: 루트 [`Dockerfile`](../Dockerfile)

## 1. MemStore(Redis) 인스턴스 생성

1. 카카오 클라우드 콘솔 → MemStore → 인스턴스 생성(Redis 호환).
2. 엔드포인트(host:port)와 접속 정보 확보.
3. 접속 URL을 구성: TLS면 `rediss://:<password>@<host>:<port>`, 아니면 `redis://:<password>@<host>:<port>`.

## 2. 컨테이너 빌드 & 실행

```bash
# 이미지 빌드
docker build -t moyo-mcp .

# 로컬 검증 (MemStore 없이 인메모리로 기동)
docker run --rm -p 8787:8787 moyo-mcp
curl http://127.0.0.1:8787/health
```

카카오 클라우드 VM에서는 위 이미지를 레지스트리에 푸시 후 받아 실행하거나, 저장소를 클론해 `npm ci --omit=dev && npm start`로 직접 구동해도 됩니다.

## 3. 환경변수

| 변수 | 필수 | 설명 |
|---|---|---|
| `PORT` | 권장 | 리슨 포트(기본 8787). 런타임이 주입하면 그대로 사용 |
| `MOYO_REDIS_URL` | ★ | 카카오 클라우드 MemStore 접속 URL. 있어야 성장이 영구 저장됨 |
| `KAKAO_REST_API_KEY` | ★ | Kakao Local 장소 검색. 없으면 데모 후보로 응답 |
| `MOYO_PUBLIC_BASE_URL` | ★ | 외부 공개 HTTPS 주소. 추천 지도/추억 지도/아이콘 이미지 임베드에 사용 |
| `MOYO_ALLOWED_HOSTS` | ★ | 허용 호스트(쉼표 구분). 공개 도메인 호스트를 넣어야 PlayMCP가 접속 가능 |
| `TOUR_API_SERVICE_KEY` | 선택 | 관광지 대표 이미지 보강 |
| `MOYO_LLM_INTENT_API_KEY` / `_MODEL` / `_ENDPOINT` | 선택 | LLM 의도 파서(없으면 규칙 기반 안전망) |

`MOYO_PUBLIC_BASE_URL`을 지정하면 `MOYO_ALLOWED_HOSTS`가 비어 있어도 그 호스트가 자동 허용됩니다.

## 4. 배포 검증 (안정성 체크리스트)

```bash
# 1) 헬스: persistenceConfigured=true 여야 MemStore 연결됨
curl https://<공개주소>/health
# {"ok":true,"persistenceConfigured":true,"kakaoLocalConfigured":true,...}

# 2) MCP tools/list
curl -X POST https://<공개주소>/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'

# 3) 성장 누적 확인: 같은 roomId로 talk_to_moyo 두 번 → XP가 누적되는지
```

- MemStore가 일시적으로 끊겨도 서버는 죽지 않고 "기억 없이" 응답을 계속합니다(graceful degradation). 복구되면 다시 저장됩니다.

## 5. PlayMCP 등록

1. 카카오 클라우드에서 만든 MCP 서버 Endpoint(`https://<공개주소>/mcp`)를 PlayMCP 개발자 콘솔 → "새로운 MCP 서버 등록"에 입력.
2. 인증: 사용하지 않음.
3. 심사 통과 후 "전체 공개"로 전환 → 공모전 페이지에서 [Player 예선 참여].

> 클라우드 지원 수량 소진 시 클라우드 서버 연결 없이도 참여 가능(평가 무영향)하나, 안정성 심사를 위해 가능하면 카카오 클라우드 + MemStore 구성을 권장합니다.
