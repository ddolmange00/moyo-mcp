import { createMemoryMapSvg, type MemoryMapStop } from '../src/server/memoryMapImage.js';

export default function handler(req: {
  query?: Record<string, string | string[] | undefined>;
}, res: {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { send: (body: string) => void };
}) {
  const stops = parseMemoryMapStops(firstQueryValue(req.query?.places));
  const total = Number(firstQueryValue(req.query?.total) ?? stops.length);

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.status(200).send(createMemoryMapSvg({ stops, total: Number.isFinite(total) ? total : stops.length }));
}

function parseMemoryMapStops(value: string | undefined): MemoryMapStop[] {
  if (!value) {
    return [];
  }
  return value
    .split('|')
    .map((entry) => entry.split('~'))
    .filter((parts) => parts[0]?.trim())
    .map((parts) => ({
      name: parts[0],
      category: parts[1] || undefined,
      date: parts[2] || undefined
    }));
}

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
