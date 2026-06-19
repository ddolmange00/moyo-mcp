import { createMoyoHttpApp } from '../src/server/moyoServer.js';
import { createMoyoServerConfig } from '../src/server/config.js';
import { createCloudMoyoIntentAnalyzer } from '../src/services/moyoIntentAnalysis.js';

const config = createMoyoServerConfig(process.env);

export default createMoyoHttpApp({
  kakaoRestApiKey: config.kakaoRestApiKey,
  tourApiServiceKey: config.tourApiServiceKey,
  allowedHosts: config.allowedHosts,
  publicBaseUrl: config.publicBaseUrl,
  // health는 저장을 하지 않으므로 Redis 연결은 열지 않고 설정 여부만 보고한다.
  persistenceConfigured: Boolean(config.redisUrl),
  intentAnalyzer: createCloudMoyoIntentAnalyzer({
    apiKey: config.llmIntentApiKey,
    model: config.llmIntentModel,
    endpoint: config.llmIntentEndpoint
  })
});
