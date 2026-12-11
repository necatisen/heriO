// Builds short promo videos (Google Ads / YouTube) from the store screenshots.
// Input:  store/google-play/screenshots-v24/phone/<lang>/*.png (framed, 1080x1920)
// Output: store/google-play/ad-videos/birthchat-<lang>-<9x16|16x9|1x1>.mp4 (silent, ~19 s)
// Needs ffmpeg: set FFMPEG=<path to ffmpeg.exe> or have it on PATH.
// Usage:  node scripts/generate-ad-videos.cjs [en,tr]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const sharp = require('sharp');

const root = path.join(__dirname, '..');
const shotsDir = path.join(root, 'store/google-play/screenshots-v24/phone');
const outDir = path.join(root, 'store/google-play/ad-videos');
const iconPath = path.join(root, 'store/google-play/play-store-icon-512.png');
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const langs = (process.argv[2] || 'en,tr').split(',');

// Phone area inside the framed 1080x1920 store screenshots.
const SHOT = { left: 127, top: 384, width: 827, height: 1469 };
const SCREENS = ['01-explore', '02-plans', '03-birthday-twins', '04-conversation', '07-verify'];

const TEXT = {
  en: {
    tagline: 'Meet. Chat. Make plans.',
    cta: 'Free on Google Play',
    cta2: 'Download now · 18+',
    captions: {
      '01-explore': 'Swipe, like and\nsee your match score',
      '02-plans': 'Share a plan,\ngo together',
      '03-birthday-twins': 'Find your birthday twin\nand say hello',
      '04-conversation': 'Safe and simple\nmessaging',
      '07-verify': 'Blue badge with\nface verification',
    },
  },
  tr: {
    tagline: 'Tanış. Sohbet et. Plan yap.',
    cta: "Google Play'de ücretsiz",
    cta2: 'Hemen indir · 18+',
    captions: {
      '01-explore': 'Kaydır, beğen,\nuyumunu gör',
      '02-plans': 'Plan paylaş,\nbirlikte gidin',
      '03-birthday-twins': 'Doğum günü ikizini bul,\nkutla, tanış',
      '04-conversation': 'Güvenli ve\nsade mesajlaşma',
      '07-verify': 'Yüz doğrulama ile\nmavi rozet',
    },
  },
};

const FORMATS = { '9x16': [1080, 1920], '16x9': [1920, 1080], '1x1': [1080, 1080] };
const DUR = { intro: 2.5, screen: 3.2, outro: 3.5 };
const FADE = 0.5;
const FONT = 'Segoe UI, Arial, sans-serif';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function bgSvg(W, H) {
  return `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF7A59"/><stop offset="0.55" stop-color="#FF4F8B"/><stop offset="1" stop-color="#B455F5"/></linearGradient>
      <radialGradient id="o1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.22"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
      <radialGradient id="o2"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.18"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <circle cx="${W * 0.1}" cy="${H * 0.08}" r="${Math.max(W, H) * 0.45}" fill="url(#o1)"/>
    <circle cx="${W * 0.95}" cy="${H * 0.85}" r="${Math.max(W, H) * 0.5}" fill="url(#o2)"/>`;
}

function textLines(lines, x, y, size, anchor = 'middle', weight = 800, opacity = 1) {
  return lines
    .map((l, i) => `<text x="${x}" y="${y + i * Math.round(size * 1.2)}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="#FFFFFF" fill-opacity="${opacity}">${esc(l)}</text>`)
    .join('');
}

async function roundedIcon(size) {
  const r = Math.round(size * 0.22);
  return sharp(iconPath)
    .resize(size, size)
    .composite([{ input: Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}"/></svg>`), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function phoneCrop(file, h) {
  const w = Math.round((SHOT.width / SHOT.height) * h);
  const r = Math.round(w * 0.06);
  const img = await sharp(file)
    .extract(SHOT)
    .resize(w, h)
    .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}"/></svg>`), blend: 'dest-in' }])
    .png()
    .toBuffer();
  return { img, w, h, r };
}

async function brandCard(W, H, t, kind) {
  const iconSize = Math.round(Math.min(W, H) * (kind === 'intro' ? 0.3 : 0.24));
  const icon = await roundedIcon(iconSize);
  const big = Math.round(Math.min(W, H) * 0.1);
  const small = Math.round(Math.min(W, H) * 0.05);
  const iconTop = Math.round(H / 2 - iconSize * 0.95);
  const textY = iconTop + iconSize + Math.round(big * 1.15);
  const lines =
    kind === 'intro'
      ? textLines(['Birthchat'], W / 2, textY, big) + textLines([t.tagline], W / 2, textY + Math.round(small * 1.6), small, 'middle', 600, 0.95)
      : textLines([t.cta], W / 2, textY, Math.round(big * 0.75)) + textLines([t.cta2], W / 2, textY + Math.round(small * 1.7), small, 'middle', 600, 0.95);
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${bgSvg(W, H)}${lines}</svg>`);
  return sharp(svg).composite([{ input: icon, left: Math.round((W - iconSize) / 2), top: iconTop }]).png().toBuffer();
}

async function screenCard(fmt, W, H, file, caption) {
  if (fmt === '9x16') return sharp(file).resize(W, H).png().toBuffer();
  const lines = caption.split('\n');
  if (fmt === '16x9') {
    const ph = await phoneCrop(file, Math.round(H * 0.88));
    const px = Math.round(W * 0.64 - ph.w / 2);
    const py = Math.round((H - ph.h) / 2);
    const size = 78;
    const iconSize = 84;
    const tx = Math.round(W * 0.08);
    const ty = Math.round(H / 2 - ((lines.length - 1) * size * 1.2) / 2 + size * 0.35);
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${bgSvg(W, H)}
      <rect x="${px - 6}" y="${py - 6}" width="${ph.w + 12}" height="${ph.h + 12}" rx="${ph.r + 6}" fill="#FFFFFF" fill-opacity="0.12"/>
      ${textLines(['Birthchat'], tx + iconSize + 24, Math.round(H * 0.12) + 58, 48, 'start', 800)}
      ${textLines(lines, tx, ty, size, 'start')}</svg>`);
    return sharp(svg)
      .composite([
        { input: await roundedIcon(iconSize), left: tx, top: Math.round(H * 0.12) },
        { input: ph.img, left: px, top: py },
      ])
      .png()
      .toBuffer();
  }
  // 1x1: caption on top, phone below (bottom of the phone runs off the frame).
  const size = 58;
  const capTop = 90;
  const phTop = capTop + lines.length * Math.round(size * 1.2) + 20;
  const ph = await phoneCrop(file, Math.round(H * 0.9));
  const px = Math.round((W - ph.w) / 2);
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${bgSvg(W, H)}
    <rect x="${px - 6}" y="${phTop - 6}" width="${ph.w + 12}" height="${ph.h + 12}" rx="${ph.r + 6}" fill="#FFFFFF" fill-opacity="0.12"/>
    ${textLines(lines, W / 2, capTop + size * 0.8, size)}</svg>`);
  const visible = Math.min(ph.h, H - phTop);
  const phImg = await sharp(ph.img).extract({ left: 0, top: 0, width: ph.w, height: visible }).toBuffer();
  return sharp(svg).composite([{ input: phImg, left: px, top: phTop }]).png().toBuffer();
}

async function build(lang, fmt) {
  const [W, H] = FORMATS[fmt];
  const t = TEXT[lang];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `bc-ad-${lang}-${fmt}-`));
  const scenes = [];
  const add = async (buf, dur) => {
    const p = path.join(tmp, `${String(scenes.length).padStart(2, '0')}.png`);
    await sharp(buf).toFile(p);
    scenes.push({ p, dur });
  };
  await add(await brandCard(W, H, t, 'intro'), DUR.intro);
  for (const s of SCREENS) {
    const file = path.join(shotsDir, lang, `${s}.png`);
    await add(await screenCard(fmt, W, H, file, t.captions[s]), DUR.screen);
  }
  await add(await brandCard(W, H, t, 'outro'), DUR.outro);

  const args = ['-y', '-loglevel', 'error'];
  for (const s of scenes) args.push('-loop', '1', '-framerate', '30', '-t', String(s.dur), '-i', s.p);
  const parts = scenes.map((_, i) => `[${i}:v]scale=${W}:${H},setsar=1,format=yuv420p,fps=30[v${i}]`);
  let last = 'v0';
  let offset = 0;
  for (let i = 1; i < scenes.length; i++) {
    offset += scenes[i - 1].dur - FADE;
    const tr = i === 1 || i === scenes.length - 1 ? 'fade' : 'smoothleft';
    const out = i === scenes.length - 1 ? 'vout' : `x${i}`;
    parts.push(`[${last}][v${i}]xfade=transition=${tr}:duration=${FADE}:offset=${offset.toFixed(2)}[${out}]`);
    last = out;
  }
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `birthchat-${lang}-${fmt}.mp4`);
  args.push('-filter_complex', parts.join(';'), '-map', '[vout]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outFile);
  execFileSync(ffmpeg, args, { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('OK', path.relative(root, outFile));
}

(async () => {
  for (const lang of langs) for (const fmt of Object.keys(FORMATS)) await build(lang, fmt);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
