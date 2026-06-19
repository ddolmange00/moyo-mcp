import { describe, expect, it } from 'vitest';
import {
  buildPlayMcpEndpoint,
  extractCloudflareTunnelUrl,
  extractNgrokTunnelUrl,
  updateEnvForPlayMcpTunnel
} from './playmcpDemoRuntime';

describe('PlayMCP demo runtime helpers', () => {
  it('extracts a quick Cloudflare tunnel URL from cloudflared output', () => {
    const output = [
      'Requesting new quick Tunnel on trycloudflare.com...',
      '|  https://wearing-visiting-insulation-colon.trycloudflare.com  |'
    ].join('\n');

    expect(extractCloudflareTunnelUrl(output)).toBe('https://wearing-visiting-insulation-colon.trycloudflare.com');
  });

  it('extracts an ngrok HTTPS tunnel URL from ngrok output', () => {
    const output = 'msg="started tunnel" obj=tunnels addr=http://localhost:8787 url=https://statute-flatterer-ventricle.ngrok-free.dev';

    expect(extractNgrokTunnelUrl(output)).toBe('https://statute-flatterer-ventricle.ngrok-free.dev');
  });

  it('updates env content with the tunnel host and public base URL without losing the Kakao key', () => {
    const updated = updateEnvForPlayMcpTunnel(
      [
        'PORT=8787',
        'KAKAO_REST_API_KEY=secret-rest-key',
        'MOYO_ALLOWED_HOSTS=127.0.0.1,localhost',
        'MOYO_PUBLIC_BASE_URL='
      ].join('\n'),
      'https://wearing-visiting-insulation-colon.trycloudflare.com'
    );

    expect(updated).toContain('KAKAO_REST_API_KEY=secret-rest-key');
    expect(updated).toContain('MOYO_ALLOWED_HOSTS=127.0.0.1,localhost,wearing-visiting-insulation-colon.trycloudflare.com');
    expect(updated).toContain('MOYO_PUBLIC_BASE_URL=https://wearing-visiting-insulation-colon.trycloudflare.com');
  });

  it('replaces stale trycloudflare hosts instead of accumulating dead demo URLs', () => {
    const updated = updateEnvForPlayMcpTunnel(
      [
        'PORT=8787',
        'KAKAO_REST_API_KEY=secret-rest-key',
        'MOYO_ALLOWED_HOSTS=127.0.0.1,localhost,old-dead-url.trycloudflare.com',
        'MOYO_PUBLIC_BASE_URL=https://old-dead-url.trycloudflare.com'
      ].join('\n'),
      'https://new-live-url.trycloudflare.com'
    );

    expect(updated).toContain('MOYO_ALLOWED_HOSTS=127.0.0.1,localhost,new-live-url.trycloudflare.com');
    expect(updated).not.toContain('old-dead-url.trycloudflare.com');
  });

  it('replaces stale ngrok hosts instead of accumulating dead demo URLs', () => {
    const updated = updateEnvForPlayMcpTunnel(
      [
        'PORT=8787',
        'KAKAO_REST_API_KEY=secret-rest-key',
        'MOYO_ALLOWED_HOSTS=127.0.0.1,localhost,old-stale-url.ngrok-free.dev',
        'MOYO_PUBLIC_BASE_URL=https://old-stale-url.ngrok-free.dev'
      ].join('\n'),
      'https://new-live-url.ngrok-free.dev'
    );

    expect(updated).toContain('MOYO_ALLOWED_HOSTS=127.0.0.1,localhost,new-live-url.ngrok-free.dev');
    expect(updated).not.toContain('old-stale-url.ngrok-free.dev');
  });

  it('builds the MCP endpoint users should paste into PlayMCP', () => {
    expect(buildPlayMcpEndpoint('https://wearing-visiting-insulation-colon.trycloudflare.com')).toBe(
      'https://wearing-visiting-insulation-colon.trycloudflare.com/mcp'
    );
  });
});
