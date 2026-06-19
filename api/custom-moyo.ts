import { createCustomMoyoSvg } from '../src/server/customMoyoImage.js';

export default function handler(req: {
  query?: Record<string, string | string[] | undefined>;
}, res: {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { send: (body: string) => void };
}) {
  const items = String(firstQueryValue(req.query?.items) ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.status(200).send(createCustomMoyoSvg(items));
}

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
