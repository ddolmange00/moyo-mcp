import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildPlayMcpEndpoint, extractNgrokTunnelUrl, updateEnvForPlayMcpTunnel } from '../src/server/playmcpDemoRuntime';

const rootDir = process.cwd();
const envPath = join(rootDir, '.env');
const localPort = readPortFromEnvFile(envPath);
const localBaseUrl = `http://127.0.0.1:${localPort}`;
const childProcesses = new Set<ChildProcess>();
const maxTunnelAttempts = 3;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    cleanupChildren(signal);
    process.exit(0);
  });
}

try {
  if (isLocalServerRunning(localBaseUrl)) {
    throw new Error(`Port ${localPort} already has a MOYO server running. Stop it with Ctrl+C, then run this command again.`);
  }

  ensureCommandExists('ngrok');
  const tunnelUrl = await startVerifiedDemoRuntime();

  const endpoint = buildPlayMcpEndpoint(tunnelUrl);

  console.log('');
  console.log('MOYO PlayMCP demo is ready.');
  console.log(`Endpoint: ${endpoint}`);
  console.log(`Health: ${tunnelUrl}/health`);
  console.log(`Image: ${tunnelUrl}/assets/moyo-playmcp-icon.png`);
  console.log('');
  console.log('Keep this terminal open. Press Ctrl+C to stop the server and tunnel.');
} catch (error) {
  cleanupChildren('SIGTERM');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

async function startVerifiedDemoRuntime(): Promise<string> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxTunnelAttempts; attempt += 1) {
    console.log(`Creating ngrok tunnel (${attempt}/${maxTunnelAttempts})...`);
    const tunnel = trackChild(spawn('ngrok', ['http', String(localPort), '--log=stdout'], {
      stdio: ['ignore', 'pipe', 'pipe']
    }));

    try {
      const tunnelUrl = await waitForTunnelUrl(tunnel);
      const updatedEnv = updateEnvForPlayMcpTunnel(readEnvFile(envPath), tunnelUrl);
      writeFileSync(envPath, updatedEnv, { mode: 0o600 });

      const server = trackChild(spawn('npm', ['run', 'dev:server'], {
        cwd: rootDir,
        stdio: ['ignore', 'pipe', 'pipe']
      }));

      server.stdout?.on('data', (chunk) => process.stdout.write(chunk));
      server.stderr?.on('data', (chunk) => process.stderr.write(chunk));

      await verifyEndpoint(tunnelUrl);
      return tunnelUrl;
    } catch (error) {
      lastError = error;
      cleanupChildren('SIGTERM');
      await sleep(1500);

      if (attempt < maxTunnelAttempts) {
        console.warn(`Tunnel attempt ${attempt} failed. Retrying with a fresh tunnel URL...`);
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('MOYO PlayMCP demo runtime could not be verified.');
}

function trackChild(child: ChildProcess): ChildProcess {
  childProcesses.add(child);
  child.once('exit', () => childProcesses.delete(child));
  return child;
}

function cleanupChildren(signal: NodeJS.Signals): void {
  for (const child of childProcesses) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

function readEnvFile(path: string): string {
  if (existsSync(path)) {
    return readFileSync(path, 'utf8');
  }

  return [
    'PORT=8787',
    'KAKAO_REST_API_KEY=',
    'MOYO_ALLOWED_HOSTS=127.0.0.1,localhost',
    'MOYO_PUBLIC_BASE_URL='
  ].join('\n');
}

function readPortFromEnvFile(path: string): number {
  const content = readEnvFile(path);
  const portLine = content.split(/\r?\n/u).find((line) => line.startsWith('PORT='));
  const port = Number(portLine?.slice('PORT='.length) || 8787);
  return Number.isFinite(port) ? port : 8787;
}

function isLocalServerRunning(baseUrl: string): boolean {
  try {
    execFileSync('curl', ['-fsS', `${baseUrl}/health`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function ensureCommandExists(command: string): void {
  try {
    execFileSync('/bin/sh', ['-lc', `command -v ${command}`], { stdio: 'ignore' });
  } catch {
    throw new Error(`${command} is required but was not found in PATH.`);
  }
}

function waitForTunnelUrl(tunnelProcess: ReturnType<typeof spawn>): Promise<string> {
  return new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for ngrok to print an HTTPS tunnel URL.'));
    }, 30000);

    const onData = (chunk: Buffer) => {
      output += chunk.toString('utf8');
      const url = extractNgrokTunnelUrl(output);
      if (url) {
        clearTimeout(timeout);
        resolve(url);
      }
    };

    tunnelProcess.stdout?.on('data', onData);
    tunnelProcess.stderr?.on('data', onData);
    tunnelProcess.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`ngrok exited before creating a tunnel. exitCode=${code ?? 'unknown'}`));
    });
  });
}

async function verifyEndpoint(publicBaseUrl: string): Promise<void> {
  const healthUrl = `${publicBaseUrl}/health`;
  const imageUrl = `${publicBaseUrl}/assets/moyo-playmcp-icon.png`;
  const deadline = Date.now() + 90000;

  while (Date.now() < deadline) {
    try {
      const health = await fetch(healthUrl);
      const image = await fetch(imageUrl, { method: 'HEAD' });
      if (health.ok && image.ok && image.headers.get('content-type')?.includes('image/png')) {
        return;
      }
    } catch {
      // Server may still be booting; retry until the deadline.
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(`MOYO server did not become healthy through ${publicBaseUrl}.`);
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
