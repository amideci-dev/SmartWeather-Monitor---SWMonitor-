const LAT = 46.265;
const LON = 11.8;

// Incorporamento previsto da Blitzortung (map.blitzortung.org/mapexample.html): nessun dato viene scaricato da noi.
const SRC =
  'https://map.blitzortung.org/index.php?interactive=1&NavigationControl=1&FullScreenControl=0&Cookies=0&InfoDiv=0' +
  `&MenuButtonDiv=1&ScaleControl=1&LinksCheckboxChecked=1&LinksRangeValue=10&MapStyle=0&MapStyleRangeValue=0&Advertisment=0#8/${LAT}/${LON}`;

export function LightningMap() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <iframe className="min-h-0 w-full flex-1 border-0" src={SRC} title="Fulmini in tempo reale (Blitzortung.org)" loading="lazy" />
      <p className="border-t bg-card px-3 py-1.5 text-[10px] leading-snug text-muted-foreground">
        Mappa dei fulmini di{' '}
        <a href="https://www.blitzortung.org/" target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
          Blitzortung.org
        </a>
        , rete di volontari. Indicativa: non è un servizio ufficiale di allerta.
      </p>
    </div>
  );
}
