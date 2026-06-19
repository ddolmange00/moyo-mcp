import { createPlaceMapSvg } from '../src/server/placeMapImage.js';

export default function handler(req: {
  query?: Record<string, string | string[] | undefined>;
}, res: {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { send: (body: string) => void };
}) {
  const query = req.query ?? {};
  const svg = createPlaceMapSvg({
    title: firstQueryValue(query.title),
    address: firstQueryValue(query.address),
    lat: firstQueryValue(query.lat),
    lng: firstQueryValue(query.lng)
  });

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.status(200).send(svg);
}

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
