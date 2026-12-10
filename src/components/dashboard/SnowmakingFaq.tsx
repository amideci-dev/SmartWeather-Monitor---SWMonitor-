import { HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { DEFAULT_THRESHOLDS } from '@/lib/snowmaking';

const fmt = (n: number) => String(n).replace('.', ',').replace('-', '−');

/** Domande frequenti su bulbo umido, soglie e produzione di neve (fonti: TechnoAlpin, MeteoSki, AINEVA, MeteoSvizzera). */
function SnowmakingFaqContent() {
  const t = DEFAULT_THRESHOLDS;
  return (
    <div className="space-y-1">
      <Accordion type="multiple" className="rounded-lg border px-3">
        <AccordionItem value="bulbo">
          <AccordionTrigger className="text-left text-sm">Cos'è il bulbo umido?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              È la temperatura che combina quella dell'aria con l'umidità relativa. Corrisponde a quanto si raffredda l'aria quando l'acqua evapora
              (come un termometro avvolto in un panno bagnato). È sempre uguale o più bassa di quella dell'aria, e coincide con essa solo quando l'umidità è al 100%.
            </p>
            <p>È il valore che decide se una goccia d'acqua nebulizzata riesce a ghiacciare prima di toccare terra.</p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="perche">
          <AccordionTrigger className="text-left text-sm">Perché non basta guardare la temperatura dell'aria?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              Più l'aria è umida, meno acqua riesce ad assorbire, e quindi serve più freddo perché le goccioline diventino cristalli. Con aria molto secca la neve
              si può fare anche vicino allo zero.
            </p>
            <p>
              Due esempi: a −4 °C con umidità all'85% il bulbo umido è circa −4,8 °C (si produce, con resa ridotta). A +3 °C con umidità al 20% è circa −2,4 °C
              a livello del mare, quindi i cannoni possono già lavorare con l'aria sopra lo zero.
            </p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="soglie">
          <AccordionTrigger className="text-left text-sm">Quali sono le soglie usate qui?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <ul className="list-disc space-y-1 pl-4">
              <li><strong>Ottimo</strong>, {fmt(t.optimal)} °C o meno: neve secca e densa, resa massima.</li>
              <li><strong>Buono</strong>, tra {fmt(t.optimal)} e {fmt(t.good)} °C: neve di qualità accettabile.</li>
              <li><strong>Al limite</strong>, tra {fmt(t.good)} e {fmt(t.limit)} °C: condizioni marginali, più acqua nella neve e consumo energetico alto.</li>
              <li><strong>No</strong>, sopra {fmt(t.limit)} °C: l'acqua non fa in tempo a solidificare.</li>
            </ul>
            <p>
              Il limite di {fmt(t.limit)} °C è quello da cui partono i generatori TechnoAlpin. Altre fonti indicano come marginale la fascia tra −2 e −3 °C,
              e con alcuni modelli (per esempio quelli a lancia) si produce meno a parità di temperatura. Sono valori indicativi: per i vostri cannoni valgono quelli del costruttore.
              Puoi cambiarli dal pulsante «Soglie».
            </p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="limite">
          <AccordionTrigger className="text-left text-sm">Perché proprio −2,5 °C di bulbo umido?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              È il valore sotto il quale la produzione diventa possibile secondo TechnoAlpin e anche secondo MeteoSvizzera. Traducendolo in temperatura dell'aria
              si ottiene una curva: più l'aria è secca, più la temperatura massima sale (con umidità bassa si può produrre anche sopra lo zero), più è umida,
              più deve scendere.
            </p>
            <p>
              Un aiuto in più: le goccioline congelate, evaporando, raffreddano l'aria intorno e favoriscono il processo. Per questo l'aria secca rende bene.
            </p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="autunno">
          <AccordionTrigger className="text-left text-sm">Perché in autunno mite non si riesce a produrre neanche in quota?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              Le masse d'aria marittime e umide, con fronti caldi in successione, tengono alto il bulbo umido anche quando la temperatura sembra accettabile.
              Nell'ottobre 2024 MeteoSvizzera ha osservato che, a parte pochi giorni, serviva salire oltre i 3.500 m per trovare condizioni utili.
            </p>
            <p>
              Una strategia studiata per ridurre il problema è la conservazione della neve: si copre in primavera quella accumulata e la si riusa in autunno per avviare le piste.
            </p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="acqua">
          <AccordionTrigger className="text-left text-sm">Che ruolo ha la temperatura dell'acqua?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              Conta molto: l'acqua dovrebbe essere di poco sopra il punto di congelamento. Una regola pratica dice che se la somma tra temperatura dell'acqua
              e bulbo umido è sotto 0 °C, l'acqua si trasforma probabilmente in neve. Questa pagina non conosce la temperatura dell'acqua dei vostri impianti.
            </p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="quantita">
          <AccordionTrigger className="text-left text-sm">Quanta acqua serve?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              Da 1 m³ di acqua si ottengono circa 2,4 m³ di neve. Per coprire 1 m² con 50 cm di neve servono poco più di 200 litri d'acqua. La densità della neve
              prodotta è circa 400-450 kg/m³.
            </p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="finestra">
          <AccordionTrigger className="text-left text-sm">Come si legge la finestra utile a 72 ore?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              Ogni quadratino è un'ora. Il colore è il livello previsto (ottimo, buono, al limite, no) e gli intervalli sotto la barra sono i periodi continui
              in cui si può produrre. Il bulbo umido è calcolato ogni ora da temperatura, umidità e pressione previste da Open-Meteo alla quota della stazione.
            </p>
            <p>
              È una previsione: l'incertezza cresce con le ore e un errore di 1-2 °C o di pochi punti di umidità sposta i confini tra una fascia e l'altra.
              Prima di accendere conta quello che misurano le stazioni adesso.
            </p>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="misurato">
          <AccordionTrigger className="text-left text-sm">Perché alcuni valori sono «misurati» e altri «calcolati»?</AccordionTrigger>
          <AccordionContent className="space-y-2 text-[13px] text-muted-foreground">
            <p>
              Se la stazione fornisce il bulbo umido, usiamo quello. Altrimenti lo calcoliamo da temperatura e umidità, con la pressione della stazione o,
              se manca, stimata dalla quota. Il calcolo coincide con i valori di riferimento entro circa 0,3 °C.
            </p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

/** Pulsante che apre le domande frequenti in un pannello flottante: non occupa spazio nella scheda. */
export function SnowmakingFaq() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full gap-2 text-xs sm:w-auto">
          <HelpCircle className="h-4 w-4" />
          Domande frequenti su bulbo umido e neve
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Bulbo umido e produzione di neve</DialogTitle>
          <DialogDescription className="text-xs">Termini, soglie e fatti principali.</DialogDescription>
        </DialogHeader>
        <SnowmakingFaqContent />
      </DialogContent>
    </Dialog>
  );
}
