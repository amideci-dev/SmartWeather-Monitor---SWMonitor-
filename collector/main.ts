const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? '*';
const CACHE_SECONDS = Number(Deno.env.get('CACHE_SECONDS') ?? '180');
const WU_API_KEY = Deno.env.get('WU_API_KEY') ?? '';
const WU_STATION_ID = Deno.env.get('WU_STATION_ID') ?? 'IPRIMI4';

const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'content-type',
  'Vary': 'Origin',
};

// ─── Station configurations ───
const XML_STATIONS = [
  { id: 'pradellnasse', code: 'T0450', hasWind: true, hasRain: true },
  { id: 'passorollemt', code: 'T0103', hasWind: true, hasRain: true },
  { id: 'passovalles', code: 'T0104', hasWind: true, hasRain: true },
  { id: 'calaita', code: 'T0429', hasWind: false, hasRain: false },
];

const HTML_STATIONS = [
  { id: 'colverde', slug: 'colverde' },
  { id: 'puntaces', slug: 'puntaces' },
  { id: 'colbricon', slug: 'colbricon' },
  { id: 'passorolle', slug: 'passorolle' },
  { id: 'rosetta', slug: 'funivia' },
  { id: 'paradiso', slug: 'paradiso' },
];

const HYDROMETERS = [
  { id: 'sanmartino', sensorId: '28240' },
  { id: 'fieraprimiero', sensorId: '11768' },
];

const SNOW_STATIONS = [
  { id: 'snow-sanmartino', campoNeveCode: '4SMC' },
  { id: 'snow-passorolle', campoNeveCode: '31RO' },
];

// ─── XML Parser helpers ───
function extractAllValues(xml: string, outerTag: string, innerTag: string): { date: string; value: number }[] {
  const results: { date: string; value: number }[] = [];
  const regex = new RegExp(`<${outerTag}[^>]*>\\s*<data>([^<]+)</data>\\s*<${innerTag}>([^<]+)</${innerTag}>`, 'g');
  let match;
  while ((match = regex.exec(xml)) !== null) {
    results.push({ date: match[1], value: parseFloat(match[2]) });
  }
  return results;
}

function extractWindValues(xml: string): { date: string; speed: number; gust: number; dir: number }[] {
  const results: { date: string; speed: number; gust: number; dir: number }[] = [];
  const regex = /<vento_al_suolo[^>]*>\s*<data>([^<]+)<\/data>\s*<v>([^<]+)<\/v>\s*<vmax>([^<]+)<\/vmax>\s*<d>([^<]+)<\/d>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    results.push({
      date: match[1],
      speed: parseFloat(match[2]) * 3.6, // m/s to km/h
      gust: parseFloat(match[3]) * 3.6,
      dir: parseFloat(match[4]),
    });
  }
  return results;
}

function getLastValue(values: { date: string; value: number }[]): { date: string; value: number } | null {
  return values.length > 0 ? values[values.length - 1] : null;
}

function getTrend(values: { value: number }[], count = 4): { trend: string; rate: number } {
  if (values.length < 2) return { trend: 'stable', rate: 0 };
  const recent = values.slice(-count);
  const first = recent[0].value;
  const last = recent[recent.length - 1].value;
  const diff = last - first;
  const hours = (count * 15) / 60;
  const rate = Math.abs(diff / hours);
  return {
    trend: diff > 0.2 ? 'rising' : diff < -0.2 ? 'falling' : 'stable',
    rate: Math.round(rate * 10) / 10,
  };
}

function degToCompass(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

function speedToBeaufort(kmh: number): { scale: number; desc: string } {
  const thresholds = [
    { max: 1, scale: 0, desc: 'Calma di vento' },
    { max: 5, scale: 1, desc: 'Bava di vento' },
    { max: 11, scale: 2, desc: 'Brezza leggera' },
    { max: 19, scale: 3, desc: 'Brezza moderata' },
    { max: 28, scale: 4, desc: 'Vento moderato' },
    { max: 38, scale: 5, desc: 'Vento teso' },
    { max: 49, scale: 6, desc: 'Vento forte' },
    { max: 61, scale: 7, desc: 'Vento forte (burrasca moderata)' },
    { max: 74, scale: 8, desc: 'Burrasca' },
    { max: 88, scale: 9, desc: 'Burrasca forte' },
    { max: 102, scale: 10, desc: 'Tempesta' },
    { max: 117, scale: 11, desc: 'Tempesta violenta' },
    { max: Infinity, scale: 12, desc: 'Uragano' },
  ];
  const t = thresholds.find(t => kmh <= t.max)!;
  return { scale: t.scale, desc: t.desc };
}

// ─── curl helper ───
// Il server di MeteoTrentino chiude la connessione TLS al fetch di Deno ("Connection reset by peer")
// ma risponde a curl. Per quel sito usiamo curl.
async function curlText(url: string, timeoutSec = 10): Promise<string> {
  const cmd = new Deno.Command('curl', {
    args: ['-sS', '-L', '--max-time', String(timeoutSec), '-A', 'Mozilla/5.0 (compatible; WeatherDashboard/1.0)', url],
    stdout: 'piped',
    stderr: 'piped',
  });
  const { code, stdout, stderr } = await cmd.output();
  if (code !== 0) {
    throw new Error(`curl exit ${code}: ${new TextDecoder().decode(stderr).trim()}`);
  }
  return new TextDecoder().decode(stdout);
}

async function fetchXmlViaProxy(url: string): Promise<string> {
  const text = await curlText(url);
  if (text.includes('<datiOggi') || text.includes('<temperatura>')) return text;
  throw new Error('MeteoTrentino: risposta XML non valida');
}

async function fetchXmlStation(config: typeof XML_STATIONS[0]) {
  try {
    const url = `https://dati.meteotrentino.it/service.asmx/ultimiDatiStazione?codice=${config.code}`;
    const xml = await fetchXmlViaProxy(url);

    // Extract summary
    const tmin = parseFloat(xml.match(/<tmin>([^<]+)/)?.[1] ?? '0');
    const tmax = parseFloat(xml.match(/<tmax>([^<]+)/)?.[1] ?? '0');
    const dailyRain = parseFloat(xml.match(/<rain>([^<]+)/)?.[1] ?? '0');
    const dateStr = xml.match(/<data>([^<]+)/)?.[1] ?? '';

    // Temperature series
    const temps = extractAllValues(xml, 'temperatura_aria', 'temperatura');
    const lastTemp = getLastValue(temps);
    // Stazione raggiunta ma senza nessuna misura oggi (es. sensori fermi): non inventare zeri
    if (!lastTemp) {
      return { id: config.id, unreachable: false, noData: true };
    }
    const tempTrend = getTrend(temps);

    // Humidity
    const humidity = extractAllValues(xml, 'umidita_relativa', 'rh');
    const lastHum = getLastValue(humidity);
    const humTrend = getTrend(humidity);

    // Rain
    const rain = extractAllValues(xml, 'precipitazione', 'pioggia');
    const lastRain = getLastValue(rain);
    const maxRainIntensity = rain.length > 1
      ? Math.max(...rain.slice(1).map((r, i) => (r.value - rain[i].value) * 4))
      : 0;

    // Wind
    let windData = null;
    if (config.hasWind) {
      const wind = extractWindValues(xml);
      if (wind.length > 0) {
        const lastWind = wind[wind.length - 1];
        const maxGust = Math.max(...wind.map(w => w.gust));
        const last4Speeds = wind.slice(-4).map(w => w.speed);
        const avgSpeed = last4Speeds.reduce((a, b) => a + b, 0) / last4Speeds.length;

        const beaufort = speedToBeaufort(lastWind.speed);
        windData = {
          direction: degToCompass(lastWind.dir),
          directionDegrees: lastWind.dir,
          speed: Math.round(lastWind.speed * 10) / 10,
          beaufort: beaufort.scale,
          beaufortDescription: beaufort.desc,
          windChill: null,
          feelsLike: null,
          averages: {
            min10: Math.round(avgSpeed * 10) / 10,
            min15: Math.round(avgSpeed * 10) / 10,
            min30: Math.round(avgSpeed * 10) / 10,
            min60: Math.round(avgSpeed * 10) / 10,
          },
          gusts: {
            lastHour: Math.round(Math.max(...wind.slice(-4).map(w => w.gust)) * 10) / 10,
            today: Math.round(maxGust * 10) / 10,
            todayTime: '—',
          },
        };
      }
    }

    // Solar radiation
    let solarRadiation = null;
    if (config.hasSolarRadiation) {
      const radiation = extractAllValues(xml, 'radiazioneglobale', 'rsg');
      const lastRad = getLastValue(radiation);
      if (lastRad) solarRadiation = Math.round(lastRad.value);
    }

    const lastUpdateDate = lastTemp?.date ? new Date(lastTemp.date) : new Date();
    const lastUpdate = `${lastUpdateDate.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })} ore ${lastUpdateDate.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;

    return {
      id: config.id,
      unreachable: false,
      lastUpdate,
      weather: {
        temperature: lastTemp?.value ?? 0,
        temperatureTrend: tempTrend.trend,
        temperatureTrendValue: tempTrend.rate,
        humidity: lastHum?.value ?? 0,
        humidityTrend: humTrend.trend,
        humidityTrendValue: humTrend.rate,
        rainIntensity: lastRain ? lastRain.value * 4 : 0, // mm/15min → mm/h
        dailyExtremes: {
          tempMin: tmin,
          tempMinTime: '—',
          tempMax: tmax,
          tempMaxTime: '—',
          maxGust: windData ? windData.gusts.today : 0,
          maxGustTime: '—',
          dailyRain,
          maxRainIntensity: Math.round(Math.max(0, maxRainIntensity) * 10) / 10,
        },
        solarRadiation,
      },
      wind: windData,
    };
  } catch (e) {
    console.error(`Error fetching XML station ${config.id}:`, e);
    return { id: config.id, unreachable: true, error: String(e) };
  }
}

// ─── HTML Scraping (PrimieroMeteo) ───
function extractTextBetween(html: string, startId: string, fallbackRegex?: RegExp): string {
  const idPattern = new RegExp(`id="${startId}"[^>]*>([^<]*(?:<[^/][^>]*>[^<]*)*)<`, 'i');
  const match = html.match(idPattern);
  if (match) return match[1].replace(/<[^>]*>/g, '').trim();
  if (fallbackRegex) {
    const fb = html.match(fallbackRegex);
    if (fb) return fb[1].trim();
  }
  return '';
}

function parseNumber(s: string): number {
  const cleaned = s.replace(/[^0-9.\-]/g, '');
  return parseFloat(cleaned) || 0;
}

// Pagina principale della stazione, es. https://www.primierometeo.it/colverde/
// (le vecchie tabella.php / 9meteo_vento_.php non esistono più: i riquadri sono nella pagina stessa)
const COMPASS_DEG: Record<string, number> = {
  N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
  S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5,
};
const DEG = '(?:°|&deg;|\\uFFFD|\\u00B0)';

function numIn(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = s.replace(/&deg;|&nbsp;/g, ' ').match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

function spanText(html: string, id: string): string | null {
  const m = html.match(new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)</span>`, 'i'));
  return m ? m[1].replace(/<[^>]*>/g, '').trim() : null;
}

function trendFromGif(html: string, id: string): string {
  const m = html.match(new RegExp(`id="${id}"[\\s\\S]{0,300}?(rising|falling|steady)\\.gif`, 'i'));
  if (!m) return 'stable';
  const t = m[1].toLowerCase();
  return t === 'rising' ? 'rising' : t === 'falling' ? 'falling' : 'stable';
}

// Minimo/massimo del giorno coerenti con la temperatura attuale
// (dopo un riavvio della stazione i valori giornalieri possono essere parziali)
function clampExtremes(temp: number, tMin: RegExpMatchArray | null, tMax: RegExpMatchArray | null, lastUpdate: string) {
  const now = lastUpdate.match(/(\d{1,2}:\d{2})\s*$/)?.[1] ?? '—';
  let min = tMin ? parseFloat(tMin[1]) : temp, minT = tMin ? tMin[2] : '—';
  let max = tMax ? parseFloat(tMax[1]) : temp, maxT = tMax ? tMax[2] : '—';
  if (min > temp) { min = temp; minT = now; }
  if (max < temp) { max = temp; maxT = now; }
  return { tempMin: min, tempMinTime: minT, tempMax: max, tempMaxTime: maxT };
}

function parsePrimieroHtml(html: string, id: string) {
  const lastUpdate = spanText(html, 'ajaxdate0') ?? '';
  const temperature = numIn(spanText(html, 'ajaxtemp'));
  const humidity = numIn(spanText(html, 'ajaxhumidity'));

  // Pagina senza valori (segnaposto vuoti): niente zeri finti
  if (temperature === null || /ore\s*:?\s*$/.test(lastUpdate) || lastUpdate === '') {
    return { id, unreachable: false, noData: true };
  }

  // Sensori fermi: la pagina pubblica 0.0 °C e 0.0 % (un'umidità esattamente 0 non è una misura reale)
  if (humidity !== null && humidity <= 0 && temperature === 0) {
    return { id, unreachable: false, noData: true };
  }

  const speedKmh = numIn(spanText(html, 'ajaxwind0')) ?? 0;
  const compass = html.match(/direzione\s+([A-Z]{1,3})/)?.[1] ?? 'N';
  const beaufortNum = html.match(/Beaufort:\s*(\d+)/i)?.[1];
  const beaufortCalc = speedToBeaufort(speedKmh);
  const beaufortDesc = html.match(/<em>\s*(.*?)\s*-\s*Beaufort/i)?.[1];

  const avg = (n: number) => {
    const m = html.match(new RegExp(`${n} min(?:</font>)?\\s*</td>\\s*<td[^>]*>\\s*([\\d.]+)\\s*km/h`, 'i'));
    return m ? parseFloat(m[1]) : speedKmh;
  };

  const pBaro = html.match(/id="ajaxbaro"[^>]*>\s*([\d.]+)\s*hpa/i);
  const pArrow = html.match(/id="ajaxbaroarrow"[\s\S]*?alt="(Rising|Falling|Steady)\s*([\d.]+)?/i);
  const pTrend = pArrow
    ? pArrow[1].toLowerCase() === 'rising' ? 'rising' : pArrow[1].toLowerCase() === 'falling' ? 'falling' : 'stable'
    : 'stable';

  const tMin = html.match(new RegExp(`T\\.min[\\s\\S]*?(-?\\d+(?:\\.\\d+)?)\\s*${DEG}\\s*C[\\s\\S]*?(\\d{1,2}:\\d{2})`));
  const tMax = html.match(new RegExp(`T\\.max[\\s\\S]*?(-?\\d+(?:\\.\\d+)?)\\s*${DEG}\\s*C[\\s\\S]*?(\\d{1,2}:\\d{2})`));
  const gustDay = html.match(/Vento<\/span>[\s\S]*?(\d+(?:\.\d+)?)\s*km\/h[\s\S]*?(\d{1,2}:\d{2})/);
  const rainDay = html.match(/Pioggia<\/span>[\s\S]*?(\d+(?:\.\d+)?)\s*mm/);
  const rainMaxRate = html.match(/\((\d+(?:\.\d+)?)\s*mm\/hr\)/);

  const gustLastHour = html.match(/ultim.{1,8}ora[\s\S]*?([\d.]+)\s*km\/h/i);
  const gustToday = html.match(/oggi<\/td>[\s\S]*?([\d.]+)\s*km\/h[\s\S]*?\((\d{1,2}:\d{2})\)/);
  const windChill = html.match(new RegExp(`windchill[\\s\\S]*?</td>\\s*<td[^>]*>\\s*(-?[\\d.]+)\\s*${DEG}`, 'i'));

  const iconName = html.match(/id="ajaxconditionicon2"[\s\S]*?<img[^>]*src="[^"]*\/([^"/]+)\.png"/i)?.[1] ?? 'sereno';
  const conditionIcon = iconName.includes('sereno') ? (iconName.includes('sera') || iconName.includes('notte') ? '🌙' : '☀️')
    : iconName.includes('coperto') ? '☁️'
    : iconName.includes('pioggia') || iconName.includes('rain') ? '🌧️'
    : iconName.includes('neve') || iconName.includes('snow') ? '🌨️'
    : '⛅';

  const maxGust = gustDay ? parseFloat(gustDay[1]) : 0;

  return {
    id,
    unreachable: false,
    lastUpdate,
    weather: {
      condition: iconName.replace(/_/g, ' '),
      conditionIcon,
      temperature,
      temperatureTrend: trendFromGif(html, 'ajaxtemparrow'),
      temperatureTrendValue: 0,
      humidity: humidity ?? 0,
      humidityTrend: 'stable',
      humidityTrendValue: 0,
      dewPoint: numIn(spanText(html, 'ajaxdew0')),
      perceivedTemp: numIn(spanText(html, 'ajaxapparenttemp')),
      wetBulb: numIn(spanText(html, 'ajaxwetbulb')),
      rainIntensity: numIn(spanText(html, 'ajaxrainratehr0')) ?? 0,
      pressure: pBaro && parseFloat(pBaro[1]) > 0 ? parseFloat(pBaro[1]) : null, // 0 = barometro assente
      pressureTrend: pTrend,
      pressureTrendValue: pArrow?.[2] ? parseFloat(pArrow[2]) : 0,
      dailyExtremes: {
        ...clampExtremes(temperature, tMin, tMax, lastUpdate),
        maxGust,
        maxGustTime: gustDay ? gustDay[2] : '—',
        dailyRain: rainDay ? parseFloat(rainDay[1]) : 0,
        maxRainIntensity: rainMaxRate ? parseFloat(rainMaxRate[1]) : 0,
      },
    },
    wind: {
      direction: compass,
      directionDegrees: COMPASS_DEG[compass] ?? 0,
      speed: speedKmh,
      beaufort: beaufortNum !== undefined ? parseInt(beaufortNum) : beaufortCalc.scale,
      beaufortDescription: beaufortDesc || beaufortCalc.desc,
      windChill: windChill ? parseFloat(windChill[1]) : null,
      feelsLike: null,
      averages: { min10: avg(10), min15: avg(15), min30: avg(30), min60: avg(60) },
      gusts: {
        lastHour: gustLastHour ? parseFloat(gustLastHour[1]) : 0,
        today: gustToday ? parseFloat(gustToday[1]) : maxGust,
        todayTime: gustToday ? gustToday[2] : '—',
      },
    },
  };
}

// ─── Funivia Rosetta: i dati stanno in due riquadri su meteotriveneto.it ───
const ROSETTA_BASE = 'https://www.meteotriveneto.it/funivia';

function parseRosetta(wx: string, wx4: string, id: string) {
  const date = spanText(wx, 'ajaxdate') ?? '';
  const time = spanText(wx, 'ajaxtime') ?? '';
  const lastUpdate = `${date} ${time}`.trim();
  const temperature = numIn(spanText(wx, 'ajaxtemp'));
  if (temperature === null || !date || !time) return { id, unreachable: false, noData: true };
  const humidity = numIn(spanText(wx, 'ajaxhumidity'));

  // I segnaposto non compilati (es. "%dewpoint%") non sono numeri
  const dew = spanText(wx, 'ajaxdew');
  const dewPoint = dew && !dew.includes('%') ? numIn(dew) : null;

  // Pressione: la stazione è a 2640 m, valori > 800 hPa non sono realistici (taratura errata)
  const baro = numIn(spanText(wx, 'ajaxbaro'));
  const pressure = baro !== null && baro >= 500 && baro <= 800 ? baro : null;

  const speedKmh = numIn(spanText(wx, 'ajaxwind')) ?? 0;
  const compass = (spanText(wx, 'ajaxwinddir') ?? wx4.match(/direzione\s+([A-Z]{1,3})/)?.[1] ?? 'N').trim();
  const calc = speedToBeaufort(speedKmh);
  const beaufortNum = wx4.match(/Beaufort:\s*(\d+)/i)?.[1];
  const beaufortDesc = wx4.match(/<em>\s*(.*?)\s*-\s*Beaufort/i)?.[1];

  const avg = (n: number) => {
    const m = wx4.match(new RegExp(`${n} min(?:</font>)?\\s*</td>\\s*<td[^>]*>\\s*([\\d.]+)\\s*km/h`, 'i'));
    return m ? parseFloat(m[1]) : speedKmh;
  };

  const tMin = wx.match(/Minima\s*<span[^>]*>\s*(-?[\d.]+)[^<\d]{0,6}<\/span>\s*ore\s*(\d{1,2}:\d{2})/i);
  const tMax = wx.match(/Massima\s*<span[^>]*>\s*(-?[\d.]+)[^<\d]{0,6}<\/span>\s*ore\s*(\d{1,2}:\d{2})/i);
  const gustDay = wx.match(/Raffica\s+vento\s+max\s*<span[^>]*>\s*([\d.]+)\s*km\/h[\s\S]*?<\/span>\s*ore\s*(\d{1,2}:\d{2})/i);
  const gustLastHour = wx4.match(/ultim.{1,8}ora[\s\S]*?([\d.]+)\s*km\/?h/i);
  const gustToday = wx4.match(/oggi<\/td>[\s\S]*?([\d.]+)\s*km\/?h[\s\S]*?\((\d{1,2}:\d{2})\)/i);
  const windChill = numIn(spanText(wx, 'ajaxwindchill'));
  const maxGust = gustDay ? parseFloat(gustDay[1]) : gustToday ? parseFloat(gustToday[1]) : 0;

  return {
    id,
    unreachable: false,
    lastUpdate,
    weather: {
      condition: 'rilevazione in quota',
      conditionIcon: '🏔️',
      temperature,
      temperatureTrend: 'stable',
      temperatureTrendValue: 0,
      humidity: humidity ?? 0,
      humidityTrend: 'stable',
      humidityTrendValue: 0,
      dewPoint,
      perceivedTemp: numIn(spanText(wx, 'ajaxapparenttemp')),
      wetBulb: numIn(spanText(wx, 'ajaxwetbulb')),
      rainIntensity: 0,
      pressure,
      pressureTrend: 'stable',
      pressureTrendValue: 0,
      dailyExtremes: {
        ...clampExtremes(temperature, tMin, tMax, lastUpdate),
        maxGust,
        maxGustTime: gustDay ? gustDay[2] : gustToday ? gustToday[2] : '—',
        dailyRain: 0,
        maxRainIntensity: 0,
      },
    },
    wind: {
      direction: compass,
      directionDegrees: COMPASS_DEG[compass] ?? 0,
      speed: speedKmh,
      beaufort: beaufortNum !== undefined ? parseInt(beaufortNum) : calc.scale,
      beaufortDescription: beaufortDesc || calc.desc,
      windChill,
      feelsLike: null,
      averages: { min10: avg(10), min15: avg(15), min30: avg(30), min60: avg(60) },
      gusts: {
        lastHour: gustLastHour ? parseFloat(gustLastHour[1]) : 0,
        today: maxGust,
        todayTime: gustToday ? gustToday[2] : gustDay ? gustDay[2] : '—',
      },
    },
  };
}

async function fetchRosetta(id: string) {
  try {
    const [wx, wx4] = await Promise.all([
      curlText(`${ROSETTA_BASE}/wx.html`),
      curlText(`${ROSETTA_BASE}/wx4.html`),
    ]);
    return parseRosetta(wx, wx4, id);
  } catch (e) {
    console.error(`Error fetching Rosetta:`, e);
    return { id, unreachable: true, error: String(e) };
  }
}

// ─── Widget vento PrimieroMeteo (9meteo_vento.php, più aggiornato della pagina principale) ───
const WIND_WIDGETS: Record<string, string> = {
  colbricon: 'https://www.primierometeo.it/colbricon/9meteo_vento.php',
  passorolle: 'https://www.primierometeo.it/passorolle/9meteo_vento.php',
  paradiso: 'https://www.primierometeo.it/paradiso/9meteo_vento_.php',
  puntaces: 'https://www.primierometeo.it/puntaces/9meteo_vento.php',
};

function parseWindWidget(html: string) {
  const t = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const w = t.match(/([\d.]+)\s+direzione\s+([A-Z]{1,3})\s+(.+?)\s*-\s*Beaufort:\s*(\d+)/);
  if (!w) return null;
  const d = t.match(/Agg\.\s*(\d{2}\/\d{2}\/\d{4})\s+ore\s+(\d{1,2}:\d{2})/);
  const n = (re: RegExp) => { const m = t.match(re); return m ? parseFloat(m[1]) : null; };
  const today = t.match(/oggi\s+([\d.]+)\s*km\/?h\s*\((\d{1,2}:\d{2})\)/i);
  return {
    time: d ? `${d[1]} ore ${d[2]}` : null,
    speed: parseFloat(w[1]), compass: w[2], bfDesc: w[3].trim(), bf: parseInt(w[4]),
    avg10: n(/10 min\s+([\d.]+)\s*km\/?h/i), avg30: n(/30 min\s+([\d.]+)\s*km\/?h/i), avg60: n(/60 min\s+([\d.]+)\s*km\/?h/i),
    gustLast: n(/ultim.{1,3}ora\s+([\d.]+)\s*km\/?h/i),
    gustToday: today ? parseFloat(today[1]) : null, gustTodayTime: today ? today[2] : null,
  };
}

// deno-lint-ignore no-explicit-any
function applyWindWidget(st: any, w: ReturnType<typeof parseWindWidget>) {
  if (!w || !st?.wind) return st;
  const wd = st.wind;
  wd.speed = w.speed;
  wd.direction = w.compass;
  wd.directionDegrees = COMPASS_DEG[w.compass] ?? wd.directionDegrees;
  wd.beaufort = w.bf;
  wd.beaufortDescription = w.bfDesc;
  if (w.avg10 !== null) wd.averages.min10 = w.avg10;
  if (w.avg30 !== null) wd.averages.min30 = w.avg30;
  if (w.avg60 !== null) wd.averages.min60 = w.avg60;
  if (w.gustLast !== null) wd.gusts.lastHour = w.gustLast;
  if (w.gustToday !== null) { wd.gusts.today = w.gustToday; wd.gusts.todayTime = w.gustTodayTime; }
  wd.updatedAt = w.time;
  return st;
}

// ─── Widget pioggia PrimieroMeteo (9meteo_pioggia.php): usato solo se la data è recente ───
const RAIN_WIDGETS: Record<string, string> = {
  colbricon: 'https://www.primierometeo.it/colbricon/9meteo_pioggia.php',
  colverde: 'https://www.primierometeo.it/colverde/9meteo_pioggia.php',
  passorolle: 'https://www.primierometeo.it/passorolle/9meteo_pioggia.php',
};

function parseRainWidget(html: string, now = new Date()) {
  const t = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const d = t.match(/Agg\.\s*(\d{2})\/(\d{2})\/(\d{4})\s+ore\s+(\d{1,2}):(\d{2})/);
  if (!d) return null;
  // ora locale (Europe/Rome) confrontata con l'ora locale attuale
  const rome = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(now).replace(' ', 'T');
  const age = Date.parse(rome + ':00Z') - Date.parse(`${d[3]}-${d[2]}-${d[1]}T${d[4].padStart(2, '0')}:${d[5]}:00Z`);
  if (!Number.isFinite(age) || age > 12 * 3600 * 1000) return null; // pluviometro fermo
  const n = (re: RegExp) => { const m = t.match(re); return m ? parseFloat(m[1]) : null; };
  const today = n(/ore\s+\d{1,2}:\d{2}\s+([\d.]+)\s*mm/);
  if (today === null) return null;
  return {
    updatedAt: `${d[1]}/${d[2]}/${d[3]} ore ${d[4]}:${d[5]}`,
    today,
    rate: n(/Instantanea\s+([\d.]+)\s*mm\s*\/\s*hr/i),
    rateMax: n(/Max\s+Istantanea\s+([\d.]+)\s*mm/i),
    h1: n(/1 ora\s+([\d.]+)\s*mm/), h3: n(/3 ore\s+([\d.]+)\s*mm/), h6: n(/6 ore\s+([\d.]+)\s*mm/),
    yesterday: n(/ieri\s+([\d.]+)\s*mm/), month: n(/mese\s+([\d.]+)\s*mm/),
  };
}

// deno-lint-ignore no-explicit-any
function applyRainWidget(st: any, r: ReturnType<typeof parseRainWidget>) {
  if (!r || !st?.weather) return st;
  const w = st.weather;
  w.dailyExtremes.dailyRain = r.today;
  if (r.rate !== null) w.rainIntensity = r.rate;
  if (r.rateMax !== null) w.dailyExtremes.maxRainIntensity = r.rateMax;
  w.rainAccum = { updatedAt: r.updatedAt, h1: r.h1, h3: r.h3, h6: r.h6, yesterday: r.yesterday, month: r.month };
  return st;
}

async function fetchHtmlStation(config: typeof HTML_STATIONS[0]) {
  if (config.id === 'rosetta') return fetchRosetta(config.id);
  try {
    const res = await fetch(`https://www.primierometeo.it/${config.slug}/`, {
      signal: AbortSignal.timeout(10000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WeatherDashboard/1.0)' },
    });
    if (!res.ok) throw new Error(`Weather HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    let html: string;
    try {
      html = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      html = new TextDecoder('windows-1252').decode(buf);
    }
    let st = parsePrimieroHtml(html, config.id);
    const wu = WIND_WIDGETS[config.id];
    const ru = RAIN_WIDGETS[config.id];
    const [wind, rain] = await Promise.all([
      wu ? curlText(wu, 10).then(parseWindWidget).catch((e) => { console.error(`Wind widget ${config.id}:`, e); return null; }) : null,
      ru ? curlText(ru, 10).then((h) => parseRainWidget(h)).catch((e) => { console.error(`Rain widget ${config.id}:`, e); return null; }) : null,
    ]);
    if (wind) st = applyWindWidget(st, wind);
    if (rain) st = applyRainWidget(st, rain);
    return st;
  } catch (e) {
    console.error(`Error fetching HTML station ${config.id}:`, e);
    return { id: config.id, unreachable: true, error: String(e) };
  }
}

// ─── WeatherUnderground ───
const WU_EXTRA = [
  { id: 'nogarili', wu: 'ITRENTOT4' },
  { id: 'bersaglieri', wu: 'IPRIMI6' },
  { id: 'siror', wu: 'IPRIMIER2' },
  { id: 'valcanali', wu: 'IPRIMI5' },
];

async function fetchWunderground(stationId = WU_STATION_ID, outId = 'croderosse') {
  try {
    if (!WU_API_KEY) throw new Error('WU_API_KEY not set');
    const res = await fetch(
      `https://api.weather.com/v2/pws/observations/current?stationId=${stationId}&format=json&units=m&apiKey=${WU_API_KEY}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const obs = data.observations?.[0];
    if (!obs) throw new Error('No observations');

    const metric = obs.metric || obs.imperial;
    const lastUpdate = new Date(obs.obsTimeLocal || obs.obsTimeUtc).toLocaleString('it-IT', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });

    return {
      id: outId,
      unreachable: false,
      lastUpdate,
      altitude: typeof metric.elev === 'number' && metric.elev > 0 ? Math.round(metric.elev) : null,
      weather: {
        condition: 'Sereno',
        conditionIcon: '☀️',
        temperature: metric.temp ?? 0,
        temperatureTrend: 'stable',
        temperatureTrendValue: 0,
        humidity: obs.humidity ?? 0,
        humidityTrend: 'stable',
        humidityTrendValue: 0,
        dewPoint: metric.dewpt ?? null,
        perceivedTemp: metric.heatIndex ?? metric.windChill ?? metric.temp ?? null,
        wetBulb: null,
        rainIntensity: metric.precipRate ?? 0,
        pressure: metric.pressure ?? null,
        pressureTrend: 'stable',
        pressureTrendValue: 0,
        dailyExtremes: {
          tempMin: metric.temp ?? 0,
          tempMinTime: '—',
          tempMax: metric.temp ?? 0,
          tempMaxTime: '—',
          maxGust: metric.windGust ?? 0,
          maxGustTime: '—',
          dailyRain: metric.precipTotal ?? 0,
          maxRainIntensity: metric.precipRate ?? 0,
        },
        visibility: obs.visibility ?? null,
        uvIndex: obs.uv ?? null,
      },
      wind: {
        direction: degToCompass(obs.winddir ?? 0),
        directionDegrees: obs.winddir ?? 0,
        speed: metric.windSpeed ?? 0,
        beaufort: speedToBeaufort(metric.windSpeed ?? 0).scale,
        beaufortDescription: speedToBeaufort(metric.windSpeed ?? 0).desc,
        windChill: metric.windChill ?? null,
        feelsLike: metric.windChill ?? null,
        averages: { min10: 0, min15: 0, min30: 0, min60: 0 },
        gusts: {
          lastHour: metric.windGust ?? 0,
          today: metric.windGust ?? 0,
          todayTime: '—',
        },
      },
    };
  } catch (e) {
    console.error('Error fetching WeatherUnderground:', e);
    return { id: outId, unreachable: true, error: String(e) };
  }
}

// ─── Hydrometers (floods.it) ───
async function fetchHydrometer(config: typeof HYDROMETERS[0]) {
  try {
    const res = await fetch(
      `https://www.floods.it/api/v1/monitoring/${config.sensorId}.json`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();

    const feature = json?.features?.[0];
    const data = feature?.properties?.data;
    if (!data?.timestamp?.length || !data?.value?.length) {
      throw new Error('No data in response');
    }

    const timestamps: number[] = data.timestamp;
    const values: number[] = data.value;
    const tz = (feature?.properties?.metadata?.tz ?? 'UTC') === 'UTC' ? 0 : 3600;
    const tzOffsetSec = feature?.properties?.s?.tz ? feature.properties.s.tz * 60 : 3600; // default CET

    // Get last 24h of readings (96 readings at 15-min intervals)
    const count = Math.min(96, timestamps.length);
    const startIdx = timestamps.length - count;
    const history: { time: string; level: number; flow: number | null }[] = [];

    for (let i = startIdx; i < timestamps.length; i++) {
      const d = new Date((timestamps[i] + tzOffsetSec) * 1000);
      const time = `${d.getUTCHours().toString().padStart(2, '0')}:${d.getUTCMinutes().toString().padStart(2, '0')}`;
      history.push({ time, level: values[i], flow: null });
    }

    const lastTs = timestamps[timestamps.length - 1];
    const lastDate = new Date((lastTs + tzOffsetSec) * 1000);
    const lastUpdate = `${lastDate.getUTCDate().toString().padStart(2, '0')}/${(lastDate.getUTCMonth() + 1).toString().padStart(2, '0')}/${lastDate.getUTCFullYear()} ore ${lastDate.getUTCHours().toString().padStart(2, '0')}:${lastDate.getUTCMinutes().toString().padStart(2, '0')}`;

    const currentLevel = values[values.length - 1];

    // Extract site name from series config
    const siteName = json?.features?.[0]?.properties?.metadata?.api_warnings || '';

    return {
      id: config.id,
      unreachable: false,
      lastUpdate,
      currentLevel,
      currentFlow: null,
      history,
    };
  } catch (e) {
    console.error(`Error fetching hydrometer ${config.id}:`, e);
    return { id: config.id, unreachable: true, error: String(e) };
  }
}

// ─── Snow / Campi Neve (MeteoTrentino JSON) ───
function getCurrentSnowSeason(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  // Season starts in October: Oct 2025 → season "2025"
  return month >= 10 ? String(year) : String(year - 1);
}

async function fetchSnowStation(config: typeof SNOW_STATIONS[0]) {
  try {
    const season = getCurrentSnowSeason();
    const url = `https://dati.meteotrentino.it/service.asmx/rilieviNeveStagionaliUnaStazioneValangheJson?stagione=${season}&camponeve=${config.campoNeveCode}`;
    const json = JSON.parse(await curlText(url));

    const obs = json?.osservazioni;
    if (!Array.isArray(obs) || obs.length === 0) {
      return { id: config.id, unreachable: false, history: [], currentDepth: 0, lastUpdate: '' };
    }

    // Un rilievo malformato non deve far cadere l'intera scheda: lo salto e ordino per data.
    const num = (v: unknown): number | null => {
      const t = String(v ?? '').trim().replace(',', '.');
      return t === '' || t === '//' || !Number.isFinite(Number(t)) ? null : Number(t);
    };
    const rows = obs.flatMap((o: any) => {
      const d = new Date(o?.DataRilievo);
      const hs = num(o?.HSnum ?? o?.HS);
      if (Number.isNaN(d.getTime()) || hs === null) return [];
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return [{ ts: d.getTime(), d, date, hs, hn: num(o?.HNnum ?? o?.HN) }];
    }).sort((a: any, b: any) => a.ts - b.ts);
    if (!rows.length) return { id: config.id, unreachable: false, history: [], currentDepth: 0, lastUpdate: '' };

    const history = rows.slice(-30).map(({ date, hs, hn }: any) => ({ date, hs, hn }));
    const last = rows[rows.length - 1];
    const lastUpdate = last.d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const currentDepth = last.hs;

    return {
      id: config.id,
      unreachable: false,
      lastUpdate,
      currentDepth,
      history,
    };
  } catch (e) {
    console.error(`Error fetching snow station ${config.id}:`, e);
    return { id: config.id, unreachable: true, error: String(e) };
  }
}

// ─── Allerta meteo provinciale (pagina di MeteoTrentino) ───
const ALERT_PAGE = 'https://www.meteotrentino.it/contatti-e-informazioni/sistema-di-allerta-provinciale/';

function htmlToText(s: string): string {
  const named: Record<string, string> = {
    nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', deg: '°',
    agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù',
    Agrave: 'À', Egrave: 'È', Eacute: 'É', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—',
  };
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' ') // celle di tabella separate da uno spazio
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&([a-zA-Z]+);/g, (m, n) => named[n] ?? m)
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

type AlertLevelName = 'gialla' | 'arancione' | 'rossa';
const levelIn = (s: string): AlertLevelName | null => {
  const m = s.match(/\b(gialla|arancione|rossa)\b/i);
  return m ? (m[1].toLowerCase() as AlertLevelName) : null;
};
const absoluteUrl = (href: string) => (/^https?:/i.test(href) ? href : new URL(href, ALERT_PAGE).toString());

function toIsoDate(s: string): string | null {
  const a = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (a) return `${a[1]}-${a[2]}-${a[3]}`;
  const b = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return b ? `${b[3]}-${b[2].padStart(2, '0')}-${b[1].padStart(2, '0')}` : null;
}

/** Legge la pagina del sistema di allerta provinciale: allerte attive e voce più recente dell'archivio. */
function parseAlertPage(html: string) {
  const section = html.match(/<h2[^>]*>\s*Allerte attive\s*<\/h2>([\s\S]*?)<h2[^>]*>\s*Archivio allerte/i)?.[1];
  if (section === undefined) throw new Error('Struttura della pagina allerte non riconosciuta');

  // Ultima voce dell'archivio (la più recente per data)
  let last: { date: string; level: AlertLevelName | null; pdfUrl: string | null } | null = null;
  const tbody = html.match(/Archivio allerte[\s\S]*?<tbody[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? '';
  for (const row of tbody.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const date = toIsoDate(htmlToText(row));
    if (!date) continue;
    if (!last || date > last.date) {
      const href = row.match(/href=["']([^"']+\.pdf[^"']*)["']/i)?.[1];
      last = { date, level: levelIn(htmlToText(row)), pdfUrl: href ? absoluteUrl(href) : null };
    }
  }

  if (/Nessuna\s+allerta\s+in\s+corso/i.test(section)) {
    return { status: 'ok', active: false, level: null, title: '', text: '', dateFrom: '', dateTo: '', pdfUrl: null, sourceUrl: ALERT_PAGE, last };
  }

  // C'è un'allerta in corso: titolo nell'<h4>, descrizione nei paragrafi, PDF nel primo link .pdf
  const title = htmlToText((section.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i)?.[1]) ?? '');
  const paragraphs = (section.match(/<p[^>]*>[\s\S]*?<\/p>/gi) ?? []).map(htmlToText).filter(Boolean);
  const plain = htmlToText(section);
  const range = plain.match(/dal\s+(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+al\s+(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i);
  const href = section.match(/href=["']([^"']+\.pdf[^"']*)["']/i)?.[1];
  return {
    status: 'ok',
    active: true,
    level: levelIn(title) ?? levelIn(plain) ?? last?.level ?? 'gialla',
    title: title || 'Allerta in corso',
    text: paragraphs.join('\n'),
    dateFrom: range?.[1] ?? '',
    dateTo: range?.[2] ?? '',
    pdfUrl: href ? absoluteUrl(href) : last?.pdfUrl ?? null,
    sourceUrl: ALERT_PAGE,
    last,
  };
}

async function fetchAlert() {
  try {
    return parseAlertPage(await curlText(ALERT_PAGE));
  } catch (e) {
    console.error('Error fetching alert page:', e);
    return { status: 'unavailable', active: false, level: null, error: String(e), sourceUrl: ALERT_PAGE };
  }
}

// ─── Previsioni locali ufficiali (meteo.report, dato aperto PAT) ───
const LOCAL_FORECASTS = [
  { id: 'san-martino', name: 'San Martino di Castrozza', elevation: 1487, file: '4c6eaca3-6537-4f5b-80bf-ff5f792b84c7' },
  { id: 'passo-rolle', name: 'Passo Rolle', elevation: 1985, file: '3a541c02-d2f4-4eb6-b300-88ae21a009be' },
];
const forecastUrl = (file: string) => `https://meteo.report/var/data/forecasts/${file}.json`;

const fcNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** start naive "2026-11-23T01:00:00" + offset in minuti → stringa naive (nessun fuso: sono ore locali) */
function addMinutesNaive(start: string, minutes: number): string {
  const d = new Date(start + 'Z');
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 19);
}

function fcBlock(obj: Record<string, Record<string, unknown>> | undefined, prefix: string, start: string) {
  if (!obj) return [];
  return Object.keys(obj)
    .filter((k) => k.startsWith(prefix))
    .map((k) => ({ offset: Number(k.slice(prefix.length)), v: obj[k] }))
    .filter((x) => Number.isFinite(x.offset))
    .sort((a, b) => a.offset - b.offset)
    .map(({ offset, v }) => ({ t: addMinutesNaive(start, offset), v }));
}

function parseLocalForecast(text: string, cfg: { id: string; name: string; elevation: number }) {
  const j = JSON.parse(text);
  const start = String(j.start ?? '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(start)) throw new Error('Previsione locale: formato data non riconosciuto');
  const common = (v: Record<string, unknown>) => ({
    rain: fcNum(v.rain_fall),
    rainProb: fcNum(v.rain_probability),
    freshSnow: fcNum(v.fresh_snow),
    snowLevel: fcNum(v.snow_level),
    freezingLevel: fcNum(v.freezing_level),
    windSpeed: fcNum(v.wind_speed),
    windGust: fcNum(v.wind_gust),
    sky: typeof v.sky_condition === 'string' && v.sky_condition ? v.sky_condition.toLowerCase() : null,
    sun: fcNum(v.sunshine_duration),
  });
  const hourly = fcBlock(j['180'], '180', start).map(({ t, v }) => ({
    t, temp: fcNum(v.temperature), windDir: fcNum(v.wind_direction), ...common(v),
  }));
  const daily = fcBlock(j['1440'], '1440', start).map(({ t, v }) => ({
    date: t.slice(0, 10), tMin: fcNum(v.temperature_minimum), tMax: fcNum(v.temperature_maximum), ...common(v),
  }));
  if (!hourly.length && !daily.length) throw new Error('Previsione locale vuota');
  return { id: cfg.id, name: cfg.name, elevation: cfg.elevation, start, end: String(j.end ?? ''), hourly, daily };
}

async function fetchLocalForecast(cfg: typeof LOCAL_FORECASTS[0]) {
  try {
    return parseLocalForecast(await curlText(forecastUrl(cfg.file), 15), cfg);
  } catch (e) {
    console.error(`Error fetching local forecast ${cfg.id}:`, e);
    return { id: cfg.id, unreachable: true, error: String(e) };
  }
}

// ─── Doline Busa Fradusta (MeteoTriveneto, pagine widget) ───
const DOLINE_SITES = [
  { id: 'busa', name: 'Fondo della Busa', role: 'fondo', slug: 'busafradusta' },
  { id: 'pendio', name: 'Pendio', role: 'pendio', slug: 'pendiofradusta' },
  { id: 'sella', name: 'Sella (sbocco aria fredda)', role: 'sella', slug: 'sellafradusta' },
  // Altopiano delle Pale: pagine widget senza umidità (temperatura, poi massima e minima del giorno)
  { id: 'rosetta', name: 'Dolina Rosetta', role: 'altro', url: 'https://doline.meteotriveneto.it/altopianopale/dolinarosetta.php' },
  { id: 'sellamanna', name: 'Sella di Manna', role: 'altro', url: 'https://doline.meteotriveneto.it/altopianopale/sellamanna.php' },
  { id: 'busamanna2', name: 'Busa di Manna 2', role: 'altro', url: 'https://doline.meteotriveneto.it/altopianopale/busamanna2.php' },
] as { id: string; name: string; role: string; slug?: string; url?: string }[];

const dolinaUrl = (c: { slug?: string; url?: string }) =>
  c.url ?? `https://doline.meteotriveneto.it/decentlabscript/${c.slug}.php`;
const DOLINE_PAGE = 'https://doline.meteotriveneto.it/monitoraggiofradusta/';

function parseDolinaPage(html: string, cfg: { id: string; name: string; role: string; slug?: string; url?: string }) {
  const text = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<title[\s\S]*?<\/title>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&deg;/g, '°');
  const d = text.match(/Agg\.\s*(\d{2})\/(\d{2})\/(\d{4})\s+ore\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!d) throw new Error('Pagina doline: data non riconosciuta');
  // I valori sono dopo la data. Il simbolo dei gradi può essere °, un carattere errato o mancare.
  const rest = text.slice((d.index ?? 0) + d[0].length);
  const temps = [...rest.matchAll(/(-?\d+(?:[.,]\d+)?)\s*[^\d\sA-Za-z]{0,3}\s*C\b/g)].map((m) => Number(m[1].replace(',', '.')));
  if (!temps.length) throw new Error('Pagina doline: temperatura non riconosciuta');
  const h = rest.match(/(\d{1,3})\s*%/);
  const hum = h ? Number(h[1]) : null;
  const ext = temps.slice(1, 3); // minimo e massimo del giorno (l'ordine non conta)
  return {
    id: cfg.id, name: cfg.name, role: cfg.role,
    time: `${d[3]}-${d[2]}-${d[1]}T${d[4]}:${d[5]}:${d[6] ?? '00'}`, // ora locale (Europe/Rome)
    temperature: Number.isFinite(temps[0]) ? temps[0] : null,
    humidity: hum !== null && hum >= 0 && hum <= 100 ? hum : null,
    tMin: ext.length === 2 ? Math.min(...ext) : null,
    tMax: ext.length === 2 ? Math.max(...ext) : null,
    sourceUrl: dolinaUrl(cfg),
  };
}

async function fetchDolina(cfg: typeof DOLINE_SITES[0]) {
  try {
    return parseDolinaPage(await curlText(dolinaUrl(cfg), 12), cfg);
  } catch (e) {
    console.error(`Error fetching dolina ${cfg.id}:`, e);
    return { id: cfg.id, name: cfg.name, role: cfg.role, unreachable: true, error: String(e) };
  }
}

// ─── Bollettino valanghe Euregio (AINEVA Trentino, file EAWS JSON) ───
const AVALANCHE_PAGE = 'https://valanghe.report/';
const AVALANCHE_REGIONS: Record<string, string> = {
  'IT-32-TN-13': 'Primiero - Pale di San Martino',
  'IT-32-TN-07': 'Lagorai settentrionale',
  'IT-32-TN-08': 'Lagorai meridionale',
};

/** Date candidate (Europe/Rome): il bollettino della sera vale per il giorno dopo. */
function avalancheDates(now = new Date()): string[] {
  const fmt = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hour12: false }).format(now));
  const day = 86400000;
  const out = [];
  if (hour >= 17) out.push(fmt(new Date(now.getTime() + day)));
  out.push(fmt(now), fmt(new Date(now.getTime() - day)));
  return [...new Set(out)];
}

const avalancheUrl = (d: string) => `https://static.avalanche.report/eaws_bulletins/${d}/${d}-IT-32-TN.json`;

// deno-lint-ignore no-explicit-any
function parseAvalanche(text: string, date: string): any | null {
  // deno-lint-ignore no-explicit-any
  let j: any;
  try { j = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(j?.bulletins)) return null;
  // deno-lint-ignore no-explicit-any
  const regions: any[] = [];
  let publishedAt: string | null = null;
  let validUntil: string | null = null;
  for (const [id, name] of Object.entries(AVALANCHE_REGIONS)) {
    // deno-lint-ignore no-explicit-any
    const b = j.bulletins.find((x: any) => (x.regions ?? []).some((r: any) => r.regionID === id));
    if (!b) continue;
    regions.push({
      id, name,
      // deno-lint-ignore no-explicit-any
      ratings: (b.dangerRatings ?? []).map((r: any) => ({
        level: String(r.mainValue ?? 'no_rating'),
        lowerBound: r.elevation?.lowerBound != null ? String(r.elevation.lowerBound) : null,
        upperBound: r.elevation?.upperBound != null ? String(r.elevation.upperBound) : null,
      })),
      // deno-lint-ignore no-explicit-any
      problems: (b.avalancheProblems ?? []).map((p: any) => ({
        type: String(p.problemType ?? ''),
        aspects: Array.isArray(p.aspects) ? p.aspects : [],
        lowerBound: p.elevation?.lowerBound != null ? String(p.elevation.lowerBound) : null,
        upperBound: p.elevation?.upperBound != null ? String(p.elevation.upperBound) : null,
      })),
      tendency: b.tendency?.[0]?.tendencyType ?? null,
    });
    publishedAt ??= b.publicationTime ?? null;
    validUntil ??= b.validTime?.endTime ?? null;
  }
  if (!regions.length) return null;
  return { status: 'ok', date, publishedAt, validUntil, regions, sourceUrl: AVALANCHE_PAGE };
}

async function fetchAvalanche() {
  let netErr = false;
  for (const d of avalancheDates()) {
    try {
      const res = await fetch(avalancheUrl(d), { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WeatherDashboard/1.0)' } });
      if (res.status === 404) continue;
      if (!res.ok) { netErr = true; continue; }
      const parsed = parseAvalanche(await res.text(), d);
      if (parsed) return parsed;
    } catch (e) {
      console.error(`Avalanche bulletin ${d}:`, e);
      netErr = true;
    }
  }
  return { status: netErr ? 'unavailable' : 'notPublished', regions: [], sourceUrl: AVALANCHE_PAGE };
}

// ─── ARPAV Veneto (feed XML, stazione nivologica Pale di San Martino) ───
const ARPAV_STATIONS = [{ id: 'arpavpale', code: '0641' }];

/** L'ARPAV indica l'ora solare (UTC+1) in YYYYMMDDHHMM: convertita in ora locale italiana. */
function arpavTime(s: string): { ts: number; day: string; hhmm: string; display: string } {
  const ts = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10) - 1, +s.slice(10, 12));
  const p = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(ts)).reduce<Record<string, string>>((a, x) => { a[x.type] = x.value; return a; }, {});
  return {
    ts, day: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}`,
    display: `${p.day}/${p.month}/${p.year} ore ${p.hour}:${p.minute}`,
  };
}

function arpavSeries(xml: string) {
  const out: Record<string, { t: ReturnType<typeof arpavTime>; value: number }[]> = {};
  for (const b of xml.matchAll(/<SENSORE>([\s\S]*?)<\/SENSORE>/g)) {
    const type = b[1].match(/<TYPE>([^<]+)<\/TYPE>/)?.[1]?.trim();
    if (!type) continue;
    out[type] = [...b[1].matchAll(/<DATI\s+ISTANTE="(\d{12})"\s*>\s*<VM>([^<]*)<\/VM>/g)]
      .map((m) => ({ t: arpavTime(m[1]), value: Number(m[2]) }))
      .filter((r) => m_ok(r.value));
  }
  return out;
}
const m_ok = (v: number) => Number.isFinite(v) && v > -999;

async function fetchArpavStation(cfg: typeof ARPAV_STATIONS[0]) {
  try {
    const xml = await curlText(`https://meteo.arpa.veneto.it/meteo/dati_meteo/xml/${cfg.code}.xml`, 15);
    if (!xml.includes('<SENSORE>')) throw new Error('ARPAV: risposta XML non valida');
    const s = arpavSeries(xml);
    const temps = s.TEMP ?? [];
    if (!temps.length) return { id: cfg.id, unreachable: false, noData: true };
    const last = temps[temps.length - 1];
    // dato più vecchio di 6 ore: sensore fermo
    if (Date.now() - last.t.ts > 6 * 3600_000) return { id: cfg.id, unreachable: false, noData: true };
    const lastOf = (k: string) => (s[k]?.length ? s[k][s[k].length - 1].value : null);
    const trend = (v: { t: { ts: number }; value: number }[]): [string, number] => {
      if (v.length < 2) return ['stable', 0];
      const a = v[Math.max(0, v.length - 3)], b = v[v.length - 1];
      const mins = Math.max(30, (b.t.ts - a.t.ts) / 60000);
      const diff = b.value - a.value;
      return [diff > 0.2 ? 'rising' : diff < -0.2 ? 'falling' : 'stable', Math.round((Math.abs(diff) / (mins / 60)) * 10) / 10];
    };
    const [tTrend, tRate] = trend(temps);
    const hum = s.UMID ?? [];
    const [hTrend, hRate] = trend(hum);
    const today = temps.filter((r) => r.t.day === last.t.day);
    const lo = today.reduce((a, r) => (r.value < a.value ? r : a), today[0]);
    const hi = today.reduce((a, r) => (r.value > a.value ? r : a), today[0]);
    const r1 = (x: number) => Math.round(x * 10) / 10;

    let wind = null;
    const ws = s.VVENTO ?? [];
    if (ws.length) {
      const kmh = ws[ws.length - 1].value * 3.6;
      const deg = lastOf('DVENTO');
      const bf = speedToBeaufort(kmh);
      const two = ws.slice(-2).map((r) => r.value * 3.6);
      wind = {
        direction: deg !== null ? degToCompass(deg) : 'N', directionDegrees: deg ?? 0,
        speed: r1(kmh), beaufort: bf.scale, beaufortDescription: bf.desc, windChill: null, feelsLike: null,
        // il feed dà medie su 30 minuti e nessuna raffica
        averages: { min10: r1(kmh), min15: r1(kmh), min30: r1(kmh), min60: r1(two.reduce((a, b) => a + b, 0) / two.length) },
        gusts: { lastHour: 0, today: 0, todayTime: '—' },
      };
    }
    const rad = lastOf('RADSOL'), snow = lastOf('LIVNEVE');
    // serie dell'altezza neve per la scheda nivometro: letture a 30 minuti e valore di fine giornata
    const sn = s.LIVNEVE ?? [];
    const daily = new Map<string, number>();
    sn.forEach((r) => daily.set(r.t.day, r.value));
    const _snow = sn.length ? {
      id: 'snow-arpavpale', unreachable: false, lastUpdate: last.t.display, currentDepth: sn[sn.length - 1].value,
      history: [...daily].map(([date, hs]) => ({ date, hs, hn: null })),
      series: sn.map((r) => ({ time: `${r.t.day}T${r.t.hhmm}`, hs: r.value })),
    } : null;
    return {
      _snow,
      id: cfg.id, unreachable: false, lastUpdate: last.t.display,
      weather: {
        temperature: last.value, temperatureTrend: tTrend, temperatureTrendValue: tRate,
        humidity: hum.length ? hum[hum.length - 1].value : 0, humidityTrend: hTrend, humidityTrendValue: hRate,
        rainIntensity: 0,
        dailyExtremes: {
          tempMin: lo.value, tempMinTime: lo.t.hhmm, tempMax: hi.value, tempMaxTime: hi.t.hhmm,
          maxGust: 0, maxGustTime: '—', dailyRain: 0, maxRainIntensity: 0,
        },
        solarRadiation: rad !== null ? Math.round(rad) : null,
        snowDepth: snow !== null ? Math.round(snow) : null,
      },
      wind,
    };
  } catch (e) {
    console.error(`Error fetching ARPAV ${cfg.id}:`, e);
    return { id: cfg.id, unreachable: true, error: String(e) };
  }
}

// ─── Collector con cache ───
async function collect() {
  // XML stations sequentially (come nell'originale) per non stressare MeteoTrentino
  const xmlResults = [];
  for (const station of XML_STATIONS) {
    xmlResults.push(await fetchXmlStation(station));
  }
  for (const station of ARPAV_STATIONS) {
    xmlResults.push(await fetchArpavStation(station));
  }
  // la scheda nivometro dell'ARPAV si ricava dallo stesso feed
  const arpavSnow: unknown[] = [];
  for (const x of xmlResults as Record<string, unknown>[]) {
    if ('_snow' in x) { if (x._snow) arpavSnow.push(x._snow); delete x._snow; }
  }
  const [htmlResults, wuResult, wuExtraResults, hydroResults, snowResults, alertResult, localForecasts, doline, avalanche] = await Promise.all([
    Promise.all(HTML_STATIONS.map(fetchHtmlStation)),
    fetchWunderground(),
    Promise.all(WU_EXTRA.map((c) => fetchWunderground(c.wu, c.id))),
    Promise.all(HYDROMETERS.map(fetchHydrometer)),
    Promise.all(SNOW_STATIONS.map(fetchSnowStation)),
    fetchAlert(),
    Promise.all(LOCAL_FORECASTS.map(fetchLocalForecast)),
    Promise.all(DOLINE_SITES.map(fetchDolina)),
    fetchAvalanche(),
  ]);
  return {
    success: true,
    timestamp: new Date().toISOString(),
    stations: [...htmlResults, ...xmlResults, wuResult, ...wuExtraResults],
    hydrometers: hydroResults,
    snowStations: [...snowResults, ...arpavSnow],
    alert: alertResult,
    localForecasts,
    doline: { pageUrl: DOLINE_PAGE, sites: doline },
    avalanche,
  };
}

let cached: { at: number; body: string } | null = null;
let inflight: Promise<string> | null = null;

async function getBody(): Promise<string> {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_SECONDS * 1000) return cached.body;
  // Più visitatori contemporanei condividono la stessa raccolta
  if (!inflight) {
    inflight = collect()
      .then((data) => {
        const body = JSON.stringify(data);
        cached = { at: Date.now(), body };
        return body;
      })
      .finally(() => { inflight = null; });
  }
  try {
    return await inflight;
  } catch (e) {
    // Se la raccolta fallisce ma c'è un dato vecchio, meglio quello che niente
    if (cached) return cached.body;
    throw e;
  }
}

Deno.serve({ port: Number(Deno.env.get('PORT') ?? '8000') }, async (req) => {
  const { pathname } = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (pathname === '/health') return new Response('ok');
  if (pathname !== '/' && pathname !== '/weather') return new Response('Not found', { status: 404 });
  try {
    const body = await getBody();
    return new Response(body, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${Math.min(CACHE_SECONDS, 60)}`,
      },
    });
  } catch (e) {
    console.error('collect failed:', e);
    return new Response(JSON.stringify({ success: false, error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

// ─── Invio periodico del JSON su un hosting via FTP (opzionale) ───
// Variabili: FTP_URL (es. ftp://ftpupload.net/htdocs/weather.json), FTP_USER, FTP_PASS, UPLOAD_SECONDS
const FTP_URL = Deno.env.get('FTP_URL');
const FTP_USER = Deno.env.get('FTP_USER') ?? '';
const FTP_PASS = Deno.env.get('FTP_PASS') ?? '';
const UPLOAD_SECONDS = Number(Deno.env.get('UPLOAD_SECONDS') ?? '300');

async function uploadToFtp() {
  const body = await getBody();
  const tmp = '/tmp/weather.json';
  await Deno.writeTextFile(tmp, body);
  // Le credenziali passano da stdin (-K -), così non compaiono nell'elenco dei processi
  const cfg = `user = "${`${FTP_USER}:${FTP_PASS}`.replace(/(["\\])/g, '\\$1')}"\n`;
  const proc = new Deno.Command('curl', {
    args: ['-sS', '--ftp-create-dirs', '--max-time', '60', '-K', '-', '-T', tmp, FTP_URL!],
    stdin: 'piped', stdout: 'piped', stderr: 'piped',
  }).spawn();
  const w = proc.stdin.getWriter();
  await w.write(new TextEncoder().encode(cfg));
  await w.close();
  const out = await proc.output();
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr).trim() || `curl exit ${out.code}`);
}

if (FTP_URL) {
  const run = async () => {
    try {
      await uploadToFtp();
      console.log(`FTP upload ok ${new Date().toISOString()}`);
    } catch (e) {
      console.error('FTP upload failed:', String(e).replace(FTP_PASS || '\u0000', '***'));
    }
  };
  run();
  setInterval(run, UPLOAD_SECONDS * 1000);
}
