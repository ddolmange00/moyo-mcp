import { createMoyoCardSvg } from '../src/server/moyoCardImage.js';

export default function handler(req: {
  query?: Record<string, string | string[] | undefined>;
}, res: {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { send: (body: string) => void };
}) {
  const q = req.query ?? {};
  const num = (value: string | string[] | undefined, fallback: number): number => {
    const parsed = Number(firstQueryValue(value));
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const svg = createMoyoCardSvg({
    level: num(q.level, 1),
    stage: firstQueryValue(q.stage) ?? '새싹 모요',
    experience: num(q.xp, 0),
    hunger: num(q.hunger, 100),
    thirst: num(q.thirst, 100),
    happiness: num(q.happiness, 100),
    cleanliness: num(q.cleanliness, 100),
    energy: num(q.energy, 100),
    xpDelta: num(q.delta, 0)
  });

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  // 스탯이 매번 바뀌므로 짧게 캐시.
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.status(200).send(svg);
}

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
