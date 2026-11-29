import { Briefing } from '@/lib/briefing';

const W = 1080, H = 1920;
const n1 = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', ',').replace('-', '−'));

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number): number {
  const words = text.split(' '); let line = ''; let yy = y;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (c.measureText(t).width > maxW && line) { c.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  if (line) { c.fillText(line, x, yy); yy += lh; }
  return yy;
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = '/logo-mark.svg';
  });
}

/** Disegna il briefing in formato storia 1080×1920 e restituisce un PNG. */
export async function renderStory(b: Briefing): Promise<Blob> {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const logo = await loadLogo();
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const emoji = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';

  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b2545'); g.addColorStop(0.55, '#13406b'); g.addColorStop(1, '#0a1b33');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // montagne stilizzate
  c.fillStyle = 'rgba(255,255,255,0.05)';
  c.beginPath(); c.moveTo(0, 420); c.lineTo(180, 260); c.lineTo(330, 380); c.lineTo(560, 190); c.lineTo(760, 360); c.lineTo(930, 270); c.lineTo(W, 380); c.lineTo(W, 0); c.lineTo(0, 0); c.closePath(); c.fill();

  const pad = 64; let y = 120;
  const d = new Date(b.generatedAt);
  const dateStr = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome' }).format(d);
  const timeStr = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' }).format(d);

  c.fillStyle = '#7fc4ff'; c.font = `700 34px ${font}`; c.textBaseline = 'alphabetic';
  c.fillText('BRIEFING METEO', pad, y);
  c.fillStyle = '#fff'; c.font = `800 72px ${font}`; y += 90; c.fillText('San Martino', pad, y);
  c.fillStyle = 'rgba(255,255,255,0.75)'; c.font = `500 34px ${font}`; y += 56;
  c.fillText(`${dateStr.charAt(0).toUpperCase()}${dateStr.slice(1)} · ore ${timeStr}`, pad, y);

  if (logo) c.drawImage(logo, W - pad - 170, 70, 170, 170);

  // blocco principale
  y += 50;
  const bh = 380;
  rr(c, pad, y, W - 2 * pad, bh, 36); c.fillStyle = 'rgba(255,255,255,0.10)'; c.fill();
  const r = b.reference;
  if (r) {
    c.font = `130px ${emoji}`; c.fillStyle = '#fff'; c.fillText(r.icon, pad + 40, y + 190);
    c.font = `800 150px ${font}`; c.fillText(`${n1(r.temperature)}°`, pad + 230, y + 190);
    c.font = `600 40px ${font}`; c.fillStyle = '#cfe8ff'; c.fillText(r.condition, pad + 40, y + 270);
    c.font = `500 34px ${font}`; c.fillStyle = 'rgba(255,255,255,0.8)';
    c.fillText(`Umidità ${n1(r.humidity, 0)}%   ·   Bulbo umido ${n1(r.wetBulb)}°`, pad + 40, y + 330);
  } else {
    c.font = `600 40px ${font}`; c.fillStyle = '#fff'; c.fillText('Dati delle stazioni non disponibili', pad + 40, y + 200);
  }
  y += bh + 40;

  const tile = (x: number, yy: number, w: number, h: number, title: string, big: string, sub: string) => {
    rr(c, x, yy, w, h, 28); c.fillStyle = 'rgba(255,255,255,0.08)'; c.fill();
    c.fillStyle = '#7fc4ff'; c.font = `700 26px ${font}`; c.fillText(title.toUpperCase(), x + 28, yy + 48);
    c.fillStyle = '#fff'; c.font = `800 54px ${font}`; c.fillText(big, x + 28, yy + 118);
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.font = `500 28px ${font}`;
    let t = sub; while (c.measureText(t).width > w - 56 && t.length > 4) t = `${t.slice(0, -2)}…`;
    c.fillText(t, x + 28, yy + 162);
  };
  const cw = (W - 2 * pad - 24) / 2, th = 190;
  tile(pad, y, cw, th, 'Più calda', b.warmest ? `${n1(b.warmest.value)}°` : '—', b.warmest ? `${b.warmest.station} (${b.warmest.altitude} m)` : '');
  tile(pad + cw + 24, y, cw, th, 'Più fredda', b.coldest ? `${n1(b.coldest.value)}°` : '—', b.coldest ? `${b.coldest.station} (${b.coldest.altitude} m)` : '');
  y += th + 24;
  tile(pad, y, cw, th, 'Media stazioni', b.avgTemp != null ? `${n1(b.avgTemp)}°` : '—', `Umidità ${n1(b.avgHumidity, 0)}% · ${b.stationCount} stazioni`);
  tile(pad + cw + 24, y, cw, th, 'Vento max oggi', b.strongestGust ? `${n1(b.strongestGust.value, 0)} km/h` : '—', b.strongestGust ? b.strongestGust.station : `Media ${n1(b.avgWind, 0)} km/h`);
  y += th + 24;
  const snowMain = b.snow?.depth != null ? `${n1(b.snow.depth, 0)} cm` : '—';
  const snowSub = b.snow ? (b.snow.fresh && b.snow.fresh > 0 ? `di cui ${n1(b.snow.fresh, 0)} cm freschi` : 'nessuna neve fresca') : '';
  tile(pad, y, cw, th, 'Neve al suolo', snowMain, snowSub);
  tile(pad + cw + 24, y, cw, th, 'Idrometri', b.hydro.avgLevel != null ? `${n1(b.hydro.avgLevel, 2)} ${b.hydro.levelUnit}` : '—',
    b.hydro.avgFlow != null ? `portata media ${n1(b.hydro.avgFlow, 2)} ${b.hydro.flowUnit}` : `${b.hydro.count} idrometri`);
  y += th + 40;

  // previsione
  const f = b.forecast;
  const fh = 330;
  rr(c, pad, y, W - 2 * pad, fh, 36); c.fillStyle = 'rgba(127,196,255,0.16)'; c.fill();
  c.fillStyle = '#7fc4ff'; c.font = `700 28px ${font}`; c.fillText(`PROSSIME ${f?.hours ?? 12} ORE`, pad + 40, y + 58);
  if (f) {
    c.font = `64px ${emoji}`; c.fillStyle = '#fff'; c.fillText(f.icon, pad + 40, y + 140);
    c.font = `800 52px ${font}`; c.fillText(`${n1(f.tempMin, 0)}° / ${n1(f.tempMax, 0)}°`, pad + 140, y + 138);
    c.font = `500 31px ${font}`; c.fillStyle = 'rgba(255,255,255,0.9)';
    wrap(c, f.text, pad + 40, y + 200, W - 2 * pad - 80, 42);
  } else {
    c.font = `500 32px ${font}`; c.fillStyle = '#fff'; c.fillText('Previsione non disponibile', pad + 40, y + 140);
  }

  c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = `500 26px ${font}`;
  c.fillText('Dati stazioni: Meteotrentino, Primiero Meteo, MeteoTriveneto · Previsione: Open-Meteo', pad, H - 150);
  const lx = logo ? pad + 96 : pad;
  if (logo) c.drawImage(logo, pad, H - 140, 84, 84);
  c.fillStyle = '#fff'; c.font = `800 40px ${font}`;
  c.fillText('SWMonitor', lx, H - 90);
  c.fillStyle = '#7fc4ff'; c.font = `500 30px ${font}`;
  c.fillText('swmonitor.site.je', lx + 230, H - 90);

  return new Promise((res, rej) => cv.toBlob((bl) => (bl ? res(bl) : rej(new Error('Immagine non generata'))), 'image/png'));
}

export async function shareOrDownload(blob: Blob, name: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: 'Briefing meteo San Martino' }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'shared'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
