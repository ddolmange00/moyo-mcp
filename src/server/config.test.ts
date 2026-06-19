import { describe, expect, it } from 'vitest';
import { createMoyoServerConfig } from './config';

describe('MOYO server config', () => {
  it('builds server options from env variables loaded before startup', () => {
    const config = createMoyoServerConfig({
      PORT: '8788',
      KAKAO_REST_API_KEY: 'server-rest-key',
      TOUR_API_SERVICE_KEY: 'tour-service-key',
      MOYO_LLM_INTENT_API_KEY: 'llm-key',
      MOYO_LLM_INTENT_MODEL: 'intent-model',
      MOYO_LLM_INTENT_ENDPOINT: 'https://llm.example.com/v1/chat/completions',
      MOYO_ALLOWED_HOSTS: '127.0.0.1, localhost, moyo.example.com',
      MOYO_PUBLIC_BASE_URL: 'https://moyo.example.com',
      MOYO_REDIS_URL: 'rediss://memstore.kakaocloud.example:6379'
    });

    expect(config).toEqual({
      port: 8788,
      kakaoRestApiKey: 'server-rest-key',
      tourApiServiceKey: 'tour-service-key',
      llmIntentApiKey: 'llm-key',
      llmIntentModel: 'intent-model',
      llmIntentEndpoint: 'https://llm.example.com/v1/chat/completions',
      allowedHosts: ['127.0.0.1', 'localhost', 'moyo.example.com'],
      publicBaseUrl: 'https://moyo.example.com',
      redisUrl: 'rediss://memstore.kakaocloud.example:6379'
    });
  });

  it('keeps safe defaults when optional deployment env variables are absent', () => {
    const config = createMoyoServerConfig({});

    expect(config).toEqual({
      port: 8787,
      kakaoRestApiKey: '',
      tourApiServiceKey: '',
      llmIntentApiKey: '',
      llmIntentModel: 'gpt-5.5',
      llmIntentEndpoint: 'https://api.openai.com/v1/chat/completions',
      allowedHosts: [],
      publicBaseUrl: undefined,
      redisUrl: ''
    });
  });

  it('accepts standard OpenAI environment variables for the LLM intent parser', () => {
    const config = createMoyoServerConfig({
      OPENAI_API_KEY: 'openai-key',
      OPENAI_MODEL: 'gpt-5.4-mini'
    });

    expect(config.llmIntentApiKey).toBe('openai-key');
    expect(config.llmIntentModel).toBe('gpt-5.4-mini');
    expect(config.llmIntentEndpoint).toBe('https://api.openai.com/v1/chat/completions');
  });

  it('derives the public base URL from Vercel production URL but leaves host check off unless explicitly enabled', () => {
    const config = createMoyoServerConfig({
      PORT: '3000',
      KAKAO_REST_API_KEY: 'server-rest-key',
      VERCEL_PROJECT_PRODUCTION_URL: 'moyo-project.vercel.app'
    });

    expect(config.publicBaseUrl).toBe('https://moyo-project.vercel.app');
    expect(config.tourApiServiceKey).toBe('');
    // 명시적 MOYO_ALLOWED_HOSTS가 없으면 호스트 검사를 켜지 않는다(클라우드 프록시 호환).
    expect(config.allowedHosts).toEqual([]);
  });

  it('keeps explicit public URL and allowed hosts ahead of platform-derived defaults', () => {
    const config = createMoyoServerConfig({
      MOYO_ALLOWED_HOSTS: 'custom.example.com',
      MOYO_PUBLIC_BASE_URL: 'https://custom.example.com',
      VERCEL_PROJECT_PRODUCTION_URL: 'moyo-project.vercel.app'
    });

    expect(config.publicBaseUrl).toBe('https://custom.example.com');
    expect(config.allowedHosts).toEqual(['custom.example.com']);
  });
});
