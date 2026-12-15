import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { ClipboardList, Radio, Waves, Mountain, LayoutGrid, Snowflake, Camera, RefreshCw, X, Activity, CloudSun } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';


// Show WindCard if station has a wind URL, is WunderGround, or has hasWindSensor flag
const hasWind = (station: { urls: { wind?: string }; source: string; hasWindSensor?: boolean }): boolean =>
  !!station.urls.wind || station.source === 'wunderground' || !!station.hasWindSensor;

// Show RainCard if station has a rain URL, is WunderGround, or has hasRainSensor flag
const hasRain = (station: { urls: { rain?: string }; source: string; hasRainSensor?: boolean }): boolean =>
  !!station.urls.rain || station.source === 'wunderground' || !!station.hasRainSensor;
import { Button } from '@/components/ui/button';
import { WeatherCard } from '@/components/dashboard/WeatherCard';
import { RainCard } from '@/components/dashboard/RainCard';
import { WindCard } from '@/components/dashboard/WindCard';
import { SnowCard } from '@/components/dashboard/SnowCard';
import { StationHeader } from '@/components/dashboard/StationHeader';
import { HydrometerCard } from '@/components/dashboard/HydrometerCard';
import { MapSidebar } from '@/components/dashboard/MapSidebar';
import { AlertBadge } from '@/components/dashboard/AlertBadge';
import { AlertsBell } from '@/components/dashboard/WindAlertsBell';
import { AlertBanner } from '@/components/dashboard/WindAlertBanner';
import { StationsSummary } from '@/components/dashboard/StationsSummary';
import { WebcamsSection } from '@/components/dashboard/WebcamsSection';
import { WebcamCard } from '@/components/dashboard/WebcamCard';
import { stationWebcams } from '@/data/mockWebcams';
import { generateWindAlerts, generateHydroAlerts, StationAlert } from '@/lib/windAlerts';
import { notifyNewAlerts, notifySnowmaking } from '@/lib/notifications';
import { useLiveWeatherData, useManualRefresh } from '@/hooks/useLiveWeatherData';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FONDOVALLE_IDS } from '@/components/dashboard/StationsSummary';
import { CollectOverlay } from '@/components/dashboard/CollectOverlay';
import { mergeStationsWithLiveData, mergeHydrometersWithLiveData, mergeSnowWithLiveData } from '@/lib/mergeData';
import { ForecastDashboard } from '@/components/forecast/ForecastDashboard';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { ProfileSettings } from '@/components/layout/ProfileSettings';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { InstallPrompt } from '@/components/layout/InstallPrompt';
import { SnowmakingCard } from '@/components/dashboard/SnowmakingCard';
import { StationFocus } from '@/components/dashboard/StationFocus';
import { FavoriteStar } from '@/components/dashboard/FavoriteStar';
import { DolineSection } from '@/components/dashboard/DolineSection';
import { LightningMap } from '@/components/dashboard/LightningMap';
import { AvalancheCard } from '@/components/dashboard/AvalancheCard';
import { GuidedTour, tourSeen } from '@/components/layout/GuidedTour';
import { ExtremeEventsCard } from '@/components/dashboard/ExtremeEventsCard';
import { SnowStrip } from '@/components/dashboard/SnowStrip';
import { BriefingView } from '@/components/dashboard/BriefingView';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { usePreferences, isDark } from '@/lib/preferences';
import { DEFAULT_SECTION_ORDER, getProfile, SectionId } from '@/lib/profiles';

type DashboardView = 'situazione' | 'previsioni' | 'briefing';

const SECTION_NAV_ITEMS: { id: SectionId | 'valanghe'; label: string; icon: string }[] = [
  { id: 'eventi', label: 'Eventi estremi', icon: '🚨' },
  { id: 'innevamento', label: 'Innevamento', icon: '🎿' },
  { id: 'riepilogo', label: 'Stazioni', icon: '📊' },
  { id: 'webcams', label: 'Webcams', icon: '📷' },
  { id: 'idrometri', label: 'Idrometri', icon: '🌊' },
  { id: 'neve', label: 'Dati Neve', icon: '❄️' },
  { id: 'valanghe', label: 'Valanghe', icon: '⚠️' },
];

const FORECAST_NAV_ITEMS = [
  { id: 'sintesi', label: 'Sintesi giornaliera', icon: '🗓️' },
  { id: 'ufficiale', label: 'Previsione ufficiale', icon: '🏔️' },
  { id: 'neve-fresca', label: 'Accumulo neve fresca', icon: '❄️' },
  { id: 'ensemble', label: 'Modelli ensemble', icon: '📈' },
];

const Index = () => {
  const queryClient = useQueryClient();
  // ?monitor=<località o centralina>: apre direttamente la Visualizzazione Monitor (per TV e totem)
  const monitorParam = useMemo(() => new URLSearchParams(window.location.search).get('monitor'), []);
  const [activeView, setActiveView] = useState<DashboardView>(monitorParam ? 'briefing' : 'situazione');
  const [activeStation, setActiveStation] = useState<string | null>(null);
  // Stazione aperta da sola nella scheda Innevamento (profilo piste)
  const [focusId, setFocusId] = useState<string | null>(null);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [mobileMapTab, setMobileMapTab] = useState<'mappa' | 'radar' | 'fulmini'>('mappa');
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [showAllSections, setShowAllSections] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  // prima visita: la guida parte da sola, dopo che la pagina si è assestata
  useEffect(() => {
    if (tourSeen() || monitorParam) return;
    const t = setTimeout(() => setTourOpen(true), 1200);
    return () => clearTimeout(t);
  }, []);
  const { prefs } = usePreferences();
  const profile = getProfile(prefs.profile);

  // Tema: classe "dark" sull'elemento radice (la modalità "auto" segue il sistema)
  useEffect(() => {
    const apply = () => document.documentElement.classList.toggle('dark', isDark(prefs.theme));
    apply();
    if (prefs.theme !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [prefs.theme]);

  // Cambiando profilo si torna alla vista del profilo
  useEffect(() => { setShowAllSections(false); }, [prefs.profile]);

  // Sezioni visibili e ordine: profilo "nessuno" (o "mostra tutto") = come sempre
  const profileHidesSomething = profile.sections.length > 0;
  const useProfileLayout = profileHidesSomething && !showAllSections;
  // Fetch live data
  const { data: liveData, isLoading: isLiveLoading, error: liveError } = useLiveWeatherData();
  const { refresh: manualRefresh, isRefreshing: isManualRefreshing } = useManualRefresh();
  const liveDataEarly = liveData;
  const sectionOrder: SectionId[] = useProfileLayout
    ? profile.sections
    : [
        ...(profile.sections.includes('eventi') ? (['eventi'] as SectionId[]) : []),
        ...(profile.sections.includes('innevamento') ? (['innevamento'] as SectionId[]) : []),
        ...DEFAULT_SECTION_ORDER,
      ];
  const sec = (id: SectionId) => {
    const idx = sectionOrder.indexOf(id);
    return { hidden: idx === -1, order: (idx === -1 ? 99 : idx) * 10 };
  };
  // Bollettino valanghe: subito dopo i nivometri (o prima delle doline se i nivometri sono nascosti)
  const hasAvalanche = !!liveDataEarly?.avalanche && liveDataEarly.avalanche.status !== 'unavailable';
  const avalancheOrder = sec('neve').hidden ? 450 : sec('neve').order + 1;
  const navOrder = (id: SectionId | 'valanghe') => (id === 'valanghe' ? avalancheOrder : sec(id).order);
  const navHidden = (id: SectionId | 'valanghe') => (id === 'valanghe' ? !hasAvalanche : sec(id).hidden);


  // Merge live data with mock station definitions
  const stations = useMemo(
    () => mergeStationsWithLiveData(liveData?.stations),
    [liveData]
  );

  const hydrometers = useMemo(
    () => mergeHydrometersWithLiveData(liveData?.hydrometers),
    [liveData]
  );

  const snowStations = useMemo(
    () => mergeSnowWithLiveData(liveData?.snowStations),
    [liveData]
  );

  // Stazioni del profilo (nell'ordine del profilo), usate dalla scheda Innevamento
  const pisteStations = useMemo(
    () => profile.stations.map((id) => stations.find((st) => st.id === id)).filter((st): st is NonNullable<typeof st> => !!st),
    [stations, profile],
  );

  // Gli avvisi nascono solo da misure reali: le stazioni senza dati o non raggiungibili mostrano valori
  // segnaposto e non devono generare avvisi (né notifiche).
  const windAlerts = useMemo(
    () => generateWindAlerts(stations.filter((s) => !s.unreachable && !s.noData)),
    [stations],
  );
  const hydroAlerts = useMemo(() => {
    const liveIds = new Set(
      (liveData?.hydrometers ?? [])
        .filter((h) => !h.unreachable && ((h as { history?: unknown[] }).history?.length ?? 0) > 0)
        .map((h) => h.id),
    );
    return generateHydroAlerts(hydrometers.filter((h) => liveIds.has(h.id)));
  }, [hydrometers, liveData]);
  const allAlerts: StationAlert[] = useMemo(() => [...windAlerts, ...hydroAlerts], [windAlerts, hydroAlerts]);

  // Notifica "si può innevare" per le stazioni scelte
  useEffect(() => {
    if (liveData) void notifySnowmaking(stations, prefs.snowNotify, prefs.thresholds);
  }, [liveData, stations, prefs.snowNotify, prefs.thresholds]);

  // Notifica del browser per gli avvisi nuovi, a ogni aggiornamento dei dati reali
  useEffect(() => {
    if (liveData) void notifyNewAlerts(allAlerts);
  }, [allAlerts, liveData]);

  const station = activeStation
    ? stations.find((s) => s.id === activeStation) ?? null
    : null;

  const handleSelectStation = useCallback((id: string) => {
    setActiveStation(id);
  }, []);

  const scrollToSnow = () => requestAnimationFrame(() => document.getElementById('innevamento')?.scrollIntoView({ block: 'start' }));
  const openFocus = useCallback((id: string) => { setFocusId(id); scrollToSnow(); }, []);
  const closeFocus = useCallback(() => { setFocusId(null); scrollToSnow(); }, []);
  const focusStation = focusId ? pisteStations.find((s) => s.id === focusId) ?? null : null;

  // La stazione preferita si apre da sola, una volta, all'avvio
  const favApplied = useRef(false);
  useEffect(() => {
    if (favApplied.current || !prefs.favorite) return;
    if (!pisteStations.some((s) => s.id === prefs.favorite)) return;
    favApplied.current = true;
    setFocusId(prefs.favorite);
  }, [prefs.favorite, pisteStations]);

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      {/* Wind alert banner */}
      <AlertBanner alerts={allAlerts} />

      {/* Top bar */}
      <header className="sticky top-0 z-[120] border-b bg-card/80 backdrop-blur-md">
        <div className="flex h-14 items-center gap-3 px-4">
          <img src="/logo-mark.svg" alt="SWMonitor" className="h-9 w-9" />
          <h1 className="text-lg font-extrabold tracking-tight">
            <span className="xl:hidden"><span className="text-primary">SW</span>Monitor</span>
            <span className="hidden xl:inline"><span className="text-primary">S</span>mart <span className="text-primary">W</span>eather <span className="text-primary">M</span>onitor</span>
          </h1>

          {/* Viste principali (desktop): su telefono c'è la barra in basso */}
          <Tabs
            className="ml-2 hidden md:block" data-tour="views"
            value={activeView}
            onValueChange={(value) => {
              setActiveView(value as DashboardView);
              setMobileMapOpen(false);
            }}
          >
            <TabsList className="h-9">
              <TabsTrigger value="situazione" className="gap-1.5 px-3 text-xs">
                <Activity className="h-3.5 w-3.5" />
                Situazione
              </TabsTrigger>
              <TabsTrigger value="previsioni" className="gap-1.5 px-3 text-xs">
                <CloudSun className="h-3.5 w-3.5" />
                Previsioni
              </TabsTrigger>
              <TabsTrigger value="briefing" className="gap-1.5 px-3 text-xs">
                <ClipboardList className="h-3.5 w-3.5" />
                Briefing
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <span data-tour="profile" className="hidden md:inline-flex"><ProfileMenu /></span>
            <span data-tour="alerts" className="inline-flex items-center gap-2 sm:gap-3">
              <AlertBadge alert={liveData?.alert} loading={isLiveLoading} />
              <AlertsBell alerts={allAlerts} onSelectStation={handleSelectStation} />
            </span>
            <button
              onClick={() => void manualRefresh()}
              disabled={isManualRefreshing}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors disabled:opacity-70"
              title={isManualRefreshing ? 'Raccolta dati in corso…' : 'Aggiorna dati (fa ripartire la raccolta)'}
              aria-label="Aggiorna dati"
            >
              <RefreshCw className={`h-4 w-4 text-muted-foreground ${isManualRefreshing ? 'animate-spin' : ''}`} />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-success">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span className="font-medium">Live</span>
            </div>
          </div>
        </div>

      </header>
      {!liveData && !isLiveLoading && (
        <div role="alert" className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          Dati in tempo reale non raggiungibili{liveError ? ` (${(liveError as Error).message})` : ''}: quelli mostrati sono dati di esempio e non vanno considerati misure attuali.
        </div>
      )}

      {/* Section navigation — Situazione e Previsioni */}
      <div className={`shrink-0 border-b bg-card/60 ${activeView === 'briefing' ? 'hidden' : ''}`}>
        <nav data-tour="sections" className="flex items-center gap-1 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(activeView === 'situazione'
            ? SECTION_NAV_ITEMS.filter((i) => !navHidden(i.id)).sort((a, b) => navOrder(a.id) - navOrder(b.id))
            : FORECAST_NAV_ITEMS
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => {
                if (activeView === 'situazione') setActiveStation(null);
                setTimeout(() => {
                  const el = document.getElementById(item.id);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 50);
              }}
              className="shrink-0 px-2.5 py-1.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              {item.icon} {item.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Main layout: data (left) + map (right) */}
      {activeView === 'situazione' ? (
      <div className="relative isolate flex flex-1 min-h-0">
        {/* Data panel */}
        <main
          className="flex-1 overflow-y-auto transition-all duration-300"
          style={{ flexBasis: mapExpanded ? '40%' : '75%' }}
        >
          <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 pb-24 pt-6 md:pb-6">
            {profileHidesSomething && (
              <div className="-mb-2 flex items-center gap-2 rounded-lg border bg-primary/5 px-3 py-2 text-xs" style={{ order: -1 }}>
                <span className="min-w-0 flex-1 truncate">Profilo: <strong>{profile.label}</strong></span>
                <button
                  className="shrink-0 font-semibold text-primary hover:underline"
                  onClick={() => setShowAllSections((v) => !v)}
                >
                  {showAllSections ? 'Torna al profilo' : 'Mostra tutto'}
                </button>
              </div>
            )}
            {/* Bollettino valanghe: dopo i nivometri */}
            <div id="valanghe" style={{ order: avalancheOrder }} className="empty:hidden">
              <AvalancheCard bulletin={liveData?.avalanche} loading={isLiveLoading} />
            </div>
            {/* ─── Summary Overview ─── */}
            <section id="riepilogo" data-tour="stations" className={sec('riepilogo').hidden ? 'hidden' : undefined} style={{ order: sec('riepilogo').order }}>
              <div className="flex items-center gap-2 mb-4">
                <LayoutGrid className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold">Riepilogo Stazioni</h2>
                <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  {stations.length}
                </span>
                {activeStation && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveStation(null)}
                    className="ml-auto"
                  >
                    ← Torna al riepilogo
                  </Button>
                )}
              </div>

              {!activeStation && (
                <StationsSummary
                  stations={stations}
                  onSelectStation={handleSelectStation}
                  highlightIds={useProfileLayout ? profile.stations : []}
                />
              )}
            </section>

            {/* ─── Webcams (collapsible, only on summary) ─── */}
            {!activeStation && (
              <div id="webcams" className={sec('webcams').hidden ? 'hidden' : undefined} style={{ order: sec('webcams').order }}>
                <WebcamsSection onSelectStation={handleSelectStation} />
              </div>
            )}

            {station && (
              <section style={{ order: sec('riepilogo').order + 1 }}>
                <div className="flex items-center gap-2 mb-4">
                  <Mountain className="h-5 w-5 text-primary" />
                  <h2 className="text-lg font-bold">Dettaglio Stazione</h2>
                  <FavoriteStar stationId={station.id} className="ml-auto" />
                </div>

                {/* Selettore stazione: menù a tendina, il fondovalle in fondo */}
                <Select value={activeStation!} onValueChange={setActiveStation}>
                  <SelectTrigger className="h-10 w-full sm:w-96" aria-label="Scegli la stazione">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[500] max-h-80">
                    {[...stations].sort((x, y) => Number(FONDOVALLE_IDS.includes(x.id)) - Number(FONDOVALLE_IDS.includes(y.id))).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name} — {s.altitude} m{s.source === 'xml' ? ' · XML' : s.source === 'wunderground' ? ' · WU' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Station header */}
                <div className="mt-4">
                  <StationHeader station={station} />
                </div>

                {/* Cards grid */}
                <div className={`mt-4 grid gap-6 ${hasWind(station) ? 'lg:grid-cols-2' : 'lg:grid-cols-1 max-w-2xl'}`}>
                  <WeatherCard data={station.weather} />
                  {hasWind(station) && <WindCard data={station.wind} />}
                  {hasRain(station) && (
                    <RainCard
                      data={station.weather}
                      rainUrl={station.urls.rain}
                      hasWinterDisclaimer={station.hasWinterRainDisclaimer}
                    />
                  )}
                </div>

                {/* Station webcams */}
                {stationWebcams.filter((c) => c.stationId === station.id).length > 0 && (
                  <div className="mt-6">
                    <div className="flex items-center gap-2 mb-3">
                      <Camera className="h-4 w-4 text-muted-foreground" />
                      <h3 className="text-sm font-semibold">Webcam</h3>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {stationWebcams
                        .filter((c) => c.stationId === station.id)
                        .map((cam) => (
                          <WebcamCard key={cam.id} webcam={cam} />
                        ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* ─── Eventi estremi (profilo Protezione civile) ─── */}
            {!sec('eventi').hidden && (
              <section id="eventi" style={{ order: sec('eventi').order }}>
                <ExtremeEventsCard
                  stations={stations}
                  snowStations={snowStations}
                  alert={liveData?.alert}
                  alerts={allAlerts}
                  liveOk={!!liveData}
                  onSelectStation={handleSelectStation}
                />
              </section>
            )}

            {/* ─── Innevamento programmato (profilo Piste) ─── */}
            {!sec('innevamento').hidden && (
              <section id="innevamento" data-tour="innevamento" style={{ order: sec('innevamento').order }}>
                {focusStation ? (
                  <StationFocus station={focusStation} onBack={closeFocus} backLabel="Tutte le stazioni di pista" />
                ) : (
                  <SnowmakingCard stations={pisteStations} onSelectStation={openFocus} />
                )}
              </section>
            )}

            {/* ─── Hydrometers ─── */}
            <section id="idrometri" className={sec('idrometri').hidden ? 'hidden' : undefined} style={{ order: sec('idrometri').order }}>
              <div className="flex items-center gap-2 mb-4">
                <Waves className="h-5 w-5 text-info" />
                <h2 className="text-lg font-bold">Idrometri</h2>
                <span className="ml-1 rounded-full bg-info/10 px-2 py-0.5 text-xs font-medium text-info">
                  {hydrometers.length}
                </span>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {hydrometers.map((h) => (
                  <HydrometerCard key={h.id} data={h} />
                ))}
              </div>
            </section>

            {/* ─── Snow / Nivometers ─── */}
            <section id="neve" className={sec('neve').hidden ? 'hidden' : undefined} style={{ order: sec('neve').order }}>
              <div className="flex items-center gap-2 mb-4">
                <Snowflake className="h-5 w-5 text-info" />
                <h2 className="text-lg font-bold">Nivometri e Campi Neve</h2>
                <span className="ml-1 rounded-full bg-info/10 px-2 py-0.5 text-xs font-medium text-info">
                  {snowStations.length}
                </span>
              </div>

              <SnowStrip stations={snowStations} />
            </section>
            {/* Doline: sottosezione subito dopo le stazioni (e il loro dettaglio) */}
            <div style={{ order: sec('riepilogo').hidden ? 450 : sec('riepilogo').order + 2 }}>
              <DolineSection doline={liveData?.doline} />
            </div>
          </div>
        </main>

        {/* Map sidebar — desktop */}
        <aside data-tour="map"
          className="relative z-0 hidden md:block transition-all duration-300"
          style={{ width: mapExpanded ? '60%' : '25%', minWidth: mapExpanded ? '400px' : '280px', flexShrink: 0 }}
        >
          <MapSidebar
            expanded={mapExpanded}
            onToggleExpand={() => setMapExpanded((v) => !v)}
            onSelectStation={handleSelectStation}
          />
        </aside>

      </div>
      ) : activeView === 'briefing' ? (
        <BriefingView stations={stations} hydrometers={hydrometers} snowStations={snowStations} doline={liveData?.doline} liveOk={!!liveData} loading={isLiveLoading} initialMonitor={monitorParam} />
      ) : (
        <main data-tour="forecast" className="flex-1 overflow-y-auto pb-16 md:pb-0">
          <ForecastDashboard snowStations={snowStations} localForecasts={liveData?.localForecasts} localLoading={isLiveLoading} />
        </main>
      )}

      {/* Mappa e radar su telefono: a livello radice, sopra intestazione e barra in basso */}
      <div
        className={`fixed inset-0 z-[300] md:hidden flex flex-col transition-[opacity,visibility] duration-300 ${mobileMapOpen ? 'visible opacity-100 pointer-events-auto' : 'invisible opacity-0 pointer-events-none'}`}
      >
        <div className="flex items-center justify-between bg-card border-b px-3 py-2 shrink-0">
          <button
            onClick={() => setMobileMapOpen(false)}
            className="p-1.5 rounded-lg hover:bg-muted transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-0.5">
            <button
              onClick={() => setMobileMapTab('mappa')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${mobileMapTab === 'mappa' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}
            >
              🗺️ Mappa
            </button>
            <button
              onClick={() => setMobileMapTab('radar')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${mobileMapTab === 'radar' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}
            >
              📡 Radar
            </button>
            <button
              onClick={() => setMobileMapTab('fulmini')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${mobileMapTab === 'fulmini' ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground'}`}
            >
              ⚡ Fulmini
            </button>
          </div>
          <div className="w-16" />
        </div>
        <div className="flex-1 min-h-0">
          {mobileMapTab === 'mappa' ? (
            <MapSidebar
              expanded={true}
              onToggleExpand={() => setMobileMapOpen(false)}
              onSelectStation={(id) => {
                handleSelectStation(id);
                setActiveView('situazione');
                setMobileMapOpen(false);
              }}
            />
          ) : mobileMapTab === 'fulmini' ? (
            <LightningMap />
          ) : (
            <iframe
              className="h-full w-full border-0"
              src="https://embed.windy.com/embed.html?type=map&location=coordinates&metricRain=mm&metricTemp=°C&metricWind=km/h&zoom=11&overlay=radar&product=radar&level=surface&lat=46.265&lon=11.800"
              title="Windy Radar"
              allow="fullscreen"
            />
          )}
        </div>
      </div>

      <SiteFooter onTutorial={() => setTourOpen(true)} />
      <div className="h-14 shrink-0 md:hidden" aria-hidden />

      <CollectOverlay />
      <InstallPrompt />
      <GuidedTour
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onView={(v) => { setActiveView(v); setMobileMapOpen(false); }}
      />

      <MobileBottomNav
        activeView={activeView}
        onView={(v) => { setActiveView(v); setMobileMapOpen(false); }}
        onMap={() => setMobileMapOpen(true)}
        onProfile={() => setProfileSheetOpen(true)}
      />

      <Sheet open={profileSheetOpen} onOpenChange={setProfileSheetOpen}>
        <SheetContent side="bottom" className="z-[400] max-h-[85vh] overflow-y-auto rounded-t-2xl">
          <SheetHeader><SheetTitle>Profilo e aspetto</SheetTitle></SheetHeader>
          <div className="pt-4"><ProfileSettings onDone={() => setProfileSheetOpen(false)} /></div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default Index;
