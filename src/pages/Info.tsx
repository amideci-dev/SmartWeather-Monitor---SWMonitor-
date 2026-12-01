import { InfoPageLayout, Section, ExternalLink } from '@/components/layout/InfoPageLayout';
import { AlertSeverity, WIND_THRESHOLDS } from '@/lib/windAlerts';
import { RAIN_3H, RAIN_DAY, RAIN_INTENSITY, SNOW_FRESH } from '@/lib/extremeEvents';
import { DEFAULT_THRESHOLDS } from '@/lib/snowmaking';
import { useLiveWeatherData } from '@/hooks/useLiveWeatherData';

const m = (n: number) => String(n).replace('-', '−').replace('.', ',');

const SEVERITY_LABEL: Record<AlertSeverity, { name: string; dot: string }> = {
  warning: { name: 'Attenzione (giallo)', dot: 'bg-yellow-500' },
  high: { name: 'Alta (arancione)', dot: 'bg-orange-500' },
  critical: { name: 'Critica (rosso)', dot: 'bg-red-500' },
};

const Info = () => {
  const { data: live } = useLiveWeatherData();
  const secs = live?.collectSeconds;
  return (
  <InfoPageLayout
    title="Info"
    subtitle="Come funzionano gli avvisi, gli eventi estremi e l'innevamento, e da dove arrivano le allerte meteo."
  >
    <Section title="Due tipi di avviso">
      <p>
        In alto a destra trovi due indicatori diversi, che non vanno confusi:
      </p>
      <ul className="list-disc space-y-2 pl-5">
        <li>
          <strong>Allerta</strong> (il badge colorato): è l'allerta meteo <em>ufficiale</em> diramata per il territorio.
          La decide e la pubblica la Protezione civile, non questo sito.
        </li>
        <li>
          <strong>Campanello</strong>: sono gli avvisi calcolati <em>da questo sito</em> sulle misure delle stazioni e degli
          idrometri, in base alle soglie descritte qui sotto. Sono un supporto informativo e non sostituiscono l'allerta ufficiale.
        </li>
      </ul>
    </Section>

    <Section title="Allerta meteo ufficiale: da dove arriva">
      <p>
        Il sistema di allerta della Provincia autonoma di Trento è gestito dalla Protezione civile provinciale, con il supporto
        di MeteoTrentino. Gli avvisi e i bollettini sono pubblicati su{' '}
        <ExternalLink href="https://www.meteotrentino.it/contatti-e-informazioni/sistema-di-allerta-provinciale/">
          meteotrentino.it
        </ExternalLink>{' '}
        e sul portale degli{' '}
        <ExternalLink href="https://avvisi.protezionecivile.tn.it/">avvisi della Protezione civile</ExternalLink>.
      </p>
      <p>I livelli seguono la scala nazionale, dal più basso al più alto:</p>
      <ul className="space-y-2">
        <li className="flex items-start gap-2">
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-green-500" />
          <span><strong>Verde</strong>: nessuna allerta, condizioni ordinarie.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-yellow-500" />
          <span><strong>Gialla - ordinaria</strong>: possibili fenomeni localizzati; serve attenzione, soprattutto in montagna e vicino ai corsi d'acqua.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-orange-500" />
          <span><strong>Arancione - moderata</strong>: fenomeni più diffusi e intensi, con possibili danni e disagi.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" />
          <span><strong>Rossa - elevata</strong>: fenomeni intensi e diffusi, con rischio elevato per persone e cose.</span>
        </li>
      </ul>
      <p>
        Il badge "Allerta" in alto legge in automatico la pagina del sistema di allerta provinciale di MeteoTrentino, ogni
        pochi minuti. Se non c'è nessuna allerta in corso mostra "Nessuna allerta" (passando il mouse vedi l'ultima
        allerta dell'archivio); se c'è, diventa giallo, arancione o rosso e, cliccandolo, mostra il testo e il PDF ufficiale.
        Se la pagina non è raggiungibile compare "Allerta non disponibile": in quel caso controlla direttamente il sito ufficiale.
      </p>
      <p className="rounded-md border border-yellow-500/40 bg-yellow-500/10 p-3 text-xs">
        <strong>Nota:</strong> il sito riporta quanto pubblicato da MeteoTrentino, con qualche minuto di ritardo possibile.
        Per decisioni che riguardano la sicurezza fa fede sempre il bollettino ufficiale.
      </p>
    </Section>

    <Section title="Soglie del vento">
      <p>
        Il sito confronta la velocità del vento con la scala Beaufort, la stessa della scheda del vento. Un avviso compare
        quando la <strong>velocità attuale</strong> oppure la <strong>raffica massima di oggi</strong> rientra in una di queste fasce:
      </p>
      <div className="overflow-hidden rounded-md border">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-semibold">Fascia</th>
              <th className="px-3 py-2 font-semibold">Velocità</th>
              <th className="px-3 py-2 font-semibold">Livello</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {WIND_THRESHOLDS.map((t) => (
              <tr key={t.label}>
                <td className="px-3 py-2 font-medium">{t.label}</td>
                <td className="px-3 py-2 font-mono">
                  {Number.isFinite(t.maxSpeed) ? `${t.minSpeed} - ${t.maxSpeed} km/h` : `da ${t.minSpeed} km/h`}
                </td>
                <td className="px-3 py-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${SEVERITY_LABEL[t.severity].dot}`} />
                    {SEVERITY_LABEL[t.severity].name}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Un avviso è <strong>in corso</strong> se riguarda il vento attuale o una raffica degli ultimi 30 minuti: è quello che
        compare nella barra colorata in cima alla pagina. Le raffiche più vecchie restano nel campanello con l'etichetta
        "passato" e l'orario in cui sono avvenute.
      </p>
    </Section>

    <Section title="Livello dei torrenti">
      <p>
        Per ogni idrometro si confrontano le ultime due misure (circa 30 minuti) con la media delle due ore precedenti. Se il
        livello è salito rispetto a quella media, parte un avviso:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>da +30%</strong>: livello in aumento (giallo)</li>
        <li><strong>da +60%</strong>: aumento marcato (arancione)</li>
        <li><strong>da +100%</strong>: il livello è almeno raddoppiato (rosso)</li>
      </ul>
      <p>
        Servono almeno cinque misure, altrimenti l'avviso non viene calcolato. I torrenti di montagna con livelli
        molto bassi possono dare percentuali alte anche per piccole variazioni: guarda sempre anche il valore in metri.
      </p>
    </Section>

    <Section title="Briefing e Visualizzazione Monitor">
      <p>
        La vista <strong>Briefing</strong> riassume in una sola pagina, senza scorrere, i dati di una scelta a piacere:
        il riepilogo generale di San Martino, una <strong>località</strong> (Altopiano delle Pale, San Martino paese, Impianti Ces,
        Passo Rolle, con la media dei dati delle loro centraline) o una <strong>singola centralina</strong>. La previsione a 12 ore
        è sempre per il luogo scelto e, se c'è una webcam, occupa lo spazio di due blocchi.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Genera ora</strong> aggiorna i dati; <strong>Storia</strong> crea l'immagine 1080×1920 da condividere sui social.</li>
        <li><strong>Monitor</strong> passa a schermo intero con una pagina pulita (logo, luogo, ora): adatta a un bancone, una TV o come salvaschermo. Si esce con la X che compare muovendo il mouse o toccando lo schermo, o con Esc. Lo schermo resta acceso finché è aperto, se il dispositivo lo permette.</li>
        <li>Per una TV o un totem si può aprire il sito direttamente in Monitor aggiungendo <code>?monitor=</code> e il nome: per esempio <code>?monitor=sanmartino</code>, <code>?monitor=pale</code>, <code>?monitor=ces</code>, <code>?monitor=rolle</code> o il nome di una centralina, come <code>?monitor=passorolle</code>.</li>
      </ul>
      <p className="text-xs text-muted-foreground">
        Le tessere mostrano i dati disponibili per quella centralina: se un sensore manca (per esempio la pioggia o la pressione) al suo posto compare un altro dato.
      </p>
    </Section>

    <Section title="Profilo Protezione civile: eventi estremi">
      <p>
        Scegliendo il profilo <strong>Protezione civile</strong> compare in cima la scheda «Eventi estremi», pensata per
        precipitazioni intense (pioggia e neve) e vento. Riunisce in un colpo d'occhio:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>l'<strong>allerta ufficiale</strong> in corso e il numero di avvisi calcolati dal sito;</li>
        <li>la <strong>previsione delle prossime 24 ore</strong> per San Martino e Passo Rolle: precipitazione totale e massima oraria, neve e raffica più forte, con l'ora in cui sono previste;</li>
        <li>la <strong>pioggia misurata</strong> dalle stazioni (intensità, ultime 3 ore, totale di oggi), le prime cinque;</li>
        <li>la <strong>neve fresca</strong> dei campi neve negli ultimi rilievi;</li>
        <li>le stazioni con le <strong>raffiche più forti</strong> di oggi. Toccando una stazione si apre il suo dettaglio.</li>
      </ul>
      <p>
        I livelli usano gli stessi colori degli avvisi (giallo, arancione, rosso) con queste soglie. Sono <strong>indicative e
        scelte da questo sito</strong>: non coincidono con le soglie ufficiali di allerta, che dipendono da zona e bacino.
      </p>
      <div className="overflow-hidden rounded-md border">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr><th className="px-3 py-2 font-semibold">Grandezza</th><th className="px-3 py-2 font-semibold">Attenzione</th><th className="px-3 py-2 font-semibold">Alta</th><th className="px-3 py-2 font-semibold">Critica</th></tr>
          </thead>
          <tbody className="divide-y font-mono">
            <tr><td className="px-3 py-2 font-sans font-medium">Intensità della pioggia</td><td className="px-3 py-2">{RAIN_INTENSITY.warning} mm/h</td><td className="px-3 py-2">{RAIN_INTENSITY.high} mm/h</td><td className="px-3 py-2">{RAIN_INTENSITY.critical} mm/h</td></tr>
            <tr><td className="px-3 py-2 font-sans font-medium">Pioggia in 3 ore</td><td className="px-3 py-2">{RAIN_3H.warning} mm</td><td className="px-3 py-2">{RAIN_3H.high} mm</td><td className="px-3 py-2">{RAIN_3H.critical} mm</td></tr>
            <tr><td className="px-3 py-2 font-sans font-medium">Pioggia in 24 ore</td><td className="px-3 py-2">{RAIN_DAY.warning} mm</td><td className="px-3 py-2">{RAIN_DAY.high} mm</td><td className="px-3 py-2">{RAIN_DAY.critical} mm</td></tr>
            <tr><td className="px-3 py-2 font-sans font-medium">Neve fresca in 24 ore</td><td className="px-3 py-2">{SNOW_FRESH.warning} cm</td><td className="px-3 py-2">{SNOW_FRESH.high} cm</td><td className="px-3 py-2">{SNOW_FRESH.critical} cm</td></tr>
            <tr><td className="px-3 py-2 font-sans font-medium">Vento e raffiche</td><td className="px-3 py-2" colSpan={3}>stesse fasce della tabella del vento sopra</td></tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        La pioggia in montagna d'inverno può essere sottostimata dai pluviometri (neve, gelo). La previsione è un
        modello (Open-Meteo): indica l'ordine di grandezza e l'orario probabile, non una misura.
      </p>
    </Section>

    <Section title="Innevamento: come leggere i dati">
      <p>
        La scheda <strong>Innevamento programmato</strong> (profilo Piste) usa il <strong>bulbo umido</strong>, non la sola
        temperatura. È la temperatura che combina aria e umidità: più l'aria è secca, più si può produrre neve anche vicino
        o sopra lo zero; più è umida, più deve fare freddo. Alcune cose utili:
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Soglie usate</strong>: ottimo fino a {m(DEFAULT_THRESHOLDS.optimal)} °C, buono fino a {m(DEFAULT_THRESHOLDS.good)} °C, al limite
          fino a {m(DEFAULT_THRESHOLDS.limit)} °C, oltre non si produce. Il limite di {m(DEFAULT_THRESHOLDS.limit)} °C è quello da cui partono i
          generatori TechnoAlpin e coincide con quanto indicato da MeteoSvizzera. Si possono cambiare dal pulsante «Soglie», e restano salvate sul tuo dispositivo.
        </li>
        <li><strong>Valore calcolato o misurato</strong>: se la stazione non lo fornisce, il bulbo umido si calcola da temperatura, umidità e pressione (o quota). Il calcolo è in linea coi valori di riferimento entro circa 0,3 °C.</li>
        <li><strong>Finestre a 72 ore</strong>: la previsione di Open-Meteo viene trasformata in bulbo umido ora per ora alla quota di ogni stazione e mostra i periodi continui in cui si può produrre. L'incertezza cresce con le ore: conta sempre quello che misurano le stazioni adesso.</li>
        <li><strong>Esempio</strong>: −4 °C con umidità 85% equivale a circa −4,8 °C di bulbo umido; +3 °C con umidità 20% a circa −2,4 °C. Per questo i cannoni possono lavorare anche con l'aria sopra lo zero.</li>
        <li><strong>Resa</strong>: da 1 m³ d'acqua si ottengono circa 2,4 m³ di neve; per 50 cm servono poco più di 200 litri per m². L'acqua dovrebbe essere di poco sopra lo zero.</li>
        <li><strong>Autunni miti</strong>: con masse d'aria umide e fronti caldi il bulbo umido resta alto anche in quota, e la produzione si ferma anche se l'aria sembra abbastanza fredda.</li>
      </ul>
      <p className="text-xs text-muted-foreground">
        Sono valori generali: ogni impianto ha i suoi limiti. Le domande frequenti nella scheda spiegano i termini; le fonti
        di riferimento sono elencate in About.
      </p>
    </Section>

    <Section title="Quando una stazione non genera avvisi">
      <p>
        Le stazioni senza dati, ferme o non raggiungibili non producono mai avvisi: il sito non usa valori inventati o
        segnaposto. Se una stazione mostra "Nessun dato disponibile", i suoi numeri non contano nel campanello.
      </p>
    </Section>

    <Section title="Aggiornamento dei dati e tasto Aggiorna">
      <p>
        I dati delle stazioni vengono raccolti dal server da tutte le fonti (una dopo l'altra) e conservati per qualche minuto,
        così il sito risponde subito. Se la copia è vecchia, il sito chiede da solo una nuova raccolta e rilegge i dati quando è finita.
      </p>
      <p>
        Il tasto <strong>Aggiorna</strong> (le due frecce nell'intestazione) fa ripartire la raccolta a mano, anche se la copia è recente:
        le frecce girano finché tutti i dati non sono stati raccolti. Si può usare quando i valori sembrano fermi. Sono accettate al massimo una raccolta ogni 20 secondi.
      </p>
      <p className="text-xs text-muted-foreground">
        {secs != null
          ? <>Tempo impiegato dall'ultima raccolta completa: <strong>{String(secs).replace('.', ',')} secondi</strong>.</>
          : 'Il tempo dell\'ultima raccolta comparirà qui dopo il prossimo aggiornamento.'}
      </p>
    </Section>

    <Section title="Notifiche">
      <p>
        Dal campanello puoi attivare le notifiche del browser: ricevi un avviso quando ne compare uno nuovo (vento o
        torrente), senza ripetizioni per lo stesso evento nelle tre ore successive.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>I dati si aggiornano ogni 5 minuti: le notifiche arrivano solo mentre l'app è aperta, anche in secondo piano.</li>
        <li>Se chiudi del tutto l'app o il browser, non ne arrivano.</li>
        <li>Su iPhone funzionano solo dopo aver aggiunto il sito alla schermata Home e aperto l'app da lì.</li>
        <li>Per disattivarle basta spegnere l'interruttore nel campanello.</li>
      </ul>
    </Section>

    <p className="border-t pt-4 text-xs text-muted-foreground">
      Smart Weather Monitor è un supporto informativo per chi vive e frequenta il territorio. Non sostituisce i bollettini
      ufficiali e non va usato come unica fonte per decisioni di sicurezza.
    </p>
  </InfoPageLayout>
  );
};

export default Info;
