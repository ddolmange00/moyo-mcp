import { loadEnvFile } from 'node:process';

export interface MoyoServerConfig {
  port: number;
  kakaoRestApiKey: string;
  tourApiServiceKey: string;
  llmIntentApiKey: string;
  llmIntentModel: string;
  llmIntentEndpoint: string;
  allowedHosts: string[];
  publicBaseUrl?: string;
  redisUrl: string;
}

export function loadMoyoEnvFile(path = '.env'): boolean {
  try {
    loadEnvFile(path);
    return true;
  } catch (error) {
    if (isMissingEnvFileError(error)) {
      return false;
    }
    throw error;
  }
}

export function createMoyoServerConfig(env: NodeJS.ProcessEnv): MoyoServerConfig {
  const publicBaseUrl = resolvePublicBaseUrl(env);
  const allowedHosts = (env.MOYO_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  // 호스트 검사를 "명시적으로" 켰을 때만(MOYO_ALLOWED_HOSTS 지정) 공개 URL 호스트도 함께 허용한다.
  // 그렇지 않으면 allowedHosts를 비워둬(=호스트 검사 끔) 클라우드 프록시/내부 헬스체크가 막히지 않게 한다.
  if (allowedHosts.length > 0 && publicBaseUrl) {
    const publicHost = new URL(publicBaseUrl).host;
    if (!allowedHosts.includes(publicHost)) {
      allowedHosts.push(publicHost);
    }
  }

  return {
    port: Number(env.PORT ?? 8787),
    kakaoRestApiKey: env.KAKAO_REST_API_KEY ?? '',
    tourApiServiceKey: env.TOUR_API_SERVICE_KEY ?? '',
    llmIntentApiKey: env.MOYO_LLM_INTENT_API_KEY ?? env.OPENAI_API_KEY ?? '',
    llmIntentModel: env.MOYO_LLM_INTENT_MODEL ?? env.OPENAI_MODEL ?? 'gpt-5.5',
    llmIntentEndpoint: env.MOYO_LLM_INTENT_ENDPOINT ?? 'https://api.openai.com/v1/chat/completions',
    allowedHosts,
    publicBaseUrl,
    redisUrl: env.MOYO_REDIS_URL ?? env.REDIS_URL ?? env.UPSTASH_REDIS_URL ?? ''
  };
}

function isMissingEnvFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

function resolvePublicBaseUrl(env: NodeJS.ProcessEnv): string | undefined {
  if (env.MOYO_PUBLIC_BASE_URL) {
    return trimTrailingSlash(env.MOYO_PUBLIC_BASE_URL);
  }

  const platformHost = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL || env.RENDER_EXTERNAL_URL;
  if (!platformHost) {
    return undefined;
  }

  return platformHost.startsWith('http')
    ? trimTrailingSlash(platformHost)
    : `https://${platformHost}`;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/u, '');
}
