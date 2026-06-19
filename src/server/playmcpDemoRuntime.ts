const staleDemoTunnelHostPatterns = [
  /^[a-z0-9-]+\.trycloudflare\.com$/u,
  /^[a-z0-9-]+\.ngrok-free\.dev$/u
];

export function extractCloudflareTunnelUrl(output: string): string | undefined {
  return output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/u)?.[0];
}

export function extractNgrokTunnelUrl(output: string): string | undefined {
  return output.match(/https:\/\/[a-z0-9-]+\.ngrok-free\.dev/u)?.[0];
}

export function buildPlayMcpEndpoint(publicBaseUrl: string): string {
  return `${trimTrailingSlash(publicBaseUrl)}/mcp`;
}

export function updateEnvForPlayMcpTunnel(envContent: string, publicBaseUrl: string): string {
  const normalizedPublicBaseUrl = trimTrailingSlash(publicBaseUrl);
  const host = new URL(normalizedPublicBaseUrl).host;
  const entries = parseEnvLines(envContent);
  const allowedHosts = mergeAllowedHosts(entries.get('MOYO_ALLOWED_HOSTS'), host);

  entries.set('MOYO_ALLOWED_HOSTS', allowedHosts.join(','));
  entries.set('MOYO_PUBLIC_BASE_URL', normalizedPublicBaseUrl);

  return serializeEnv(entries);
}

function mergeAllowedHosts(currentValue: string | undefined, tunnelHost: string): string[] {
  const hosts = (currentValue ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean)
    .filter((host) => !isStaleDemoTunnelHost(host));

  if (!hosts.includes(tunnelHost)) {
    hosts.push(tunnelHost);
  }

  return hosts;
}

function isStaleDemoTunnelHost(host: string): boolean {
  return staleDemoTunnelHostPatterns.some((pattern) => pattern.test(host));
}

function parseEnvLines(content: string): Map<string, string> {
  const entries = new Map<string, string>();

  for (const line of content.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) {
      continue;
    }

    entries.set(trimmed.slice(0, separatorIndex), trimmed.slice(separatorIndex + 1));
  }

  return entries;
}

function serializeEnv(entries: Map<string, string>): string {
  return `${Array.from(entries.entries()).map(([key, value]) => `${key}=${value}`).join('\n')}\n`;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/u, '');
}
