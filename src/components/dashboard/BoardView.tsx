import { ReactNode, useEffect, useState } from 'react';
import { Board, MAX_TILES } from '@/lib/board';
import { tileStyle } from '@/lib/tileStyle';

const n = (v: number | null | undefined, d = 1) => {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = v.toFixed(d);
  const z = Number(t) === 0 ? t.replace('-', '') : t; // niente "−0"
  return z.replace('.', ',').replace('-', '−');
};

// dimensioni relative all'altezza dello schermo: tutto resta leggibile e nella pagina, dal telefono alla TV
const FS = {
  label: { fontSize: 'clamp(0.6rem, 1.5vh, 1.1rem)' },
  value: { fontSize: 'clamp(1.3rem, 5vh, 4rem)' },
  sub: { fontSize: 'clamp(0.6rem, 1.6vh, 1.2rem)' },
  big: { fontSize: 'clamp(2.6rem, 13vh, 9rem)' },
  mid: { fontSize: 'clamp(0.9rem, 2.6vh, 2rem)' },
} as const;

function Block({ children, w = 1, grid = false, accent = '' }: { children: ReactNode; w?: 1 | 2; grid?: boolean; accent?: string }) {
  return (
    <div className={`flex min-h-[7rem] min-w-0 flex-col justify-center overflow-hidden rounded-2xl border bg-card p-[1.4vh] md:min-h-0 md:basis-0 ${accent} ${w === 2 ? 'col-span-2' : ''} ${grid ? '' : w === 2 ? 'md:flex-[2]' : 'md:flex-1'}`}>
      {children}
    </div>
  );
}

function Tile({ title, value, sub, grid }: { title: string; value: string; sub?: string; grid?: boolean }) {
  const st = tileStyle(title);
  const Icon = st?.icon;
  return (
    <Block grid={grid} accent={st ? `border-l-4 ${st.border}` : ''}>
      <p className="flex items-center gap-[0.8vh] truncate font-semibold uppercase tracking-wide text-muted-foreground" style={FS.label}>
        {Icon && <Icon className={`shrink-0 ${st!.text}`} style={{ width: 'clamp(0.8rem, 2vh, 1.4rem)', height: 'clamp(0.8rem, 2vh, 1.4rem)' }} aria-hidden />}
        <span className="truncate">{title}</span>
      </p>
      <p className={`truncate font-extrabold leading-none tabular-nums ${st?.text ?? ''}`} style={FS.value}>{value}</p>
      {sub && <p className="mt-[0.4vh] truncate text-muted-foreground" style={FS.sub}>{sub}</p>}
    </Block>
  );
}

function Webcam({ cam }: { cam: NonNullable<Board['webcam']> }) {
  const [bucket, setBucket] = useState(() => Math.floor(Date.now() / (cam.refreshMinutes * 60_000)));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    const id = setInterval(() => setBucket(Math.floor(Date.now() / (cam.refreshMinutes * 60_000))), 60_000);
    return () => clearInterval(id);
  }, [cam.url, cam.refreshMinutes]);
  const src = `${cam.url}${cam.url.includes('?') ? '&' : '?'}t=${bucket}`;
  return (
    <div className="relative col-span-2 aspect-video overflow-hidden rounded-2xl border bg-muted md:row-span-2 md:aspect-auto md:min-h-0 md:min-w-0">
      {!failed && <img src={src} alt={cam.name} className="absolute inset-0 h-full w-full object-cover" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
      {failed && <p className="absolute inset-0 flex items-center justify-center text-muted-foreground" style={FS.sub}>Webcam non disponibile</p>}
      <span className="absolute bottom-[1vh] left-[1vh] rounded bg-black/55 px-2 py-0.5 text-white" style={FS.sub}>📷 {cam.name}</span>
    </div>
  );
}

/** Schermata del briefing: tutto in una pagina, senza scorrere (da md in su); su telefono i blocchi si impilano. */
export function BoardView({ board, loading }: { board: Board; loading?: boolean }) {
  const m = board.main;
  const f = board.forecast;
  const tiles = board.tiles.slice(0, MAX_TILES);
  const cam = board.webcam;

  const mainBlock = (
    <Block key="main" w={2} grid={!!cam}>
      {m ? (
        <>
          <div className="flex items-center gap-[2vh]">
            <span style={FS.big} aria-hidden>{m.icon}</span>
            <p className="font-extrabold leading-none tabular-nums" style={FS.big}>{n(m.temperature)}°</p>
            <div className="ml-auto space-y-[0.6vh] text-right" style={FS.mid}>
              <p className="font-semibold">{m.condition}</p>
              {m.humidity != null && <p><span className="text-muted-foreground">Umidità </span><strong>{n(m.humidity, 0)}%</strong></p>}
              {m.wetBulb != null && <p><span className="text-muted-foreground">Bulbo umido </span><strong>{n(m.wetBulb)}°</strong></p>}
            </div>
          </div>
          <p className="mt-[0.8vh] truncate text-muted-foreground" style={FS.sub}>{m.updated}</p>
        </>
      ) : (
        <p className="text-muted-foreground" style={FS.mid}>{loading ? 'Carico i dati…' : 'Dati non disponibili in questo momento.'}</p>
      )}
    </Block>
  );

  const forecastBlock = (
    <Block key="fc" w={2} grid={!!cam}>
      <p className="font-semibold uppercase tracking-wide text-muted-foreground" style={FS.label}>Prossime {f?.hours ?? 12} ore</p>
      {f ? (
        <div className="flex items-center gap-[2vh]">
          <span aria-hidden style={{ fontSize: 'clamp(2rem, 8vh, 5rem)' }}>{f.icon}</span>
          <div className="min-w-0">
            <p className="font-extrabold leading-tight tabular-nums" style={FS.value}>{n(f.tempMin, 0)}° / {n(f.tempMax, 0)}°</p>
            <p className="line-clamp-3 text-muted-foreground" style={FS.sub}>{f.text}</p>
          </div>
        </div>
      ) : (
        <p className="text-muted-foreground" style={FS.sub}>Previsione non disponibile in questo momento.</p>
      )}
    </Block>
  );

  if (cam) {
    // Con la webcam: 3 righe x 4 colonne; la webcam occupa 2 colonne x 2 righe (più alta, taglia meno immagine)
    return (
      <div className="grid grid-cols-2 gap-[1.2vh] md:h-full md:min-h-0 md:grid-cols-4 md:grid-rows-3">
        {mainBlock}
        <Webcam cam={cam} />
        {tiles.slice(0, 2).map((t, i) => <Tile key={i} {...t} grid />)}
        {forecastBlock}
        {tiles.slice(2, 4).map((t, i) => <Tile key={i + 2} {...t} grid />)}
      </div>
    );
  }

  // Ordine dei blocchi e righe: ogni riga contiene al massimo 4 "unità" (i blocchi larghi ne valgono 2) e i blocchi
  // si allargano a riempire la riga, così non restano buchi anche quando mancano dei dati.
  type Item = { w: number; node: ReactNode };
  const tileItem = (i: number): Item => ({ w: 1, node: <Tile key={`t${i}`} {...tiles[i]} /> });
  const items: Item[] = [{ w: 2, node: mainBlock }];
  const tl = tiles.map((_, i) => tileItem(i));
  if (cam) {
    items.push(...tl.slice(0, 4), { w: 2, node: forecastBlock }, { w: 2, node: <Webcam key="cam" cam={cam} /> }, ...tl.slice(4));
  } else {
    items.push(...tl, { w: 2, node: forecastBlock });
  }
  const rows: Item[][] = [[]];
  let used = 0;
  for (const it of items) {
    if (used + it.w > 4) { rows.push([]); used = 0; }
    rows[rows.length - 1].push(it); used += it.w;
  }

  return (
    <div className="flex flex-col gap-[1.2vh] md:h-full md:min-h-0">
      {rows.map((r, ri) => (
        <div key={ri} className="grid grid-cols-2 gap-[1.2vh] md:flex md:min-h-0 md:flex-1">
          {r.map((it) => it.node)}
        </div>
      ))}
    </div>
  );
}
