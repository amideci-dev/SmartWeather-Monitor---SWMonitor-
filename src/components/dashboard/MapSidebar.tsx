import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Map, Maximize2, Minimize2, Radar, Zap } from 'lucide-react';
import { LightningMap } from './LightningMap';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { mockStations, mockHydrometers } from '@/data/mockStations';
import { standaloneWebcams } from '@/data/mockWebcams';
import { DOLINE_MAP_SITES } from '@/data/dolineSites';

const MAPY_API_KEY = 'SUMTdyzTGlTJNZT1HcqtFViewMoHuB7iNzm1kMCfUsk';
const WINDY_API_KEY = 'ogEMc7vYebttuafxuLL4HtSyh5Ho2pvl';

// Center on San Martino di Castrozza
const MAP_CENTER: [number, number] = [46.265, 11.800];
const MAP_ZOOM = 13;

interface MapSidebarProps {
  expanded: boolean;
  onToggleExpand: () => void;
  onSelectStation: (stationId: string) => void;
}

export function MapSidebar({ expanded, onToggleExpand, onSelectStation }: MapSidebarProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = L.map(mapContainer.current, {
      zoomControl: false,
    }).setView(MAP_CENTER, MAP_ZOOM);

    L.control.zoom({ position: 'topright' }).addTo(map);

    L.tileLayer(
      `https://api.mapy.com/v1/maptiles/outdoor/256/{z}/{x}/{y}?apikey=${MAPY_API_KEY}`,
      {
        minZoom: 0,
        maxZoom: 19,
        attribution:
          '<a href="https://api.mapy.com/copyright" target="_blank">&copy; Seznam.cz a.s.</a>',
      }
    ).addTo(map);

    // Livelli radar ufficiali Radar-DPC (Protezione Civile), WMS aperto: sempre l'ultimo campione disponibile
    const dpc = (layer: string, opacity = 0.65) =>
      L.tileLayer.wms('https://radar-geowebcache.protezionecivile.it/service/wms', {
        layers: `radar:${layer}`,
        format: 'image/png',
        transparent: true,
        version: '1.1.1',
        tiled: true,
        opacity,
        attribution: 'Radar-DPC &middot; Dip. Protezione Civile (CC BY-SA 4.0)',
      } as L.WMSOptions);
    L.control
      .layers(
        undefined,
        {
          '🌧️ Intensità pioggia (mm/h)': dpc('sri'),
          '💧 Pioggia ultima ora': dpc('srt1'),
          '💧 Pioggia 3 ore': dpc('srt3'),
          '💧 Pioggia 6 ore': dpc('srt6'),
          '💧 Pioggia 12 ore': dpc('srt12'),
          '💧 Pioggia 24 ore': dpc('srt24'),
          '⚠️ Piogge intense (HRD)': dpc('hrd'),
        },
        { collapsed: true, position: 'topleft' }
      )
      .addTo(map);

    // Mapy.cz logo (required by TOS)
    const LogoControl = L.Control.extend({
      options: { position: 'bottomleft' as L.ControlPosition },
      onAdd() {
        const container = L.DomUtil.create('div');
        const link = L.DomUtil.create('a', '', container);
        link.setAttribute('href', 'https://mapy.com/');
        link.setAttribute('target', '_blank');
        link.innerHTML =
          '<img src="https://api.mapy.com/img/api/logo.svg" width="80" />';
        L.DomEvent.disableClickPropagation(link);
        return container;
      },
    });
    new LogoControl().addTo(map);

    // Weather station markers
    mockStations.forEach((station) => {
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div class="station-pin"><span class="text-sm">${station.weather.conditionIcon}</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const trendArrow =
        station.weather.temperatureTrend === 'rising'
          ? '↑'
          : station.weather.temperatureTrend === 'falling'
            ? '↓'
            : '→';

      const popup = L.popup({ className: 'station-popup', maxWidth: 220 }).setContent(`
        <div class="p-2 space-y-1.5">
          <div class="font-bold text-sm">${station.weather.conditionIcon} ${station.name}</div>
          <div class="text-xs text-gray-500">${station.location} · ${station.altitude} m</div>
          <hr class="border-gray-200"/>
          <div class="grid grid-cols-2 gap-1 text-xs">
            <div>🌡 <b>${station.weather.temperature.toFixed(1)}°C</b> ${trendArrow}</div>
            <div>💧 ${station.weather.humidity}%</div>
            <div>💨 ${station.wind.speed} km/h ${station.wind.direction}</div>
            ${station.weather.pressure !== null ? `<div>⏲ ${station.weather.pressure} hPa</div>` : ''}
          </div>
          <button onclick="window.__selectStation('${station.id}')" class="mt-1 w-full rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 transition-colors">
            Vai alla scheda →
          </button>
        </div>
      `);

      L.marker([station.lat, station.lng], { icon }).addTo(map).bindPopup(popup);
    });

    // Hydrometer markers
    mockHydrometers.forEach((hydro) => {
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div class="hydro-pin"><span class="text-sm">🌊</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const popup = L.popup({ className: 'station-popup', maxWidth: 220 }).setContent(`
        <div class="p-2 space-y-1.5">
          <div class="font-bold text-sm">🌊 ${hydro.name}</div>
          <div class="text-xs text-gray-500">${hydro.location} · ${hydro.river}</div>
          <hr class="border-gray-200"/>
          <div class="grid grid-cols-2 gap-1 text-xs">
            <div>📏 Livello: <b>${hydro.currentLevel} ${hydro.levelUnit}</b></div>
            ${hydro.currentFlow !== null ? `<div>🌊 Portata: <b>${hydro.currentFlow} ${hydro.flowUnit}</b></div>` : ''}
          </div>
        </div>
      `);

      L.marker([hydro.lat, hydro.lng], { icon }).addTo(map).bindPopup(popup);
    });

    // Siti freddi (doline): solo quelli con coordinate note
    DOLINE_MAP_SITES.forEach((site) => {
      if (site.lat == null || site.lng == null) return;
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div class="webcam-pin"><span class="text-sm">❄️</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });
      const popup = L.popup({ className: 'station-popup', maxWidth: 220 }).setContent(`
        <div class="p-2 space-y-1.5">
          <div class="font-bold text-sm">❄️ ${site.name}</div>
          <div class="text-xs text-gray-500">${site.altitude} m · sito freddo (dolina)</div>
          ${site.mapOnly
            ? '<a href="https://doline.meteotriveneto.it/pale/" target="_blank" rel="noopener noreferrer" class="text-xs text-blue-600 hover:underline">Sito MeteoTriveneto →</a>'
            : '<a href="#doline" class="text-xs text-blue-600 hover:underline">Vedi i dati →</a>'}
        </div>
      `);
      L.marker([site.lat, site.lng], { icon }).addTo(map).bindPopup(popup);
    });

    // Standalone webcam markers
    standaloneWebcams.forEach((cam) => {
      if (cam.lat == null || cam.lng == null) return;
      const icon = L.divIcon({
        className: 'custom-marker',
        html: `<div class="webcam-pin"><span class="text-sm">📷</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const popup = L.popup({ className: 'station-popup', maxWidth: 220 }).setContent(`
        <div class="p-2 space-y-1.5">
          <div class="font-bold text-sm">📷 ${cam.name}</div>
          <a href="${cam.url}" target="_blank" rel="noopener noreferrer" class="text-xs text-blue-600 hover:underline">Apri webcam →</a>
        </div>
      `);

      L.marker([cam.lat, cam.lng], { icon }).addTo(map).bindPopup(popup);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Expose station selection to popup buttons
  useEffect(() => {
    (window as any).__selectStation = (id: string) => {
      onSelectStation(id);
    };
    return () => {
      delete (window as any).__selectStation;
    };
  }, [onSelectStation]);

  // Invalidate map size when sidebar expands/collapses
  useEffect(() => {
    setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 350);
  }, [expanded]);

  const [activeTab, setActiveTab] = useState('mappa');

  return (
    <div className="map-sidebar relative isolate z-0 flex h-full w-full flex-col border-l bg-card">
      {/* Header with tabs */}
      <div className="flex items-center justify-between border-b px-3 py-2">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1">
          <TabsList className="h-8 bg-muted/50">
            <TabsTrigger value="mappa" className="text-xs gap-1 px-3 py-1">
              <Map className="h-3.5 w-3.5" />
              Mappa
            </TabsTrigger>
            <TabsTrigger value="radar" className="text-xs gap-1 px-3 py-1">
              <Radar className="h-3.5 w-3.5" />
              Radar
            </TabsTrigger>
            <TabsTrigger value="fulmini" className="text-xs gap-1 px-3 py-1">
              <Zap className="h-3.5 w-3.5" />
              Fulmini
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 ml-2"
          onClick={onToggleExpand}
        >
          {expanded ? (
            <Minimize2 className="h-4 w-4" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Map container */}
      <div
        ref={mapContainer}
        className="relative z-0 flex-1 min-h-0"
        style={{ display: activeTab === 'mappa' ? 'block' : 'none' }}
      />

      {/* Windy radar */}
      {activeTab === 'radar' && (
        <div className="flex-1 min-h-0">
          <iframe
            className="h-full w-full border-0"
            src={`https://embed.windy.com/embed.html?type=map&location=coordinates&metricRain=mm&metricTemp=°C&metricWind=km/h&zoom=11&overlay=radar&product=radar&level=surface&lat=${MAP_CENTER[0]}&lon=${MAP_CENTER[1]}&key=${WINDY_API_KEY}`}
            title="Windy Radar"
            allow="fullscreen"
          />
        </div>
      )}

      {/* Fulmini (Blitzortung.org, incorporamento ufficiale) */}
      {activeTab === 'fulmini' && (
        <div className="flex-1 min-h-0">
          <LightningMap />
        </div>
      )}
    </div>
  );
}
