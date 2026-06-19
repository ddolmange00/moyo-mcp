import { describe, expect, it, vi } from 'vitest';
import {
  applyMoyoIntentAnalysis,
  createCloudMoyoIntentAnalyzer,
  parseMoyoIntentAnalysis
} from './moyoIntentAnalysis';

describe('MOYO LLM intent analysis', () => {
  it('parses strict JSON intent analysis responses', () => {
    const analysis = parseMoyoIntentAnalysis(JSON.stringify({
      intent: 'midpoint_recommendation',
      confidence: 0.91,
      rewrittenUserText: '모요야 별내역 망우역 중간 카페 추천해줘',
      entities: {
        origins: ['별내역', '망우역'],
        category: '카페',
        constraints: ['조용한']
      }
    }));

    expect(analysis).toMatchObject({
      intent: 'midpoint_recommendation',
      confidence: 0.91,
      rewrittenUserText: '모요야 별내역 망우역 중간 카페 추천해줘',
      entities: {
        origins: ['별내역', '망우역'],
        category: '카페'
      }
    });
  });

  it('ignores low-confidence rewrites instead of corrupting the user request', () => {
    const input = {
      roomId: 'room-1',
      userText: '모요야 지금 기분 어때?',
      today: '2026-08-12'
    };

    expect(applyMoyoIntentAnalysis(input, {
      intent: 'place_recommendation',
      confidence: 0.2,
      rewrittenUserText: '모요야 강남 맛집 추천해줘'
    })).toEqual(input);
  });

  it('calls an OpenAI-compatible chat completion endpoint with a JSON schema contract', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'midpoint_recommendation',
                confidence: 0.94,
                rewrittenUserText: '모요야 별내역 망우역 중간 카페 추천해줘',
                entities: {
                  origins: ['별내역', '망우역'],
                  category: '카페'
                }
              })
            }
          }
        ]
      })
    });
    const analyzer = createCloudMoyoIntentAnalyzer({
      apiKey: 'llm-key',
      model: 'intent-model',
      endpoint: 'https://llm.example.com/v1/chat/completions',
      fetcher
    });

    const analysis = await analyzer?.({
      roomId: 'room-1',
      userText: '모요야 나 별내고 민수는 망우 쪽인데 조용히 노트북 펼 데 없나',
      today: '2026-08-12'
    });

    expect(analysis?.rewrittenUserText).toBe('모요야 별내역 망우역 중간 카페 추천해줘');
    expect(fetcher).toHaveBeenCalledWith(
      'https://llm.example.com/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer llm-key',
          'Content-Type': 'application/json'
        },
        body: expect.stringContaining('"response_format"')
      })
    );
  });
});
