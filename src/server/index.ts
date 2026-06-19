import { createMoyoHttpApp } from './moyoServer.js';
import { createMoyoServerConfig, loadMoyoEnvFile } from './config.js';
import { createMoyoStoreFromEnv } from './redisMoyoStore.js';
import { createCloudMoyoIntentAnalyzer } from '../services/moyoIntentAnalysis.js';

loadMoyoEnvFile();
const config = createMoyoServerConfig(process.env);

const app = createMoyoHttpApp({
  kakaoRestApiKey: config.kakaoRestApiKey,
  tourApiServiceKey: config.tourApiServiceKey,
  allowedHosts: config.allowedHosts,
  publicBaseUrl: config.publicBaseUrl,
  store: createMoyoStoreFromEnv(config.redisUrl),
  persistenceConfigured: Boolean(config.redisUrl),
  intentAnalyzer: createCloudMoyoIntentAnalyzer({
    apiKey: config.llmIntentApiKey,
    model: config.llmIntentModel,
    endpoint: config.llmIntentEndpoint
  })
});

app.listen(config.port, '0.0.0.0', () => {
  console.log(`MOYO MCP server listening on 0.0.0.0:${config.port}`);
  console.log(`  persistence: ${config.redisUrl ? 'MemStore/Redis' : 'in-memory (set MOYO_REDIS_URL for durable storage)'}`);
  console.log(`  kakao local: ${config.kakaoRestApiKey ? 'configured' : 'demo fallback (set KAKAO_REST_API_KEY)'}`);
});
