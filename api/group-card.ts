import { createGroupCardSvg } from '../src/server/groupCardImage.js';

export default function handler(req: {
  query?: Record<string, string | string[] | undefined>;
}, res: {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { send: (body: string) => void };
}) {
  const q = req.query ?? {};
  const split = (value: string | string[] | undefined): string[] =>
    String(firstQueryValue(value) ?? '').split('|').map((s) => s.trim()).filter(Boolean);

  const topAreas = split(q.areas).map((entry) => {
    const [area, count] = entry.split('~');
    return { area, count: Number(count) || 0 };
  });
  const categoryMix = split(q.cats).map((entry) => {
    const [label, pct] = entry.split('~');
    return { label, pct: Number(pct) || 0 };
  });

  const svg = createGroupCardSvg({
    code: firstQueryValue(q.code) ?? '----',
    typeName: firstQueryValue(q.type) ?? '우리 단톡방',
    blurb: firstQueryValue(q.blurb) ?? '',
    topAreas,
    categoryMix,
    tasteTags: split(q.tags)
  });

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600');
  res.status(200).send(svg);
}

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
