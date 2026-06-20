# MOYO MCP 서버 — 카카오 클라우드 배포용 컨테이너
# 상시구동 Express MCP 서버(src/server/index.ts)를 tsx로 실행한다.
FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /app

# 의존성 먼저 설치(레이어 캐시). tsx는 dependencies에 있어 --omit=dev에도 포함된다.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 소스 + MOYO 아이콘(런타임에 /assets로 서빙) 복사
COPY tsconfig.json ./
COPY src ./src
COPY moyo-playmcp-icon.png ./

# 카드 PNG 래스터라이즈용 한글 폰트(나눔고딕). slim 컨테이너엔 CJK 폰트가 없어 번들 필수.
COPY assets ./assets

# KC는 환경변수 주입 UI가 없으므로, 빌드 설정(kc.env)을 .env로 심어 런타임에 로드한다.
# (kc.env에는 카카오 장소키·Redis URL·공개 베이스URL이 들어 있어 비공개 저장소 전제다.)
COPY kc.env ./.env

# 카카오 클라우드/컨테이너 런타임이 주입하는 PORT를 사용(기본 8787)
ENV PORT=8787
EXPOSE 8787

# 컨테이너 헬스체크: /health 200 확인
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "start"]
