import { PNG } from 'pngjs';

// Demo data: draws a small fake shop page in a few variants and replays a realistic
// history through the real API (so verdicts, baselines and timelines are genuine).

const W = 900;
const H = 1100;

function rect(png, x, y, w, h, [r, g, b]) {
  for (let yy = Math.max(0, y); yy < Math.min(png.height, y + h); yy++) {
    for (let xx = Math.max(0, x); xx < Math.min(png.width, x + w); xx++) {
      const i = (yy * png.width + xx) * 4;
      png.data[i] = r;
      png.data[i + 1] = g;
      png.data[i + 2] = b;
      png.data[i + 3] = 255;
    }
  }
}

/** variant: 'base' | 'minor' (tiny footer icon) | 'broken' (CTA button + price moved) */
export function drawPage(variant) {
  const png = new PNG({ width: W, height: H });
  const INK = [15, 23, 42];
  const GRAY = [148, 163, 184];
  const LIGHT = [226, 232, 240];

  rect(png, 0, 0, W, H, [245, 247, 250]);

  // header
  rect(png, 0, 0, W, 70, INK);
  rect(png, 20, 20, 120, 30, [6, 182, 212]);
  [520, 600, 680, 760].forEach((x) => rect(png, x, 28, 56, 14, GRAY));

  // hero
  rect(png, 40, 120, 420, 40, INK);
  rect(png, 40, 180, 540, 14, GRAY);
  rect(png, 40, 204, 470, 14, GRAY);
  if (variant === 'broken') {
    rect(png, 40, 240, 280, 62, [239, 68, 68]); // wrong color and bigger
  } else {
    rect(png, 40, 240, 200, 48, [16, 185, 129]);
  }

  // product cards
  const colors = [[99, 102, 241], [236, 72, 153], [245, 158, 11]];
  for (let i = 0; i < 3; i++) {
    const x = 40 + i * 290;
    rect(png, x, 340, 260, 300, [255, 255, 255]);
    rect(png, x, 340, 260, 3, LIGHT);
    rect(png, x + 12, 356, 236, 150, colors[i]);
    rect(png, x + 12, 524, 160, 16, INK);
    rect(png, x + 12, 552, 200, 10, GRAY);
    // price
    if (variant === 'broken' && i === 1) rect(png, x + 150, 590, 96, 26, [239, 68, 68]);
    else rect(png, x + 170, 592, 76, 22, [16, 185, 129]);
  }

  // table
  for (let r = 0; r < 6; r++) {
    rect(png, 40, 680 + r * 36, 820, 32, r % 2 ? [255, 255, 255] : [237, 242, 247]);
    rect(png, 56, 692 + r * 36, 150, 8, GRAY);
    rect(png, 420, 692 + r * 36, 90, 8, GRAY);
    rect(png, 760, 692 + r * 36, 60, 8, r === 2 ? [16, 185, 129] : GRAY);
  }

  // footer
  rect(png, 0, 960, W, 140, INK);
  [40, 180, 320, 460].forEach((x) => rect(png, x, 990, 100, 12, GRAY));
  rect(png, 40, 1030, 24, 24, variant === 'minor' ? [255, 255, 255] : [71, 85, 105]);
  rect(png, 80, 1038, 160, 8, [71, 85, 105]);

  return PNG.sync.write(png).toString('base64');
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Replays a history. `handle` is app.handle (Request -> Response), `key` a write key. */
export async function seedDemo({ handle, key, now = Date.now(), log = () => {} }) {
  const call = async (method, path, body) => {
    const res = await handle(
      new Request('http://seed.local' + path, {
        method,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      })
    );
    const data = await res.json();
    if (!res.ok) throw new Error(`${method} ${path}: ${data.error}`);
    return data;
  };

  const images = { base: drawPage('base'), minor: drawPage('minor'), broken: drawPage('broken') };
  let n = 0;

  const snap = async (pageKey, label, variant, daysAgo, hoursOffset, extra = {}) => {
    const out = await call('POST', '/v1/snapshots', {
      pageKey,
      url: `https://shop.example.com${pageKey}`,
      label,
      source: extra.source || 'extension',
      viewport: { width: W, height: 800 },
      image: images[variant],
      capturedAt: new Date(now - daysAgo * DAY + hoursOffset * HOUR).toISOString(),
      meta: { tag: extra.tag || '', title: pageKey.slice(1) || 'home' }
    });
    n++;
    log(`  ${pageKey} [${label}] ${variant.padEnd(6)} -> ${out.verdict}`);
    return out;
  };

  // /checkout on "staging": stable, a tiny change, a regression, then an approved redesign
  const c1 = await snap('/checkout', 'staging', 'base', 6, 0, { tag: 'Release 1.0' });
  await snap('/checkout', 'staging', 'base', 5, 2, { tag: 'Nightly run', source: 'playwright' });
  await snap('/checkout', 'staging', 'minor', 4, 1, { tag: 'Footer icon', source: 'playwright' });
  const c4 = await snap('/checkout', 'staging', 'broken', 2, 3, { tag: 'Redesign branch', source: 'playwright' });
  await call('POST', '/v1/baselines', { snapshotId: c4.id, approvedBy: 'demo (design approved)' });
  await snap('/checkout', 'staging', 'broken', 1, 4, { tag: 'After approval', source: 'playwright' });

  // same page on another system: shows the cross-label comparison (A from staging, B from qa)
  await snap('/checkout', 'qa', 'base', 1, 6, { tag: 'QA build 42' });
  await snap('/checkout', 'qa', 'broken', 0, -3, { tag: 'QA build 43' });

  // /login: clean history
  await snap('/login', 'staging', 'base', 5, 0, { tag: 'Baseline' });
  await snap('/login', 'staging', 'base', 3, 1, { source: 'playwright' });
  await snap('/login', 'staging', 'base', 1, 2, { source: 'playwright' });

  // /dashboard: an unapproved regression waiting for review
  await snap('/dashboard', 'staging', 'base', 3, 0, { tag: 'Baseline' });
  await snap('/dashboard', 'staging', 'broken', 0, -6, { tag: 'Hotfix candidate', source: 'playwright' });

  return { snapshots: n, firstCheckoutId: c1.id };
}
