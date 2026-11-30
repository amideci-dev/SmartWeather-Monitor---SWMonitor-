import { InfoPageLayout, Section, ExternalLink } from '@/components/layout/InfoPageLayout';

const SOURCES: { name: string; url: string; what: string }[] = [
  {
    name: 'MeteoTrentino',
    url: 'https://www.meteotrentino.it',
    what: 'Stazioni di Prà delle Nasse, Passo Rolle, Passo Valles e Lago di Calaita; rilievi dei campi neve di San Martino di Castrozza e Passo Rolle (neve al suolo e neve fresca); alcune webcam.',
  },
  {
    name: 'PrimieroMeteo',
    url: 'https://www.primierometeo.it',
    what: 'Stazioni di Colverde, Punta Ces, Colbricon / Pian delle Cartucce, Passo Rolle e Arrivo Seggiovia Paradiso. Le pagine del vento e della pioggia (widget 9Meteo) danno dati più aggiornati: raffiche, medie a 10/30/60 minuti e accumuli di pioggia a 1, 3 e 6 ore, ieri e nel mese.',
  },
  {
    name: 'MeteoTriveneto',
    url: 'https://www.meteotriveneto.it',
    what: 'Stazione di Arrivo Funivia Rosetta e le doline di alta montagna della Fradusta (fondo, pendio e sella): temperatura, umidità e minima e massima del giorno.',
  },
  {
    name: 'Euregio / AINEVA - bollettino valanghe',
    url: 'https://valanghe.report',
    what: 'Bollettino valanghe del Trentino: grado di pericolo per quota, problemi valanghivi, esposizioni e tendenza. Si legge dai dati aperti di avalanche.report e compare quando il bollettino stagionale è pubblicato.',
  },
  {
    name: 'Blitzortung',
    url: 'https://www.blitzortung.org',
    what: 'Mappa dei fulmini in tempo reale, incorporata con la procedura ufficiale (scheda «Fulmini» del pannello della mappa). Il sito non ne scarica i dati.',
  },
  {
    name: 'Radar-DPC · Dipartimento della Protezione Civile',
    url: 'https://radar.protezionecivile.it',
    what: 'Radar meteorologico nazionale, mostrato come livelli sulla mappa (intensità di precipitazione, accumuli, massimo di riflettività). Dati con licenza CC BY-SA 4.0.',
  },
  {
    name: 'ARPAV Veneto',
    url: 'https://www.arpa.veneto.it',
    what: 'Stazione nivologica delle Pale di San Martino (2580 m, Taibon Agordino): temperatura, umidità, vento, radiazione solare e altezza della neve. Feed XML in licenza CC BY 4.0, dati non validati.',
  },
  {
    name: 'Weather Underground',
    url: 'https://www.wunderground.com',
    what: 'Stazione meteo amatoriale di Via Crode Rosse (rete di stazioni personali).',
  },
  {
    name: 'floods.it',
    url: 'https://www.floods.it',
    what: 'Idrometri di San Martino di Castrozza e Fiera di Primiero.',
  },
  {
    name: 'Open-Meteo',
    url: 'https://open-meteo.com',
    what: 'Previsioni dei modelli ensemble e deterministici (curve di temperatura, precipitazioni, sintesi giornaliera, neve fresca), finestre di innevamento a 72 ore (temperatura, umidità, pressione), previsione a 12 ore del Briefing e a 24 ore degli eventi estremi.',
  },
  {
    name: 'meteo.report (Meteotrentino · open data Provincia autonoma di Trento)',
    url: 'https://meteo.report',
    what: 'Previsione ufficiale locale per San Martino di Castrozza e Passo Rolle: zero termico, quota neve, neve fresca, vento e stato del cielo.',
  },
  {
    name: 'Protezione civile della Provincia autonoma di Trento',
    url: 'https://avvisi.protezionecivile.tn.it/',
    what: 'Allerte meteo ufficiali, lette dalla pagina del sistema di allerta provinciale di MeteoTrentino (vedi la pagina Info).',
  },
  {
    name: 'VRealCam e altri fornitori di webcam',
    url: 'https://vrealcam.com',
    what: 'Immagini delle webcam degli impianti e dei rifugi. Altre immagini arrivano da Feratel, SkylineWebcams, Trilogis, San Martino e Rolle e dalle webcam di MeteoTrentino.',
  },
  {
    name: 'Mapy.com e Windy',
    url: 'https://windy.com',
    what: 'Mappa del territorio e radar delle precipitazioni (scheda Radar).',
  },
  {
    name: 'Riferimenti sull\'innevamento programmato',
    url: 'https://www.technoalpin.com',
    what: 'Non sono fonti di dati ma riferimenti per soglie e spiegazioni sul bulbo umido: TechnoAlpin (avvio dei generatori da −2,5 °C di bulbo umido), MeteoSki, la rivista Neve e Valanghe di AINEVA (n. 58) e il blog di MeteoSvizzera sulla neve artificiale (ottobre 2024). I testi sono riformulati.',
  },
];

const About = () => (
  <InfoPageLayout
    title="About"
    subtitle="Da dove vengono i dati di Smart Weather Monitor e come vengono raccolti."
  >
    <Section title="Il progetto">
      <p>
        Questo progetto nasce da un'idea molto semplice: avere tutti i dati meteo-idro-nevo-geologici a portata di mano in
        un'unica dashboard facilmente consultabile. Il territorio dell'alto Primiero ha la fortuna di avere moltissime
        stazioni di rilevamento, che però sono gestite da una pletora di operatori diversi e di conseguenza sparse e difficili
        da consultare. Con questa dashboard interattiva non bisogna più perdere ore a consultare decine di siti diversi per
        avere una visione completa sulle condizioni meteoclimatiche del territorio: tutto è a portata di smartphone.
      </p>
      <p>
        Smart Weather Monitor mette in un unico posto le informazioni meteo del territorio di San Martino di Castrozza,
        Passo Rolle e del Primiero: stazioni, vento, pioggia, neve, doline, valanghe, fulmini, radar, torrenti, webcam, previsioni,
        un briefing da condividere e strumenti per l'innevamento programmato e per gli eventi estremi.
      </p>
    </Section>

    <Section title="Come vengono raccolti i dati">
      <p>
        Il progetto non possiede stazioni e non produce misure: tutti i dati sono <strong>raccolti automaticamente</strong> da
        fonti che li pubblicano online e li rendono liberamente consultabili. Un programma legge periodicamente le pagine e
        i servizi pubblici elencati sotto, mette in ordine i valori e li mostra qui. Per non appesantire i server delle fonti,
        i dati vengono riletti al massimo ogni pochi minuti.
      </p>
      <p>
        Ogni dato appartiene a chi lo pubblica. Qui è riportato per comodità di consultazione, con il rimando alla fonte, e
        non viene venduto né modificato nel significato.
      </p>
    </Section>

    <Section title="Le fonti">
      <ul className="space-y-3">
        {SOURCES.map((s) => (
          <li key={s.name} className="rounded-md border p-3">
            <ExternalLink href={s.url}>{s.name}</ExternalLink>
            <p className="mt-1 text-xs text-muted-foreground">{s.what}</p>
          </li>
        ))}
      </ul>
    </Section>

    <Section title="Cosa tenere presente">
      <ul className="list-disc space-y-1 pl-5">
        <li>I valori sono quelli pubblicati dalle fonti, con il loro ritardo e i loro limiti: non sono verificati da questo sito.</li>
        <li>Se una stazione smette di trasmettere compare "Nessun dato disponibile" invece di numeri inventati.</li>
        <li>Le webcam ricaricano l'immagine ogni 5 minuti; quanto spesso cambia davvero dipende dal fornitore.</li>
        <li>Le previsioni sono scenari dei modelli matematici, non un bollettino ufficiale.</li>
        <li>Le soglie di innevamento e di eventi estremi sono indicative e scelte da questo sito: non sono soglie ufficiali (vedi la pagina Info).</li>
        <li>Il bulbo umido è misurato dalla stazione oppure calcolato da temperatura, umidità e pressione.</li>
      </ul>
    </Section>

    <p className="border-t pt-4 text-xs text-muted-foreground">
      2026 - Vibecoded by Amideci. Per segnalazioni o correzioni sulle fonti, scrivi a chi gestisce il sito.
    </p>
  </InfoPageLayout>
);

export default About;
