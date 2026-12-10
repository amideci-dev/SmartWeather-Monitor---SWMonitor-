<?php
/**
 * SWMonitor – collector in PHP per hosting condiviso (versione di collector/main.ts).
 * Carica questo file in htdocs insieme a config.php (vedi config.sample.php).
 * Il sito lo chiama con VITE_API_URL=/weather.php
 * La raccolta si rinnova da sola quando il file di cache ha più di CACHE_SECONDS secondi.
 */
date_default_timezone_set('Europe/Rome');
$GLOBALS['swm_config_error'] = null;
if (!defined('SWM_TEST')) {
  if (isset($_GET['debug'])) { ini_set('display_errors', '1'); error_reporting(E_ALL); }
  if (is_file(__DIR__ . '/config.php')) {
    try { require __DIR__ . '/config.php'; }
    catch (Throwable $e) { $GLOBALS['swm_config_error'] = 'config.php: ' . $e->getMessage() . ' (riga ' . $e->getLine() . ')'; }
  }
}
if (!defined('WU_API_KEY')) define('WU_API_KEY', '');
if (!defined('WU_STATION_ID')) define('WU_STATION_ID', 'IPRIMI4');
if (!defined('CACHE_SECONDS')) define('CACHE_SECONDS', 180);
if (!defined('ALLOWED_ORIGIN')) define('ALLOWED_ORIGIN', '*');

// ─── Configurazione stazioni ───
const XML_STATIONS = [
  ['id' => 'pradellnasse', 'code' => 'T0450', 'hasWind' => true],
  ['id' => 'passorollemt', 'code' => 'T0103', 'hasWind' => true],
  ['id' => 'passovalles', 'code' => 'T0104', 'hasWind' => true],
  ['id' => 'calaita', 'code' => 'T0429', 'hasWind' => false],
];
const HTML_STATIONS = [
  ['id' => 'colverde', 'slug' => 'colverde'],
  ['id' => 'puntaces', 'slug' => 'puntaces'],
  ['id' => 'colbricon', 'slug' => 'colbricon'],
  ['id' => 'passorolle', 'slug' => 'passorolle'],
  ['id' => 'rosetta', 'slug' => 'funivia'],
  ['id' => 'paradiso', 'slug' => 'paradiso'],
];
// Altre stazioni personali su Weather Underground (stessa chiave API della stazione Crode Rosse)
const WU_EXTRA = [
  ['id' => 'nogarili', 'wu' => 'ITRENTOT4'],
  ['id' => 'bersaglieri', 'wu' => 'IPRIMI6'],
  ['id' => 'siror', 'wu' => 'IPRIMIER2'],
  ['id' => 'valcanali', 'wu' => 'IPRIMI5'],
];
const HYDROMETERS = [
  ['id' => 'sanmartino', 'sensorId' => '28240'],
  ['id' => 'fieraprimiero', 'sensorId' => '11768'],
];
const SNOW_STATIONS = [
  ['id' => 'snow-sanmartino', 'campo' => '4SMC'],
  ['id' => 'snow-passorolle', 'campo' => '31RO'],
];
const ROSETTA_BASE = 'https://www.meteotriveneto.it/funivia';
const COMPASS_DEG = [
  'N' => 0, 'NNE' => 22.5, 'NE' => 45, 'ENE' => 67.5, 'E' => 90, 'ESE' => 112.5, 'SE' => 135, 'SSE' => 157.5,
  'S' => 180, 'SSW' => 202.5, 'SW' => 225, 'WSW' => 247.5, 'W' => 270, 'WNW' => 292.5, 'NW' => 315, 'NNW' => 337.5,
];
const DEG = '(?:°|&deg;|\x{FFFD}|\x{00B0})';

// ─── Utilità ───
function r1(float $x): float { return round($x, 1); }

function to_utf8(string $s): string {
  return mb_check_encoding($s, 'UTF-8') ? $s : mb_convert_encoding($s, 'UTF-8', 'Windows-1252');
}

// ─── Avanzamento della raccolta (letto dal sito con ?progress=1 per l'overlay di caricamento) ───
$SWM_PROG = null;
function swm_prog_file(): string { return __DIR__ . '/weather-progress.json'; }
function swm_prog_write(array $p): void { @file_put_contents(swm_prog_file(), json_encode($p), LOCK_EX); }
function swm_prog_start(array $keys, float $expected): void {
  global $SWM_PROG;
  $SWM_PROG = ['running' => true, 'startedAt' => time(), 'expected' => $expected, 'keys' => array_values(array_map('strval', $keys)), 'done' => []];
  swm_prog_write($SWM_PROG);
}
function swm_prog_done(string $k): void {
  global $SWM_PROG;
  if (!$SWM_PROG || in_array($k, $SWM_PROG['done'], true) || !in_array($k, $SWM_PROG['keys'], true)) return;
  $SWM_PROG['done'][] = $k;
  swm_prog_write($SWM_PROG);
}
function swm_prog_end(): void {
  global $SWM_PROG;
  if (!$SWM_PROG) return;
  $SWM_PROG['running'] = false; $SWM_PROG['finishedAt'] = time();
  swm_prog_write($SWM_PROG);
  $SWM_PROG = null;
}

/** Scarica un URL alla volta (alcuni hosting, come InfinityFree, disattivano curl_multi). */
function fetch_sequential(array $urls): array {
  $out = [];
  $t0 = microtime(true);
  foreach ($urls as $k => $u) {
    if (microtime(true) - $t0 > 60) { $out[$k] = ['body' => '', 'code' => 0, 'err' => 'tempo massimo raccolta superato', 'ms' => 0]; swm_prog_done((string)$k); continue; }
    $t1 = microtime(true);
    $ch = curl_init($u);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 4,
      CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_ENCODING => '',
      CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; WeatherDashboard/1.0)',
    ]);
    $body = curl_exec($ch);
    $out[$k] = ['body' => $body === false ? '' : (string)$body, 'code' => (int)curl_getinfo($ch, CURLINFO_HTTP_CODE), 'err' => curl_error($ch), 'ms' => (int)round((microtime(true) - $t1) * 1000)];
    curl_close($ch);
    swm_prog_done((string)$k);
  }
  return $out;
}

/** Scarica più URL in parallelo se possibile. Ritorna chiave => [body, code, err]. */
function fetch_all(array $urls): array {
  if (!function_exists('curl_multi_init') || !function_exists('curl_multi_exec')) return fetch_sequential($urls);
  $mh = curl_multi_init();
  $hs = [];
  foreach ($urls as $k => $u) {
    $ch = curl_init($u);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 4,
      CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_ENCODING => '',
      CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; WeatherDashboard/1.0)',
    ]);
    curl_multi_add_handle($mh, $ch);
    $hs[$k] = $ch;
  }
  do {
    $st = curl_multi_exec($mh, $running);
    if ($running) curl_multi_select($mh, 1.0);
  } while ($running && $st === CURLM_OK);
  $out = [];
  foreach ($hs as $k => $ch) {
    $out[$k] = [
      'body' => (string)curl_multi_getcontent($ch),
      'code' => (int)curl_getinfo($ch, CURLINFO_HTTP_CODE),
      'err' => curl_error($ch),
    ];
    curl_multi_remove_handle($mh, $ch);
    curl_close($ch);
  }
  curl_multi_close($mh);
  foreach ($out as $k => $_) swm_prog_done((string)$k);
  return $out;
}

function body_of(array $r): string {
  if ($r['code'] !== 200 || $r['body'] === '') throw new RuntimeException("HTTP {$r['code']} {$r['err']}");
  return $r['body'];
}

function err_station(string $id, Throwable $e): array {
  return ['id' => $id, 'unreachable' => true, 'error' => $e->getMessage()];
}

function degToCompass(float $deg): string {
  $d = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return $d[((int)round($deg / 22.5)) % 16];
}

function speedToBeaufort(float $kmh): array {
  $t = [[1,0,'Calma di vento'],[5,1,'Bava di vento'],[11,2,'Brezza leggera'],[19,3,'Brezza moderata'],
        [28,4,'Vento moderato'],[38,5,'Vento teso'],[49,6,'Vento forte'],[61,7,'Vento forte (burrasca moderata)'],
        [74,8,'Burrasca'],[88,9,'Burrasca forte'],[102,10,'Tempesta'],[117,11,'Tempesta violenta'],[INF,12,'Uragano']];
  foreach ($t as [$max, $scale, $desc]) if ($kmh <= $max) return ['scale' => $scale, 'desc' => $desc];
  return ['scale' => 12, 'desc' => 'Uragano'];
}

function numIn(?string $s): ?float {
  if ($s === null || $s === '') return null;
  $s = str_replace(['&deg;', '&nbsp;'], ' ', $s);
  return preg_match('~-?\d+(?:\.\d+)?~', $s, $m) ? (float)$m[0] : null;
}

function spanText(string $html, string $id): ?string {
  return preg_match('~id="' . $id . '"[^>]*>([\s\S]*?)</span>~iu', $html, $m) ? trim(strip_tags($m[1])) : null;
}

function trendFromGif(string $html, string $id): string {
  if (!preg_match('~id="' . $id . '"[\s\S]{0,300}?(rising|falling|steady)\.gif~iu', $html, $m)) return 'stable';
  $t = strtolower($m[1]);
  return $t === 'rising' ? 'rising' : ($t === 'falling' ? 'falling' : 'stable');
}

function clampExtremes(float $temp, ?array $tMin, ?array $tMax, string $lastUpdate): array {
  $now = preg_match('~(\d{1,2}:\d{2})\s*$~', $lastUpdate, $m) ? $m[1] : '—';
  $min = $tMin ? (float)$tMin[1] : $temp; $minT = $tMin ? $tMin[2] : '—';
  $max = $tMax ? (float)$tMax[1] : $temp; $maxT = $tMax ? $tMax[2] : '—';
  if ($min > $temp) { $min = $temp; $minT = $now; }
  if ($max < $temp) { $max = $temp; $maxT = $now; }
  return ['tempMin' => $min, 'tempMinTime' => $minT, 'tempMax' => $max, 'tempMaxTime' => $maxT];
}

function firstMatch(string $re, string $s): ?array { return preg_match($re, $s, $m) ? $m : null; }

// ─── MeteoTrentino XML ───
function xml_values(string $xml, string $outer, string $inner): array {
  preg_match_all('~<' . $outer . '[^>]*>\s*<data>([^<]+)</data>\s*<' . $inner . '>([^<]+)</' . $inner . '>~', $xml, $m, PREG_SET_ORDER);
  return array_map(fn($x) => ['date' => $x[1], 'value' => (float)$x[2]], $m);
}

function xml_trend(array $v, int $count = 4): array {
  if (count($v) < 2) return ['stable', 0.0];
  $recent = array_slice($v, -$count);
  $diff = end($recent)['value'] - $recent[0]['value'];
  $rate = abs($diff / (($count * 15) / 60));
  return [$diff > 0.2 ? 'rising' : ($diff < -0.2 ? 'falling' : 'stable'), round($rate, 1)];
}

function fmt_it(string $date): string {
  try { return (new DateTime($date))->format('d/m/Y \o\r\e H:i'); } catch (Throwable $e) { return date('d/m/Y \o\r\e H:i'); }
}

function parse_xml_station(string $xml, array $c): array {
  if (!str_contains($xml, '<datiOggi') && !str_contains($xml, '<temperatura>')) {
    throw new RuntimeException('MeteoTrentino: risposta XML non valida');
  }
  $tmin = (float)(firstMatch('~<tmin>([^<]+)~', $xml)[1] ?? 0);
  $tmax = (float)(firstMatch('~<tmax>([^<]+)~', $xml)[1] ?? 0);
  $dailyRain = (float)(firstMatch('~<rain>([^<]+)~', $xml)[1] ?? 0);

  $temps = xml_values($xml, 'temperatura_aria', 'temperatura');
  if (!$temps) return ['id' => $c['id'], 'unreachable' => false, 'noData' => true];
  $lastTemp = end($temps);
  [$tTrend, $tRate] = xml_trend($temps);
  $hum = xml_values($xml, 'umidita_relativa', 'rh');
  [$hTrend, $hRate] = xml_trend($hum);
  $lastHum = $hum ? end($hum) : null;
  $rain = xml_values($xml, 'precipitazione', 'pioggia');
  $lastRain = $rain ? end($rain) : null;
  $maxRain = 0.0;
  if (count($rain) > 1) {
    $d = [];
    for ($i = 1; $i < count($rain); $i++) $d[] = ($rain[$i]['value'] - $rain[$i - 1]['value']) * 4;
    $maxRain = max($d);
  }

  $wind = null;
  if (!empty($c['hasWind'])) {
    preg_match_all('~<vento_al_suolo[^>]*>\s*<data>([^<]+)</data>\s*<v>([^<]+)</v>\s*<vmax>([^<]+)</vmax>\s*<d>([^<]+)</d>~', $xml, $m, PREG_SET_ORDER);
    $w = array_map(fn($x) => ['speed' => (float)$x[2] * 3.6, 'gust' => (float)$x[3] * 3.6, 'dir' => (float)$x[4]], $m);
    if ($w) {
      $last = end($w);
      $last4 = array_slice($w, -4);
      $avg = array_sum(array_column($last4, 'speed')) / count($last4);
      $bf = speedToBeaufort($last['speed']);
      $wind = [
        'direction' => degToCompass($last['dir']), 'directionDegrees' => $last['dir'],
        'speed' => r1($last['speed']), 'beaufort' => $bf['scale'], 'beaufortDescription' => $bf['desc'],
        'windChill' => null, 'feelsLike' => null,
        'averages' => ['min10' => r1($avg), 'min15' => r1($avg), 'min30' => r1($avg), 'min60' => r1($avg)],
        'gusts' => ['lastHour' => r1(max(array_column($last4, 'gust'))), 'today' => r1(max(array_column($w, 'gust'))), 'todayTime' => '—'],
      ];
    }
  }
  $solar = null;
  if (!empty($c['hasSolar'])) {
    $rad = xml_values($xml, 'radiazioneglobale', 'rsg');
    if ($rad) $solar = (int)round(end($rad)['value']);
  }

  return [
    'id' => $c['id'], 'unreachable' => false, 'lastUpdate' => fmt_it($lastTemp['date']),
    'weather' => [
      'temperature' => $lastTemp['value'], 'temperatureTrend' => $tTrend, 'temperatureTrendValue' => $tRate,
      'humidity' => $lastHum['value'] ?? 0, 'humidityTrend' => $hTrend, 'humidityTrendValue' => $hRate,
      'rainIntensity' => $lastRain ? $lastRain['value'] * 4 : 0,
      'dailyExtremes' => [
        'tempMin' => $tmin, 'tempMinTime' => '—', 'tempMax' => $tmax, 'tempMaxTime' => '—',
        'maxGust' => $wind ? $wind['gusts']['today'] : 0, 'maxGustTime' => '—',
        'dailyRain' => $dailyRain, 'maxRainIntensity' => r1(max(0, $maxRain)),
      ],
      'solarRadiation' => $solar,
    ],
    'wind' => $wind,
  ];
}

// ─── ARPAV Veneto (feed XML, stazione nivologica Pale di San Martino) ───
const ARPAV_STATIONS = [['id' => 'arpavpale', 'code' => '0641']];

/** Serie di una grandezza: l'ARPAV indica l'ora solare (UTC+1) in YYYYMMDDHHMM. */
function arpav_series(string $xml): array {
  $out = [];
  preg_match_all('~<SENSORE>(.*?)</SENSORE>~s', $xml, $blocks);
  foreach ($blocks[1] as $b) {
    if (!preg_match('~<TYPE>([^<]+)</TYPE>~', $b, $ty)) continue;
    preg_match_all('~<DATI\s+ISTANTE="(\d{12})"\s*>\s*<VM>([^<]*)</VM>~', $b, $m, PREG_SET_ORDER);
    $rows = [];
    foreach ($m as $x) {
      if (!is_numeric($x[2]) || (float)$x[2] <= -999) continue;
      $dt = DateTime::createFromFormat('YmdHi', $x[1], new DateTimeZone('Etc/GMT-1'));
      if (!$dt) continue;
      $dt->setTimezone(new DateTimeZone('Europe/Rome'));
      $rows[] = ['dt' => $dt, 'value' => (float)$x[2]];
    }
    $out[trim($ty[1])] = $rows;
  }
  return $out;
}

function parse_arpav_station(string $xml, array $c): array {
  if (!str_contains($xml, '<SENSORE>')) throw new RuntimeException('ARPAV: risposta XML non valida');
  $s = arpav_series($xml);
  $temps = $s['TEMP'] ?? [];
  if (!$temps) return ['id' => $c['id'], 'unreachable' => false, 'noData' => true];
  $last = end($temps);
  // dato più vecchio di 6 ore: il sensore è fermo, non mostrare numeri vecchi come attuali
  if (time() - $last['dt']->getTimestamp() > 6 * 3600) return ['id' => $c['id'], 'unreachable' => false, 'noData' => true];
  $lastOf = fn(string $t) => !empty($s[$t]) ? end($s[$t])['value'] : null;
  $trend = function (array $v): array {
    if (count($v) < 2) return ['stable', 0.0];
    $a = $v[max(0, count($v) - 3)]['value']; $b = end($v)['value'];
    $mins = max(30, (end($v)['dt']->getTimestamp() - $v[max(0, count($v) - 3)]['dt']->getTimestamp()) / 60);
    $diff = $b - $a;
    return [$diff > 0.2 ? 'rising' : ($diff < -0.2 ? 'falling' : 'stable'), round(abs($diff) / ($mins / 60), 1)];
  };
  [$tTrend, $tRate] = $trend($temps);
  $hum = $s['UMID'] ?? [];
  [$hTrend, $hRate] = $trend($hum);

  $day = $last['dt']->format('Y-m-d');
  $today = array_values(array_filter($temps, fn($r) => $r['dt']->format('Y-m-d') === $day));
  $lo = $hi = $today[0];
  foreach ($today as $r) { if ($r['value'] < $lo['value']) $lo = $r; if ($r['value'] > $hi['value']) $hi = $r; }

  $wind = null;
  $ws = $s['VVENTO'] ?? [];
  if ($ws) {
    $lw = end($ws);
    $kmh = $lw['value'] * 3.6;
    $deg = $lastOf('DVENTO');
    $bf = speedToBeaufort($kmh);
    $avg = fn(int $n) => r1(array_sum(array_map(fn($r) => $r['value'] * 3.6, array_slice($ws, -$n))) / count(array_slice($ws, -$n)));
    $wind = [
      'direction' => $deg !== null ? degToCompass($deg) : 'N', 'directionDegrees' => $deg ?? 0,
      'speed' => r1($kmh), 'beaufort' => $bf['scale'], 'beaufortDescription' => $bf['desc'],
      'windChill' => null, 'feelsLike' => null,
      // il feed dà medie su 30 minuti e nessuna raffica
      'averages' => ['min10' => r1($kmh), 'min15' => r1($kmh), 'min30' => r1($kmh), 'min60' => $avg(2)],
      'gusts' => ['lastHour' => 0, 'today' => 0, 'todayTime' => '—'],
    ];
  }
  $rad = $lastOf('RADSOL');
  $snow = $lastOf('LIVNEVE');
  // serie dell'altezza neve per la scheda nivometro: tutte le letture (30 min) e il valore di fine giornata
  $sn = $s['LIVNEVE'] ?? [];
  $series = array_map(fn($r) => ['time' => $r['dt']->format('Y-m-d\TH:i'), 'hs' => $r['value']], $sn);
  $daily = [];
  foreach ($sn as $r) $daily[$r['dt']->format('Y-m-d')] = $r['value'];
  $history = []; foreach ($daily as $d => $v) $history[] = ['date' => $d, 'hs' => $v, 'hn' => null];
  return [
    '_snow' => $sn ? ['id' => 'snow-arpavpale', 'unreachable' => false, 'lastUpdate' => $last['dt']->format('d/m/Y \o\r\e H:i'),
                      'currentDepth' => end($sn)['value'], 'history' => $history, 'series' => $series] : null,
    'id' => $c['id'], 'unreachable' => false, 'lastUpdate' => $last['dt']->format('d/m/Y \o\r\e H:i'),
    'weather' => [
      'temperature' => $last['value'], 'temperatureTrend' => $tTrend, 'temperatureTrendValue' => $tRate,
      'humidity' => $hum ? end($hum)['value'] : 0, 'humidityTrend' => $hTrend, 'humidityTrendValue' => $hRate,
      'rainIntensity' => 0,
      'dailyExtremes' => [
        'tempMin' => $lo['value'], 'tempMinTime' => $lo['dt']->format('H:i'), 'tempMax' => $hi['value'], 'tempMaxTime' => $hi['dt']->format('H:i'),
        'maxGust' => 0, 'maxGustTime' => '—', 'dailyRain' => 0, 'maxRainIntensity' => 0,
      ],
      'solarRadiation' => $rad !== null ? (int)round($rad) : null,
      'snowDepth' => $snow !== null ? (int)round($snow) : null,
    ],
    'wind' => $wind,
  ];
}

// ─── PrimieroMeteo (HTML) ───
function parse_primiero(string $html, string $id): array {
  $lastUpdate = spanText($html, 'ajaxdate0') ?? '';
  $temperature = numIn(spanText($html, 'ajaxtemp'));
  $humidity = numIn(spanText($html, 'ajaxhumidity'));
  if ($temperature === null || preg_match('~ore\s*:?\s*$~', $lastUpdate) || $lastUpdate === '') {
    return ['id' => $id, 'unreachable' => false, 'noData' => true];
  }
  if ($humidity !== null && $humidity <= 0 && $temperature == 0) {
    return ['id' => $id, 'unreachable' => false, 'noData' => true];
  }

  $speed = numIn(spanText($html, 'ajaxwind0')) ?? 0.0;
  $compass = firstMatch('~direzione\s+([A-Z]{1,3})~u', $html)[1] ?? 'N';
  $bfNum = firstMatch('~Beaufort:\s*(\d+)~iu', $html)[1] ?? null;
  $bfCalc = speedToBeaufort($speed);
  $bfDesc = firstMatch('~<em>\s*(.*?)\s*-\s*Beaufort~iu', $html)[1] ?? '';

  $avg = function (int $n) use ($html, $speed) {
    $m = firstMatch('~' . $n . ' min(?:</font>)?\s*</td>\s*<td[^>]*>\s*([\d.]+)\s*km/h~iu', $html);
    return $m ? (float)$m[1] : $speed;
  };

  $pBaro = firstMatch('~id="ajaxbaro"[^>]*>\s*([\d.]+)\s*hpa~iu', $html);
  $pArrow = firstMatch('~id="ajaxbaroarrow"[\s\S]*?alt="(Rising|Falling|Steady)\s*([\d.]+)?~iu', $html);
  $pTrend = $pArrow ? (strtolower($pArrow[1]) === 'rising' ? 'rising' : (strtolower($pArrow[1]) === 'falling' ? 'falling' : 'stable')) : 'stable';

  $tMin = firstMatch('~T\.min[\s\S]*?(-?\d+(?:\.\d+)?)\s*' . DEG . '\s*C[\s\S]*?(\d{1,2}:\d{2})~u', $html);
  $tMax = firstMatch('~T\.max[\s\S]*?(-?\d+(?:\.\d+)?)\s*' . DEG . '\s*C[\s\S]*?(\d{1,2}:\d{2})~u', $html);
  $gustDay = firstMatch('~Vento</span>[\s\S]*?(\d+(?:\.\d+)?)\s*km/h[\s\S]*?(\d{1,2}:\d{2})~u', $html);
  $rainDay = firstMatch('~Pioggia</span>[\s\S]*?(\d+(?:\.\d+)?)\s*mm~u', $html);
  $rainMax = firstMatch('~\((\d+(?:\.\d+)?)\s*mm/hr\)~u', $html);
  $gustLast = firstMatch('~ultim.{1,8}ora[\s\S]*?([\d.]+)\s*km/h~iu', $html);
  $gustToday = firstMatch('~oggi</td>[\s\S]*?([\d.]+)\s*km/h[\s\S]*?\((\d{1,2}:\d{2})\)~u', $html);
  $windChill = firstMatch('~windchill[\s\S]*?</td>\s*<td[^>]*>\s*(-?[\d.]+)\s*' . DEG . '~iu', $html);

  $iconName = firstMatch('~id="ajaxconditionicon2"[\s\S]*?<img[^>]*src="[^"]*/([^"/]+)\.png"~iu', $html)[1] ?? 'sereno';
  if (str_contains($iconName, 'sereno')) $icon = (str_contains($iconName, 'sera') || str_contains($iconName, 'notte')) ? '🌙' : '☀️';
  elseif (str_contains($iconName, 'coperto')) $icon = '☁️';
  elseif (str_contains($iconName, 'pioggia') || str_contains($iconName, 'rain')) $icon = '🌧️';
  elseif (str_contains($iconName, 'neve') || str_contains($iconName, 'snow')) $icon = '🌨️';
  else $icon = '⛅';

  $maxGust = $gustDay ? (float)$gustDay[1] : 0.0;

  return [
    'id' => $id, 'unreachable' => false, 'lastUpdate' => $lastUpdate,
    'weather' => [
      'condition' => str_replace('_', ' ', $iconName), 'conditionIcon' => $icon,
      'temperature' => $temperature, 'temperatureTrend' => trendFromGif($html, 'ajaxtemparrow'), 'temperatureTrendValue' => 0,
      'humidity' => $humidity ?? 0, 'humidityTrend' => 'stable', 'humidityTrendValue' => 0,
      'dewPoint' => numIn(spanText($html, 'ajaxdew0')),
      'perceivedTemp' => numIn(spanText($html, 'ajaxapparenttemp')),
      'wetBulb' => numIn(spanText($html, 'ajaxwetbulb')),
      'rainIntensity' => numIn(spanText($html, 'ajaxrainratehr0')) ?? 0,
      'pressure' => ($pBaro && (float)$pBaro[1] > 0) ? (float)$pBaro[1] : null, // 0 = barometro assente
      'pressureTrend' => $pTrend, 'pressureTrendValue' => isset($pArrow[2]) && $pArrow[2] !== '' ? (float)$pArrow[2] : 0,
      'dailyExtremes' => clampExtremes($temperature, $tMin, $tMax, $lastUpdate) + [
        'maxGust' => $maxGust, 'maxGustTime' => $gustDay ? $gustDay[2] : '—',
        'dailyRain' => $rainDay ? (float)$rainDay[1] : 0, 'maxRainIntensity' => $rainMax ? (float)$rainMax[1] : 0,
      ],
    ],
    'wind' => [
      'direction' => $compass, 'directionDegrees' => COMPASS_DEG[$compass] ?? 0, 'speed' => $speed,
      'beaufort' => $bfNum !== null ? (int)$bfNum : $bfCalc['scale'],
      'beaufortDescription' => $bfDesc !== '' ? $bfDesc : $bfCalc['desc'],
      'windChill' => $windChill ? (float)$windChill[1] : null, 'feelsLike' => null,
      'averages' => ['min10' => $avg(10), 'min15' => $avg(15), 'min30' => $avg(30), 'min60' => $avg(60)],
      'gusts' => [
        'lastHour' => $gustLast ? (float)$gustLast[1] : 0,
        'today' => $gustToday ? (float)$gustToday[1] : $maxGust,
        'todayTime' => $gustToday ? $gustToday[2] : '—',
      ],
    ],
  ];
}

// ─── Funivia Rosetta (due riquadri su meteotriveneto.it) ───
function parse_rosetta(string $wx, string $wx4, string $id): array {
  $date = spanText($wx, 'ajaxdate') ?? '';
  $time = spanText($wx, 'ajaxtime') ?? '';
  $lastUpdate = trim("$date $time");
  $temperature = numIn(spanText($wx, 'ajaxtemp'));
  if ($temperature === null || $date === '' || $time === '') return ['id' => $id, 'unreachable' => false, 'noData' => true];
  $humidity = numIn(spanText($wx, 'ajaxhumidity'));
  $dew = spanText($wx, 'ajaxdew');
  $dewPoint = ($dew !== null && $dew !== '' && !str_contains($dew, '%')) ? numIn($dew) : null;
  $baro = numIn(spanText($wx, 'ajaxbaro'));
  $pressure = ($baro !== null && $baro >= 500 && $baro <= 800) ? $baro : null; // 2640 m: 870 hPa non è realistico

  $speed = numIn(spanText($wx, 'ajaxwind')) ?? 0.0;
  $compass = trim(spanText($wx, 'ajaxwinddir') ?? (firstMatch('~direzione\s+([A-Z]{1,3})~u', $wx4)[1] ?? 'N'));
  $calc = speedToBeaufort($speed);
  $bfNum = firstMatch('~Beaufort:\s*(\d+)~iu', $wx4)[1] ?? null;
  $bfDesc = firstMatch('~<em>\s*(.*?)\s*-\s*Beaufort~iu', $wx4)[1] ?? '';
  $avg = function (int $n) use ($wx4, $speed) {
    $m = firstMatch('~' . $n . ' min(?:</font>)?\s*</td>\s*<td[^>]*>\s*([\d.]+)\s*km/h~iu', $wx4);
    return $m ? (float)$m[1] : $speed;
  };

  $tMin = firstMatch('~Minima\s*<span[^>]*>\s*(-?[\d.]+)[^<\d]{0,6}</span>\s*ore\s*(\d{1,2}:\d{2})~iu', $wx);
  $tMax = firstMatch('~Massima\s*<span[^>]*>\s*(-?[\d.]+)[^<\d]{0,6}</span>\s*ore\s*(\d{1,2}:\d{2})~iu', $wx);
  $gustDay = firstMatch('~Raffica\s+vento\s+max\s*<span[^>]*>\s*([\d.]+)\s*km/h[\s\S]*?</span>\s*ore\s*(\d{1,2}:\d{2})~iu', $wx);
  $gustLast = firstMatch('~ultim.{1,8}ora[\s\S]*?([\d.]+)\s*km/?h~iu', $wx4);
  $gustToday = firstMatch('~oggi</td>[\s\S]*?([\d.]+)\s*km/?h[\s\S]*?\((\d{1,2}:\d{2})\)~iu', $wx4);
  $maxGust = $gustDay ? (float)$gustDay[1] : ($gustToday ? (float)$gustToday[1] : 0.0);

  return [
    'id' => $id, 'unreachable' => false, 'lastUpdate' => $lastUpdate,
    'weather' => [
      'condition' => 'rilevazione in quota', 'conditionIcon' => '🏔️',
      'temperature' => $temperature, 'temperatureTrend' => 'stable', 'temperatureTrendValue' => 0,
      'humidity' => $humidity ?? 0, 'humidityTrend' => 'stable', 'humidityTrendValue' => 0,
      'dewPoint' => $dewPoint, 'perceivedTemp' => numIn(spanText($wx, 'ajaxapparenttemp')),
      'wetBulb' => numIn(spanText($wx, 'ajaxwetbulb')), 'rainIntensity' => 0,
      'pressure' => $pressure, 'pressureTrend' => 'stable', 'pressureTrendValue' => 0,
      'dailyExtremes' => clampExtremes($temperature, $tMin, $tMax, $lastUpdate) + [
        'maxGust' => $maxGust, 'maxGustTime' => $gustDay ? $gustDay[2] : ($gustToday ? $gustToday[2] : '—'),
        'dailyRain' => 0, 'maxRainIntensity' => 0,
      ],
    ],
    'wind' => [
      'direction' => $compass, 'directionDegrees' => COMPASS_DEG[$compass] ?? 0, 'speed' => $speed,
      'beaufort' => $bfNum !== null ? (int)$bfNum : $calc['scale'],
      'beaufortDescription' => $bfDesc !== '' ? $bfDesc : $calc['desc'],
      'windChill' => numIn(spanText($wx, 'ajaxwindchill')), 'feelsLike' => null,
      'averages' => ['min10' => $avg(10), 'min15' => $avg(15), 'min30' => $avg(30), 'min60' => $avg(60)],
      'gusts' => ['lastHour' => $gustLast ? (float)$gustLast[1] : 0, 'today' => $maxGust, 'todayTime' => $gustToday ? $gustToday[2] : ($gustDay ? $gustDay[2] : '—')],
    ],
  ];
}

// ─── Weather Underground (Crode Rosse) ───
function parse_wu(string $json, string $id = 'croderosse'): array {
  $data = json_decode($json, true);
  $obs = $data['observations'][0] ?? null;
  if (!$obs) throw new RuntimeException('No observations');
  $m = $obs['metric'] ?? $obs['imperial'] ?? [];
  $when = $obs['obsTimeLocal'] ?? $obs['obsTimeUtc'] ?? 'now';
  try { $lastUpdate = (new DateTime($when))->format('d/m/Y, H:i'); } catch (Throwable $e) { $lastUpdate = date('d/m/Y, H:i'); }
  $temp = $m['temp'] ?? 0;
  $wspd = $m['windSpeed'] ?? 0;
  $bf = speedToBeaufort((float)$wspd);
  return [
    'id' => $id, 'unreachable' => false, 'lastUpdate' => $lastUpdate,
    'altitude' => isset($m['elev']) && is_numeric($m['elev']) && $m['elev'] > 0 ? (int)round($m['elev']) : null,
    'weather' => [
      'condition' => 'Sereno', 'conditionIcon' => '☀️', 'temperature' => $temp,
      'temperatureTrend' => 'stable', 'temperatureTrendValue' => 0,
      'humidity' => $obs['humidity'] ?? 0, 'humidityTrend' => 'stable', 'humidityTrendValue' => 0,
      'dewPoint' => $m['dewpt'] ?? null, 'perceivedTemp' => $m['heatIndex'] ?? $m['windChill'] ?? $temp,
      'wetBulb' => null, 'rainIntensity' => $m['precipRate'] ?? 0,
      'pressure' => $m['pressure'] ?? null, 'pressureTrend' => 'stable', 'pressureTrendValue' => 0,
      'dailyExtremes' => [
        'tempMin' => $temp, 'tempMinTime' => '—', 'tempMax' => $temp, 'tempMaxTime' => '—',
        'maxGust' => $m['windGust'] ?? 0, 'maxGustTime' => '—',
        'dailyRain' => $m['precipTotal'] ?? 0, 'maxRainIntensity' => $m['precipRate'] ?? 0,
      ],
      'visibility' => $obs['visibility'] ?? null, 'uvIndex' => $obs['uv'] ?? null,
    ],
    'wind' => [
      'direction' => degToCompass((float)($obs['winddir'] ?? 0)), 'directionDegrees' => $obs['winddir'] ?? 0,
      'speed' => $wspd, 'beaufort' => $bf['scale'], 'beaufortDescription' => $bf['desc'],
      'windChill' => $m['windChill'] ?? null, 'feelsLike' => $m['windChill'] ?? null,
      'averages' => ['min10' => 0, 'min15' => 0, 'min30' => 0, 'min60' => 0],
      'gusts' => ['lastHour' => $m['windGust'] ?? 0, 'today' => $m['windGust'] ?? 0, 'todayTime' => '—'],
    ],
  ];
}

// ─── Idrometri (floods.it) ───
function parse_hydro(string $json, array $c): array {
  $j = json_decode($json, true);
  $f = $j['features'][0] ?? null;
  $d = $f['properties']['data'] ?? null;
  if (empty($d['timestamp']) || empty($d['value'])) throw new RuntimeException('No data in response');
  $ts = $d['timestamp']; $vals = $d['value'];
  $tzTag = $f['properties']['s']['tz'] ?? null;
  $off = $tzTag ? $tzTag * 60 : 3600;
  $n = count($ts);
  $start = $n - min(96, $n);
  $hist = [];
  for ($i = $start; $i < $n; $i++) $hist[] = ['time' => gmdate('H:i', $ts[$i] + $off), 'level' => $vals[$i], 'flow' => null];
  return [
    'id' => $c['id'], 'unreachable' => false,
    'lastUpdate' => gmdate('d/m/Y \o\r\e H:i', $ts[$n - 1] + $off),
    'currentLevel' => $vals[count($vals) - 1], 'currentFlow' => null, 'history' => $hist,
  ];
}

// ─── Campi neve (MeteoTrentino JSON) ───
function snow_season(): string {
  $y = (int)date('Y'); $m = (int)date('n');
  return (string)($m >= 10 ? $y : $y - 1);
}

function parse_snow(string $json, array $c): array {
  $j = json_decode($json, true);
  if (!is_array($j)) throw new RuntimeException('JSON non valido');
  $obs = $j['osservazioni'] ?? null;
  $empty = ['id' => $c['id'], 'unreachable' => false, 'history' => [], 'currentDepth' => 0, 'lastUpdate' => ''];
  if (!is_array($obs) || !$obs) return $empty;

  // Un rilievo malformato non deve far cadere l'intera scheda: lo salto e ordino per data.
  $rows = [];
  foreach ($obs as $o) {
    if (!is_array($o)) continue;
    try { $d = new DateTime((string)($o['DataRilievo'] ?? '')); } catch (Throwable $e) { continue; }
    $hsRaw = trim((string)($o['HSnum'] ?? $o['HS'] ?? ''));
    if ($hsRaw === '' || $hsRaw === '//' || !is_numeric(str_replace(',', '.', $hsRaw))) continue;
    $hnRaw = trim((string)($o['HNnum'] ?? $o['HN'] ?? ''));
    $hn = ($hnRaw === '' || $hnRaw === '//' || !is_numeric(str_replace(',', '.', $hnRaw))) ? null : (float)str_replace(',', '.', $hnRaw);
    $rows[] = ['ts' => $d->getTimestamp(), 'date' => $d->format('Y-m-d'), 'dmy' => $d->format('d/m/Y'),
               'hs' => (float)str_replace(',', '.', $hsRaw), 'hn' => $hn];
  }
  if (!$rows) return $empty;
  usort($rows, fn($a, $b) => $a['ts'] <=> $b['ts']);
  $last = end($rows);
  return [
    'id' => $c['id'], 'unreachable' => false,
    'lastUpdate' => $last['dmy'], 'currentDepth' => $last['hs'],
    'history' => array_map(fn($r) => ['date' => $r['date'], 'hs' => $r['hs'], 'hn' => $r['hn']], array_slice($rows, -30)),
  ];
}

// ─── Allerta meteo provinciale (pagina di MeteoTrentino) ───
const ALERT_PAGE = 'https://www.meteotrentino.it/contatti-e-informazioni/sistema-di-allerta-provinciale/';

function html_to_text(string $s): string {
  $s = preg_replace('~<br\s*/?>~i', "\n", $s);
  $s = preg_replace('~</(td|th)>~i', ' ', $s); // celle di tabella separate da uno spazio
  $s = strip_tags($s);
  $s = html_entity_decode($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
  $s = preg_replace('~[ \t\x{00A0}]+~u', ' ', $s);
  $s = preg_replace('~\n\s*\n+~', "\n", $s);
  return trim($s);
}

function alert_level_in(string $s): ?string {
  return preg_match('~\b(gialla|arancione|rossa)\b~iu', $s, $m) ? strtolower($m[1]) : null;
}

function alert_abs_url(string $href): string {
  if (preg_match('~^https?:~i', $href)) return $href;
  return $href !== '' && $href[0] === '/' ? 'https://www.meteotrentino.it' . $href : ALERT_PAGE . $href;
}

function alert_iso_date(string $s): ?string {
  if (preg_match('~(\d{4})-(\d{2})-(\d{2})~', $s, $m)) return "{$m[1]}-{$m[2]}-{$m[3]}";
  if (preg_match('~(\d{1,2})/(\d{1,2})/(\d{4})~', $s, $m)) return sprintf('%s-%02d-%02d', $m[3], $m[2], $m[1]);
  return null;
}

function parse_alert_page(string $html): array {
  if (!preg_match('~<h2[^>]*>\s*Allerte attive\s*</h2>([\s\S]*?)<h2[^>]*>\s*Archivio allerte~iu', $html, $sm)) {
    throw new RuntimeException('Struttura della pagina allerte non riconosciuta');
  }
  $section = $sm[1];

  // Voce più recente dell'archivio
  $last = null;
  $tbody = preg_match('~Archivio allerte[\s\S]*?<tbody[^>]*>([\s\S]*?)</tbody>~iu', $html, $tm) ? $tm[1] : '';
  if (preg_match_all('~<tr[\s\S]*?</tr>~i', $tbody, $rows)) {
    foreach ($rows[0] as $row) {
      $text = html_to_text($row);
      $date = alert_iso_date($text);
      if (!$date) continue;
      if (!$last || $date > $last['date']) {
        $href = preg_match('~href=["\']([^"\']+\.pdf[^"\']*)["\']~i', $row, $hm) ? $hm[1] : null;
        $last = ['date' => $date, 'level' => alert_level_in($text), 'pdfUrl' => $href ? alert_abs_url($href) : null];
      }
    }
  }

  if (preg_match('~Nessuna\s+allerta\s+in\s+corso~iu', $section)) {
    return ['status' => 'ok', 'active' => false, 'level' => null, 'title' => '', 'text' => '', 'dateFrom' => '', 'dateTo' => '',
            'pdfUrl' => null, 'sourceUrl' => ALERT_PAGE, 'last' => $last];
  }

  $title = preg_match('~<h4[^>]*>([\s\S]*?)</h4>~i', $section, $hm) ? html_to_text($hm[1]) : '';
  $paras = [];
  if (preg_match_all('~<p[^>]*>[\s\S]*?</p>~i', $section, $pm)) {
    foreach ($pm[0] as $p) { $t = html_to_text($p); if ($t !== '') $paras[] = $t; }
  }
  $plain = html_to_text($section);
  $range = preg_match('~dal\s+(\d{1,2}/\d{1,2}(?:/\d{2,4})?)\s+al\s+(\d{1,2}/\d{1,2}(?:/\d{2,4})?)~iu', $plain, $rm) ? $rm : null;
  $href = preg_match('~href=["\']([^"\']+\.pdf[^"\']*)["\']~i', $section, $hm2) ? $hm2[1] : null;
  return [
    'status' => 'ok', 'active' => true,
    'level' => alert_level_in($title) ?? alert_level_in($plain) ?? ($last['level'] ?? null) ?? 'gialla',
    'title' => $title !== '' ? $title : 'Allerta in corso',
    'text' => implode("\n", $paras),
    'dateFrom' => $range[1] ?? '', 'dateTo' => $range[2] ?? '',
    'pdfUrl' => $href ? alert_abs_url($href) : ($last['pdfUrl'] ?? null),
    'sourceUrl' => ALERT_PAGE, 'last' => $last,
  ];
}

// ─── Previsioni locali ufficiali (meteo.report, dato aperto PAT) ───
const LOCAL_FORECASTS = [
  ['id' => 'san-martino', 'name' => 'San Martino di Castrozza', 'elevation' => 1487, 'file' => '4c6eaca3-6537-4f5b-80bf-ff5f792b84c7'],
  ['id' => 'passo-rolle', 'name' => 'Passo Rolle', 'elevation' => 1985, 'file' => '3a541c02-d2f4-4eb6-b300-88ae21a009be'],
];

function fc_num($v): ?float {
  if ($v === null || $v === '' || !is_numeric($v)) return null;
  $n = (float)$v;
  return is_finite($n) ? $n : null;
}

/** start naive + minuti → stringa naive (ore locali, nessun fuso) */
function fc_add_minutes(string $start, int $minutes): string {
  $d = new DateTime($start, new DateTimeZone('UTC'));
  $d->modify(($minutes >= 0 ? '+' : '') . $minutes . ' minutes');
  return $d->format('Y-m-d\TH:i:s');
}

function fc_block($obj, string $prefix, string $start): array {
  if (!is_array($obj)) return [];
  $rows = [];
  foreach ($obj as $k => $v) {
    $k = (string)$k;
    if (strpos($k, $prefix) !== 0 || !is_array($v)) continue;
    $off = substr($k, strlen($prefix));
    if ($off === '' || !ctype_digit($off)) continue;
    $rows[] = [(int)$off, $v];
  }
  usort($rows, fn($a, $b) => $a[0] <=> $b[0]);
  return array_map(fn($r) => ['t' => fc_add_minutes($start, $r[0]), 'v' => $r[1]], $rows);
}

function parse_local_forecast(string $text, array $cfg): array {
  $j = json_decode($text, true);
  if (!is_array($j)) throw new RuntimeException('Previsione locale: JSON non valido');
  $start = (string)($j['start'] ?? '');
  if (!preg_match('~^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$~', $start)) throw new RuntimeException('Previsione locale: formato data non riconosciuto');
  $common = function (array $v): array {
    $sky = $v['sky_condition'] ?? null;
    return [
      'rain' => fc_num($v['rain_fall'] ?? null), 'rainProb' => fc_num($v['rain_probability'] ?? null),
      'freshSnow' => fc_num($v['fresh_snow'] ?? null), 'snowLevel' => fc_num($v['snow_level'] ?? null),
      'freezingLevel' => fc_num($v['freezing_level'] ?? null),
      'windSpeed' => fc_num($v['wind_speed'] ?? null), 'windGust' => fc_num($v['wind_gust'] ?? null),
      'sky' => is_string($sky) && $sky !== '' ? strtolower($sky) : null,
      'sun' => fc_num($v['sunshine_duration'] ?? null),
    ];
  };
  $hourly = array_map(fn($r) => array_merge(
    ['t' => $r['t'], 'temp' => fc_num($r['v']['temperature'] ?? null), 'windDir' => fc_num($r['v']['wind_direction'] ?? null)],
    $common($r['v'])), fc_block($j['180'] ?? null, '180', $start));
  $daily = array_map(fn($r) => array_merge(
    ['date' => substr($r['t'], 0, 10), 'tMin' => fc_num($r['v']['temperature_minimum'] ?? null), 'tMax' => fc_num($r['v']['temperature_maximum'] ?? null)],
    $common($r['v'])), fc_block($j['1440'] ?? null, '1440', $start));
  if (!$hourly && !$daily) throw new RuntimeException('Previsione locale vuota');
  return ['id' => $cfg['id'], 'name' => $cfg['name'], 'elevation' => $cfg['elevation'], 'start' => $start,
          'end' => (string)($j['end'] ?? ''), 'hourly' => $hourly, 'daily' => $daily];
}

// ─── Doline Busa Fradusta (MeteoTriveneto, pagine widget) ───
const DOLINE_PAGE = 'https://doline.meteotriveneto.it/monitoraggiofradusta/';
const DOLINE_SITES = [
  ['id' => 'busa', 'name' => 'Fondo della Busa', 'role' => 'fondo', 'slug' => 'busafradusta'],
  ['id' => 'pendio', 'name' => 'Pendio', 'role' => 'pendio', 'slug' => 'pendiofradusta'],
  ['id' => 'sella', 'name' => 'Sella (sbocco aria fredda)', 'role' => 'sella', 'slug' => 'sellafradusta'],
  // Altopiano delle Pale: pagine widget senza umidità (temperatura, poi massima e minima del giorno)
  ['id' => 'rosetta', 'name' => 'Dolina Rosetta', 'role' => 'altro', 'url' => 'https://doline.meteotriveneto.it/altopianopale/dolinarosetta.php'],
  ['id' => 'sellamanna', 'name' => 'Sella di Manna', 'role' => 'altro', 'url' => 'https://doline.meteotriveneto.it/altopianopale/sellamanna.php'],
  ['id' => 'busamanna2', 'name' => 'Busa di Manna 2', 'role' => 'altro', 'url' => 'https://doline.meteotriveneto.it/altopianopale/busamanna2.php'],
];

function dolina_url(array $c): string {
  return $c['url'] ?? ('https://doline.meteotriveneto.it/decentlabscript/' . $c['slug'] . '.php');
}

function parse_dolina_page(string $html, array $cfg): array {
  $html = preg_replace('~<style.*?</style>|<title.*?</title>~is', ' ', $html);
  $text = str_replace(['&nbsp;', '&deg;'], [' ', '°'], preg_replace('~<[^>]*>~', ' ', (string)$html));
  if (!preg_match('~Agg\.\s*(\d{2})/(\d{2})/(\d{4})\s+ore\s+(\d{2}):(\d{2})(?::(\d{2}))?~', $text, $d, PREG_OFFSET_CAPTURE)) {
    throw new RuntimeException('Pagina doline: data non riconosciuta');
  }
  // I valori sono dopo la data. Il simbolo dei gradi può arrivare come °, byte ISO-8859-1 o mancare.
  $rest = substr($text, $d[0][1] + strlen($d[0][0]));
  preg_match_all('~(-?\d+(?:[.,]\d+)?)\s*[^\d\sA-Za-z]{0,3}\s*C\b~', $rest, $t);
  if (empty($t[1])) throw new RuntimeException('Pagina doline: temperatura non riconosciuta');
  $num = fn(string $v) => (float)str_replace(',', '.', $v);
  $temp = $num($t[1][0]);
  $hum = preg_match('~(\d{1,3})\s*%~', $rest, $h) ? (int)$h[1] : null;
  // dopo l'umidità compaiono due altri valori: minimo e massimo del giorno (l'ordine non conta)
  $ext = array_map($num, array_slice($t[1], 1, 2));
  return [
    'id' => $cfg['id'], 'name' => $cfg['name'], 'role' => $cfg['role'],
    'time' => sprintf('%s-%s-%sT%s:%s:%s', $d[3][0], $d[2][0], $d[1][0], $d[4][0], $d[5][0], ($d[6][0] ?? '') !== '' ? $d[6][0] : '00'),
    'temperature' => $temp,
    'humidity' => ($hum !== null && $hum <= 100) ? $hum : null,
    'tMin' => count($ext) === 2 ? min($ext) : null,
    'tMax' => count($ext) === 2 ? max($ext) : null,
    'sourceUrl' => dolina_url($cfg),
  ];
}

// ─── Widget vento PrimieroMeteo (9meteo_vento.php, più aggiornato della pagina principale) ───
const WIND_WIDGETS = [
  'colbricon' => 'https://www.primierometeo.it/colbricon/9meteo_vento.php',
  'passorolle' => 'https://www.primierometeo.it/passorolle/9meteo_vento.php',
  'paradiso' => 'https://www.primierometeo.it/paradiso/9meteo_vento_.php',
  'puntaces' => 'https://www.primierometeo.it/puntaces/9meteo_vento.php',
];

function parse_wind_widget(string $html): ?array {
  $html = preg_replace('~<style.*?</style>~is', ' ', $html);
  $t = trim(preg_replace('~\s+~u', ' ', str_replace('&nbsp;', ' ', preg_replace('~<[^>]*>~', ' ', $html))));
  if (!preg_match('~([\d.]+)\s+direzione\s+([A-Z]{1,3})\s+(.+?)\s*-\s*Beaufort:\s*(\d+)~u', $t, $w)) return null;
  $d = firstMatch('~Agg\.\s*(\d{2}/\d{2}/\d{4})\s+ore\s+(\d{1,2}:\d{2})~u', $t);
  $n = fn(string $re) => ($m = firstMatch($re, $t)) ? (float)$m[1] : null;
  $today = firstMatch('~oggi\s+([\d.]+)\s*km/?h\s*\((\d{1,2}:\d{2})\)~iu', $t);
  return [
    'time' => $d ? $d[1] . ' ore ' . $d[2] : null,
    'speed' => (float)$w[1], 'compass' => $w[2], 'bfDesc' => trim($w[3]), 'bf' => (int)$w[4],
    'avg10' => $n('~10 min\s+([\d.]+)\s*km/?h~iu'), 'avg30' => $n('~30 min\s+([\d.]+)\s*km/?h~iu'), 'avg60' => $n('~60 min\s+([\d.]+)\s*km/?h~iu'),
    'gustLast' => $n('~ultim.{1,3}ora\s+([\d.]+)\s*km/?h~iu'),
    'gustToday' => $today ? (float)$today[1] : null, 'gustTodayTime' => $today ? $today[2] : null,
  ];
}

function apply_wind_widget(array $st, ?array $w): array {
  if (!$w || empty($st['wind'])) return $st;
  $wd = &$st['wind'];
  $wd['speed'] = $w['speed'];
  $wd['direction'] = $w['compass']; $wd['directionDegrees'] = COMPASS_DEG[$w['compass']] ?? $wd['directionDegrees'];
  $wd['beaufort'] = $w['bf']; $wd['beaufortDescription'] = $w['bfDesc'];
  foreach (['avg10' => 'min10', 'avg30' => 'min30', 'avg60' => 'min60'] as $from => $to) if ($w[$from] !== null) $wd['averages'][$to] = $w[$from];
  if ($w['gustLast'] !== null) $wd['gusts']['lastHour'] = $w['gustLast'];
  if ($w['gustToday'] !== null) { $wd['gusts']['today'] = $w['gustToday']; $wd['gusts']['todayTime'] = $w['gustTodayTime']; }
  $wd['updatedAt'] = $w['time'];
  return $st;
}

// ─── Widget pioggia PrimieroMeteo (9meteo_pioggia.php): usato solo se la data è recente ───
const RAIN_WIDGETS = [
  'colbricon' => 'https://www.primierometeo.it/colbricon/9meteo_pioggia.php',
  'colverde' => 'https://www.primierometeo.it/colverde/9meteo_pioggia.php',
  'passorolle' => 'https://www.primierometeo.it/passorolle/9meteo_pioggia.php',
];

function parse_rain_widget(string $html): ?array {
  $t = trim(preg_replace('~\s+~u', ' ', str_replace('&nbsp;', ' ', preg_replace('~<[^>]*>~', ' ', preg_replace('~<style.*?</style>~is', ' ', $html)))));
  $d = firstMatch('~Agg\.\s*(\d{2})/(\d{2})/(\d{4})\s+ore\s+(\d{1,2}):(\d{2})~u', $t);
  if (!$d) return null;
  $when = DateTime::createFromFormat('d/m/Y H:i', "$d[1]/$d[2]/$d[3] $d[4]:$d[5]", new DateTimeZone('Europe/Rome'));
  if (!$when || (time() - $when->getTimestamp()) > 12 * 3600) return null; // pluviometro fermo
  $n = fn(string $re) => ($m = firstMatch($re, $t)) ? (float)$m[1] : null;
  $today = $n('~ore\s+\d{1,2}:\d{2}\s+([\d.]+)\s*mm~u');
  if ($today === null) return null;
  return [
    'updatedAt' => "$d[1]/$d[2]/$d[3] ore $d[4]:$d[5]",
    'today' => $today,
    'rate' => $n('~Instantanea\s+([\d.]+)\s*mm\s*/\s*hr~iu'),
    'rateMax' => $n('~Max\s+Istantanea\s+([\d.]+)\s*mm~iu'),
    'h1' => $n('~1 ora\s+([\d.]+)\s*mm~u'), 'h3' => $n('~3 ore\s+([\d.]+)\s*mm~u'), 'h6' => $n('~6 ore\s+([\d.]+)\s*mm~u'),
    'yesterday' => $n('~ieri\s+([\d.]+)\s*mm~u'), 'month' => $n('~mese\s+([\d.]+)\s*mm~u'),
  ];
}

function apply_rain_widget(array $st, ?array $r): array {
  if (!$r || empty($st['weather'])) return $st;
  $w = &$st['weather'];
  $w['dailyExtremes']['dailyRain'] = $r['today'];
  if ($r['rate'] !== null) $w['rainIntensity'] = $r['rate'];
  if ($r['rateMax'] !== null) $w['dailyExtremes']['maxRainIntensity'] = $r['rateMax'];
  $w['rainAccum'] = ['updatedAt' => $r['updatedAt'], 'h1' => $r['h1'], 'h3' => $r['h3'], 'h6' => $r['h6'], 'yesterday' => $r['yesterday'], 'month' => $r['month']];
  return $st;
}

// ─── Bollettino valanghe Euregio (AINEVA Trentino, file EAWS JSON) ───
const AVALANCHE_PAGE = 'https://valanghe.report/';
const AVALANCHE_REGIONS = [
  'IT-32-TN-13' => 'Primiero - Pale di San Martino',
  'IT-32-TN-07' => 'Lagorai settentrionale',
  'IT-32-TN-08' => 'Lagorai meridionale',
];

/** Date candidate (Europe/Rome): il bollettino della sera vale per il giorno dopo. */
function avalanche_dates(): array {
  $tz = new DateTimeZone('Europe/Rome');
  $now = new DateTime('now', $tz);
  $d = [];
  if ((int)$now->format('H') >= 17) $d[] = (clone $now)->modify('+1 day')->format('Y-m-d');
  $d[] = $now->format('Y-m-d');
  $d[] = (clone $now)->modify('-1 day')->format('Y-m-d');
  return array_values(array_unique($d));
}

function avalanche_url(string $date): string {
  return "https://static.avalanche.report/eaws_bulletins/$date/$date-IT-32-TN.json";
}

function parse_avalanche(string $json, string $date): ?array {
  $j = json_decode($json, true);
  if (!is_array($j) || empty($j['bulletins']) || !is_array($j['bulletins'])) return null;
  $regions = [];
  $published = null; $until = null;
  foreach (AVALANCHE_REGIONS as $id => $name) {
    foreach ($j['bulletins'] as $b) {
      $ids = array_map(fn($r) => $r['regionID'] ?? '', $b['regions'] ?? []);
      if (!in_array($id, $ids, true)) continue;
      $ratings = [];
      foreach ($b['dangerRatings'] ?? [] as $r) {
        $ratings[] = ['level' => (string)($r['mainValue'] ?? 'no_rating'),
                      'lowerBound' => isset($r['elevation']['lowerBound']) ? (string)$r['elevation']['lowerBound'] : null,
                      'upperBound' => isset($r['elevation']['upperBound']) ? (string)$r['elevation']['upperBound'] : null];
      }
      $problems = [];
      foreach ($b['avalancheProblems'] ?? [] as $p) {
        $problems[] = ['type' => (string)($p['problemType'] ?? ''), 'aspects' => array_values($p['aspects'] ?? []),
                       'lowerBound' => isset($p['elevation']['lowerBound']) ? (string)$p['elevation']['lowerBound'] : null,
                       'upperBound' => isset($p['elevation']['upperBound']) ? (string)$p['elevation']['upperBound'] : null];
      }
      $regions[] = ['id' => $id, 'name' => $name, 'ratings' => $ratings, 'problems' => $problems,
                    'tendency' => $b['tendency'][0]['tendencyType'] ?? null];
      $published = $published ?? ($b['publicationTime'] ?? null);
      $until = $until ?? ($b['validTime']['endTime'] ?? null);
      break;
    }
  }
  if (!$regions) return null;
  return ['status' => 'ok', 'date' => $date, 'publishedAt' => $published, 'validUntil' => $until,
          'regions' => $regions, 'sourceUrl' => AVALANCHE_PAGE];
}

// ─── Raccolta ───
/** URL da scaricare, in ordine di priorità: con curl_multi disattivato le ultime fonti possono saltare il tempo massimo. */
function build_urls(): array {
  $urls = [];
  foreach (XML_STATIONS as $c) $urls['xml:' . $c['id']] = "https://dati.meteotrentino.it/service.asmx/ultimiDatiStazione?codice={$c['code']}";
  foreach (ARPAV_STATIONS as $c) $urls['av:' . $c['id']] = "https://meteo.arpa.veneto.it/meteo/dati_meteo/xml/{$c['code']}.xml";
  foreach (HTML_STATIONS as $c) {
    if ($c['id'] === 'rosetta') { $urls['wx'] = ROSETTA_BASE . '/wx.html'; $urls['wx4'] = ROSETTA_BASE . '/wx4.html'; }
    else $urls['html:' . $c['id']] = "https://www.primierometeo.it/{$c['slug']}/";
  }
  if (WU_API_KEY !== '') $urls['wu'] = 'https://api.weather.com/v2/pws/observations/current?stationId=' . urlencode(WU_STATION_ID) . '&format=json&units=m&apiKey=' . urlencode(WU_API_KEY);
  foreach (HYDROMETERS as $c) $urls['hy:' . $c['id']] = "https://www.floods.it/api/v1/monitoring/{$c['sensorId']}.json";
  $season = snow_season();
  foreach (SNOW_STATIONS as $c) $urls['sn:' . $c['id']] = "https://dati.meteotrentino.it/service.asmx/rilieviNeveStagionaliUnaStazioneValangheJson?stagione=$season&camponeve={$c['campo']}";
  $urls['alert'] = ALERT_PAGE;
  foreach (DOLINE_SITES as $c) $urls['dl:' . $c['id']] = dolina_url($c);
  if (WU_API_KEY !== '') foreach (WU_EXTRA as $c) $urls['wu:' . $c['id']] = 'https://api.weather.com/v2/pws/observations/current?stationId=' . urlencode($c['wu']) . '&format=json&units=m&apiKey=' . urlencode(WU_API_KEY);
  foreach (LOCAL_FORECASTS as $c) $urls['fc:' . $c['id']] = 'https://meteo.report/var/data/forecasts/' . $c['file'] . '.json';
  foreach (WIND_WIDGETS as $id => $u) $urls['wd:' . $id] = $u;
  foreach (RAIN_WIDGETS as $id => $u) $urls['rw:' . $id] = $u;
  return $urls;
}

function collect(): array {
  @set_time_limit(90);
  $urls = build_urls();
  swm_prog_start(array_keys($urls), (float)($GLOBALS['swm_expected'] ?? 25));
  $avDates = avalanche_dates();

  $r = fetch_all($urls);
  $safe = function (string $id, callable $fn) {
    try { return $fn(); } catch (Throwable $e) { return err_station($id, $e); }
  };

  // Secondo tentativo: se una stazione non risponde o risponde vuota (succede a tratti), riscarico la sua pagina una volta
  $retry = function (string $key) use (&$r, $urls): bool {
    if (!isset($urls[$key])) return false;
    $x = fetch_all([$key => $urls[$key]])[$key];
    if ($x['code'] === 200 && $x['body'] !== '') { $r[$key] = $x; return true; }
    return false;
  };
  $bad = fn(array $st) => !empty($st['unreachable']) || !empty($st['noData']);

  $parseHtml = function (array $c) use (&$r, $safe) {
    return $safe($c['id'], function () use ($c, &$r) {
      if ($c['id'] === 'rosetta') return parse_rosetta(to_utf8(body_of($r['wx'])), to_utf8(body_of($r['wx4'])), 'rosetta');
      $st = parse_primiero(to_utf8(body_of($r['html:' . $c['id']])), $c['id']);
      if (isset($r['wd:' . $c['id']])) {
        try { $st = apply_wind_widget($st, parse_wind_widget(to_utf8(body_of($r['wd:' . $c['id']])))); } catch (Throwable $e) { /* resta il dato della pagina principale */ }
      }
      if (isset($r['rw:' . $c['id']])) {
        try { $st = apply_rain_widget($st, parse_rain_widget(to_utf8(body_of($r['rw:' . $c['id']])))); } catch (Throwable $e) { /* pluviometro non disponibile */ }
      }
      return $st;
    });
  };
  $html = [];
  foreach (HTML_STATIONS as $c) {
    $st = $parseHtml($c);
    if ($bad($st)) {
      $k = $c['id'] === 'rosetta' ? 'wx' : 'html:' . $c['id'];
      if ($retry($k)) { if ($c['id'] === 'rosetta') $retry('wx4'); $st = $parseHtml($c); }
    }
    $html[] = $st;
  }
  $xml = [];
  foreach (XML_STATIONS as $c) {
    $f = fn() => $safe($c['id'], fn() => parse_xml_station(to_utf8(body_of($r['xml:' . $c['id']])), $c));
    $st = $f();
    if ($bad($st) && $retry('xml:' . $c['id'])) $st = $f();
    $xml[] = $st;
  }
  foreach (ARPAV_STATIONS as $c) {
    $f = fn() => $safe($c['id'], fn() => parse_arpav_station(to_utf8(body_of($r['av:' . $c['id']])), $c));
    $st = $f();
    if ($bad($st) && $retry('av:' . $c['id'])) $st = $f();
    $xml[] = $st;
  }
  // la scheda nivometro dell'ARPAV si ricava dallo stesso feed
  $arpavSnow = [];
  foreach ($xml as &$xs) { if (array_key_exists('_snow', $xs)) { if ($xs['_snow']) $arpavSnow[] = $xs['_snow']; unset($xs['_snow']); } }
  unset($xs);
  $wu = isset($r['wu'])
    ? $safe('croderosse', fn() => parse_wu(body_of($r['wu'])))
    : ['id' => 'croderosse', 'unreachable' => true, 'error' => 'WU_API_KEY non impostata'];
  $wuX = [];
  foreach (WU_EXTRA as $c) {
    $wuX[] = isset($r['wu:' . $c['id']])
      ? $safe($c['id'], fn() => parse_wu(body_of($r['wu:' . $c['id']]), $c['id']))
      : ['id' => $c['id'], 'unreachable' => true, 'error' => 'WU_API_KEY non impostata'];
  }
  $hy = []; foreach (HYDROMETERS as $c) $hy[] = $safe($c['id'], fn() => parse_hydro(body_of($r['hy:' . $c['id']]), $c));
  $sn = []; foreach (SNOW_STATIONS as $c) $sn[] = $safe($c['id'], fn() => parse_snow(body_of($r['sn:' . $c['id']]), $c));
  foreach ($arpavSnow as $a) $sn[] = $a;

  $alert = $safe('alert', fn() => parse_alert_page(to_utf8(body_of($r['alert']))));
  if (!empty($alert['unreachable'])) $alert = ['status' => 'unavailable', 'active' => false, 'level' => null, 'error' => $alert['error'] ?? '', 'sourceUrl' => ALERT_PAGE];

  $fc = []; foreach (LOCAL_FORECASTS as $c) $fc[] = $safe($c['id'], fn() => parse_local_forecast(body_of($r['fc:' . $c['id']]), $c));

  $dl = []; foreach (DOLINE_SITES as $c) {
    try { $dl[] = parse_dolina_page(to_utf8(body_of($r['dl:' . $c['id']])), $c); }
    catch (Throwable $e) { $dl[] = ['id' => $c['id'], 'name' => $c['name'], 'role' => $c['role'], 'unreachable' => true, 'error' => $e->getMessage()]; }
  }

  $avalanche = null; $avNetErr = false;
  foreach ($avDates as $d) {
    $x = fetch_all(['av' => avalanche_url($d)])['av'];
    if ($x['code'] === 200 && $x['body'] !== '') { $avalanche = parse_avalanche($x['body'], $d); if ($avalanche) break; }
    elseif ($x['code'] !== 404) $avNetErr = true;
  }
  if (!$avalanche) $avalanche = ['status' => $avNetErr ? 'unavailable' : 'notPublished', 'regions' => [], 'sourceUrl' => AVALANCHE_PAGE];

  return [
    'success' => true, 'timestamp' => gmdate('c'),
    'stations' => array_merge($html, $xml, [$wu], $wuX),
    'hydrometers' => $hy, 'snowStations' => $sn, 'alert' => $alert, 'localForecasts' => $fc,
    'doline' => ['pageUrl' => DOLINE_PAGE, 'sites' => $dl], 'avalanche' => $avalanche,
  ];
}

function encode(array $d): string {
  ini_set('serialize_precision', '-1'); // numeri brevi (alcuni hosting usano 17 cifre)
  return json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR);
}

function refresh_cache(string $file): ?string {
  $lock = fopen($file . '.lock', 'c');
  if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) { // un altro visitatore sta già raccogliendo
    if ($lock) fclose($lock);
    return null;
  }
  $t0 = microtime(true);
  $log = function (string $m) use ($file, $t0) {
    @file_put_contents($file . '.log', gmdate('c') . ' ' . $m . ' (' . round(microtime(true) - $t0, 1) . " s)\n", FILE_APPEND);
    if (is_file($file . '.log') && filesize($file . '.log') > 20000) @file_put_contents($file . '.log', implode('', array_slice(file($file . '.log'), -40)));
  };
  try {
    $log('raccolta avviata');
    $pv = is_file($file) ? json_decode((string)file_get_contents($file), true) : null;
    $GLOBALS['swm_expected'] = (float)($pv['collectSeconds'] ?? 25);
    $data = collect();
    $data['collectSeconds'] = round(microtime(true) - $t0, 1);
    // Una stazione che stavolta non risponde (o risponde vuota) tiene l'ultimo dato buono per al massimo 3 ore:
    // l'ora del dato resta quella vera della stazione, e "dataAt" dice da quando è stato raccolto.
    $prev = is_file($file) ? json_decode((string)file_get_contents($file), true) : null;
    foreach ($data['stations'] as $i => $st) {
      if (empty($st['unreachable']) && empty($st['noData'])) { $data['stations'][$i]['dataAt'] = $data['timestamp']; continue; }
      foreach (($prev['stations'] ?? []) as $p) {
        if (($p['id'] ?? '') !== ($st['id'] ?? '') || !empty($p['unreachable']) || !empty($p['noData'])) continue;
        $since = $p['dataAt'] ?? ($prev['timestamp'] ?? '');
        if ($since !== '' && time() - strtotime($since) < 10800) { $p['dataAt'] = $since; $p['stale'] = true; $data['stations'][$i] = $p; }
      }
    }
    $ok = array_filter($data['stations'], fn($s) => empty($s['unreachable']));
    $log('raccolta finita, stazioni ok ' . count($ok) . '/' . count($data['stations']));
    if (!$ok && is_file($file)) { // nessuna fonte raggiungibile: meglio il dato vecchio che uno vuoto
      touch($file);
      return file_get_contents($file);
    }
    $body = encode($data);
    file_put_contents($file . '.tmp', $body);
    rename($file . '.tmp', $file);
    $log('copia salvata');
    return $body;
  } catch (Throwable $e) {
    $log('ERRORE ' . $e->getMessage());
    throw $e;
  } finally {
    swm_prog_end();
    flock($lock, LOCK_UN);
    fclose($lock);
  }
}

function main(): void {
  $file = __DIR__ . '/weather-cache.json';
  header('Content-Type: application/json; charset=utf-8');
  header('Access-Control-Allow-Origin: ' . ALLOWED_ORIGIN);
  header('Cache-Control: no-cache');
  $age = is_file($file) ? time() - filemtime($file) : PHP_INT_MAX;

  // Avanzamento della raccolta in corso (per l'overlay di caricamento del sito)
  if (isset($_GET['progress'])) {
    $pf = swm_prog_file();
    $j = is_file($pf) ? json_decode((string)file_get_contents($pf), true) : null;
    if (is_array($j) && !empty($j['running']) && time() - (int)($j['startedAt'] ?? 0) > 150) $j['running'] = false; // raccolta interrotta
    echo json_encode($j ?: ['running' => false]);
    return;
  }

  // Richiesta dedicata dal sito (tasto aggiorna o copia vecchia): raccoglie subito, anche se la copia è recente,
  // e aspetta la fine (il visitatore resta collegato, quindi l'hosting non la interrompe). Al massimo una ogni 20 s.
  if (isset($_GET['refresh'])) {
    @set_time_limit(110);
    $lg = fn(string $m) => @file_put_contents($file . '.log', gmdate('c') . ' ' . $m . "\n", FILE_APPEND);
    $done = false;
    if ($age < 20) { $lg("richiesta aggiorna: copia di $age s, non serve"); }
    else {
      $lg("richiesta aggiorna: copia di $age s");
      $done = refresh_cache($file) !== null;
      if (!$done) { // un'altra raccolta è già in corso: aspetto che finisca (fino a 100 s)
        for ($i = 0; $i < 200 && is_file($file) && time() - filemtime($file) >= 20; $i++) usleep(500000);
        $lg('richiesta aggiorna: raccolta altrui terminata');
      }
    }
    clearstatcache();
    $j = is_file($file) ? json_decode((string)file_get_contents($file), true) : null;
    echo json_encode(['success' => true, 'refreshed' => $done, 'collectSeconds' => $j['collectSeconds'] ?? null]);
    return;
  }

  if ($age < CACHE_SECONDS) { readfile($file); return; }

  // Copia vecchia (fino a 12 ore): la servo subito. Il sito, vedendo l'intestazione X-SWM-Stale,
  // chiede subito dopo l'aggiornamento con ?refresh=1 (che resta collegato fino alla fine).
  if ($age < 43200) {
    header('X-SWM-Stale: ' . $age);
    readfile($file);
    return;
  }

  $body = refresh_cache($file);
  if ($body === null) { // raccolta in corso da un altro visitatore: aspetta fino a 20 s
    for ($i = 0; $i < 40 && !($body = (is_file($file) && time() - filemtime($file) < CACHE_SECONDS) ? file_get_contents($file) : null); $i++) usleep(500000);
    if ($body === null && is_file($file)) $body = file_get_contents($file);
  }
  if ($body === null) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'raccolta dati non riuscita']);
    return;
  }
  echo $body;
}

if (!defined('SWM_TEST')) {
  try {
    if (isset($_GET['debug'])) {
      header('Content-Type: text/plain; charset=utf-8');
      echo 'PHP ' . PHP_VERSION . ' | curl ' . (function_exists('curl_multi_init') ? 'ok' : 'MANCA')
        . ' | mbstring ' . (function_exists('mb_check_encoding') ? 'ok' : 'MANCA')
        . ' | config.php ' . (is_file(__DIR__ . '/config.php') ? 'presente' : 'ASSENTE')
        . ' | chiave WU ' . (WU_API_KEY !== '' && WU_API_KEY !== 'METTI_QUI_LA_CHIAVE' ? 'impostata' : 'NON impostata')
        . ' | cartella scrivibile ' . (is_writable(__DIR__) ? 'si' : 'NO') . "\n";
      if ($GLOBALS['swm_config_error']) echo 'ERRORE ' . $GLOBALS['swm_config_error'] . "\n";
      if ($_GET['debug'] === 'doline') {
        // Diagnostica doline: cosa riceve davvero l'hosting e come viene letto
        foreach (DOLINE_SITES as $c) {
          $u = dolina_url($c);
          $x = fetch_all(['d' => $u])['d'];
          echo "\n=== {$c['id']}  HTTP {$x['code']}  " . strlen($x['body']) . " byte  curl: " . ($x['err'] ?: '-') . "\n";
          $h = preg_replace('~<style.*?</style>|<title.*?</title>~is', ' ', $x['body']);
          echo 'preg_replace: ' . ($h === null ? 'ERRORE ' . preg_last_error_msg() : 'ok') . "\n";
          $t = trim(preg_replace('~\s+~', ' ', str_replace('&nbsp;', ' ', strip_tags((string)$h))));
          echo 'Testo: ' . substr($t, 0, 400) . "\n";
          echo 'HEX inizio: ' . bin2hex(substr($x['body'], 0, 24)) . "\n";
          try { echo 'Lettura: ' . json_encode(parse_dolina_page(to_utf8($x['body']), $c), JSON_UNESCAPED_UNICODE) . "\n"; }
          catch (Throwable $e) { echo 'Lettura FALLITA: ' . $e->getMessage() . "\n"; }
        }
      }
      if ($_GET['debug'] === 'cache') {
        // Diagnostica copia salvata: quanto è vecchia e se contiene le sezioni nuove
        $f = __DIR__ . '/weather-cache.json';
        if (!is_file($f)) echo "Nessuna copia salvata\n";
        else {
          $c = (string)file_get_contents($f);
          echo 'Copia salvata: ' . (time() - filemtime($f)) . ' s fa, ' . strlen($c) . " byte\n";
          foreach (['doline', 'avalanche', 'localForecasts', 'alert', 'rainAccum', 'updatedAt'] as $k) echo str_pad($k, 16) . (strpos($c, '"' . $k . '"') !== false ? 'presente' : 'ASSENTE') . "\n";
          $j = json_decode($c, true);
          if (is_file($f . '.log')) echo "Registro raccolte (ultime righe):\n" . implode('', array_slice(file($f . '.log'), -8));
          echo 'timestamp raccolta: ' . ($j['timestamp'] ?? '?') . ' | adesso (UTC): ' . gmdate('c') . "\n";
          if (!empty($j['doline']['sites'])) foreach ($j['doline']['sites'] as $x) echo ' doline ' . ($x['id'] ?? '?') . ': ' . (isset($x['temperature']) ? $x['temperature'] . ' C' : 'ERRORE ' . ($x['error'] ?? '?')) . "\n";
        }
      }
      if ($_GET['debug'] === 'fetch') {
        // Diagnostica: esito e tempo di ogni fonte, nello stesso ordine della raccolta
        $t0 = microtime(true);
        $r = fetch_all(build_urls());
        foreach ($r as $k => $x) echo str_pad($k, 18) . ' HTTP ' . str_pad((string)$x['code'], 4) . ' ' . str_pad(($x['ms'] ?? '?') . ' ms', 9) . ' ' . strlen($x['body']) . ' byte ' . ($x['err'] ? '| ' . $x['err'] : '') . "\n";
        echo 'Totale ' . round(microtime(true) - $t0, 1) . " s\n";
      }
      if ($_GET['debug'] === 'arpav') {
        // Diagnostica ARPAV: cosa riceve l'hosting dal feed XML e come viene letto
        foreach (ARPAV_STATIONS as $c) {
          $x = fetch_all(['a' => "https://meteo.arpa.veneto.it/meteo/dati_meteo/xml/{$c['code']}.xml"])['a'];
          echo "\n=== {$c['id']}  HTTP {$x['code']}  " . strlen($x['body']) . " byte  curl: " . ($x['err'] ?: '-') . "\n";
          echo 'Inizio: ' . substr(preg_replace('~\s+~', ' ', $x['body']), 0, 300) . "\n";
          try { $p = parse_arpav_station(to_utf8($x['body']), $c); unset($p['_snow']); echo 'Lettura: ' . json_encode($p, JSON_UNESCAPED_UNICODE) . "\n"; }
          catch (Throwable $e) { echo 'Lettura FALLITA: ' . $e->getMessage() . "\n"; }
        }
      }
      if ($_GET['debug'] === 'snow') {
        // Diagnostica campi neve: risposta grezza della fonte e risultato della lettura
        $season = snow_season();
        $urls = [];
        foreach (SNOW_STATIONS as $c) $urls[$c['id']] = "https://dati.meteotrentino.it/service.asmx/rilieviNeveStagionaliUnaStazioneValangheJson?stagione=$season&camponeve={$c['campo']}";
        $r = fetch_all($urls);
        foreach (SNOW_STATIONS as $c) {
          $x = $r[$c['id']];
          echo "\n=== {$c['id']} (campo {$c['campo']}, stagione $season)\nURL: {$urls[$c['id']]}\nHTTP {$x['code']} | " . strlen($x['body']) . " byte | errore curl: " . ($x['err'] ?: '-') . "\n";
          echo 'Inizio risposta: ' . substr(preg_replace('~\s+~', ' ', $x['body']), 0, 300) . "\n";
          try { echo 'Lettura: ' . json_encode(parse_snow($x['body'], $c), JSON_UNESCAPED_UNICODE) . "\n"; }
          catch (Throwable $e) { echo 'Lettura FALLITA: ' . $e->getMessage() . "\n"; }
        }
      }
      exit;
    }
    main();
  } catch (Throwable $e) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['success' => false, 'error' => $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine()]);
  }
}
