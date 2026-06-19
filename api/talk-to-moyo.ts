import { createMoyoHttpApp } from '../src/server/moyoServer.js';
import { createMoyoServerConfig } from '../src/server/config.js';
import { createMoyoStoreFromEnv } from '../src/server/redisMoyoStore.js';
import { createCloudMoyoIntentAnalyzer } from '../src/services/moyoIntentAnalysis.js';

const config = createMoyoServerConfig(process.env);

export default createMoyoHttpApp({
  kakaoRestApiKey: config.kakaoRestApiKey,
  tourApiServiceKey: config.tourApiServiceKey,
  allowedHosts: config.allowedHosts,
  publicBaseUrl: config.publicBaseUrl,
  // MOYO_REDIS_URL이 있으면 영속(MemStore/Redis), 없으면 인메모리 폴백.
  store: createMoyoStoreFromEnv(config.redisUrl),
  persistenceConfigured: Boolean(config.redisUrl),
  intentAnalyzer: createCloudMoyoIntentAnalyzer({
    apiKey: config.llmIntentApiKey,
    model: config.llmIntentModel,
    endpoint: config.llmIntentEndpoint
  })
});
