import { useState } from 'react';
import { ChevronDown, ExternalLink, Snowflake } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const LINKS = [
  { href: 'https://doline.meteotriveneto.it/pale/', label: 'Pale di San Martino: tutti i siti freddi' },
  { href: 'https://doline.meteotriveneto.it/monitoraggiofradusta/', label: 'Monitoraggio di Busa Fradusta' },
];

/** Riquadro divulgativo sulle doline delle Pale di San Martino (stazioni Fradusta e Rosetta). */
export function DolinaInfoCard() {
  const [open, setOpen] = useState(false);

  return (
    <Card className="border-l-4 border-l-info bg-info/5">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Snowflake className="h-4 w-4 text-info" />
          Le doline più fredde d'Italia
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm leading-relaxed">
        <p>
          Sull'altopiano delle Pale di San Martino ci sono conche carsiche chiuse, le <strong>doline</strong> (da queste
          parti <em>buse</em>), a circa 2500-2650 m. Nelle notti serene e senza vento qui si misurano temperature molto
          più basse che nelle zone vicine alla stessa quota.
        </p>
        <p className="rounded-lg bg-background/70 p-3">
          <span className="font-semibold">Record italiano:</span> −50,6 °C il 7 gennaio 2022 a Busa Riviera (2634 m).
          Il primato precedente era −49,6 °C, a Busa Fradusta Nord il 10 febbraio 2013.
        </p>

        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger asChild>
            <button className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              Perché fa così freddo
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 pt-2 text-[13px] text-muted-foreground">
            <p>
              Di notte, con il cielo sereno, il suolo si raffredda perché perde calore verso lo spazio. L'aria a contatto
              con la neve diventa fredda e più pesante: scivola lungo i versanti e si accumula sul fondo della conca, come
              acqua in una ciotola. Si forma un «lago d'aria fredda» con un'inversione termica: il fondo è molto più freddo
              del pendio e della sella sopra di lui.
            </p>
            <p>
              Se c'è vento, l'aria si rimescola e l'effetto sparisce. Quando il lago si riempie, l'aria fredda può uscire
              dalla conca attraverso la sella più bassa del bordo, detta «di outflow». Per questo alla Busa Fradusta ci sono
              sensori sul fondo, sul pendio e sulla sella: confrontandoli si vede l'inversione.
            </p>
            <p>
              Le misure fanno parte di un progetto di monitoraggio di ODV MeteoTriveneto con ARPAV Centro Valanghe,
              CNR-ISAC e Parco Paneveggio Pale di San Martino. In caso di perdita di collegamento i sensori ripetono
              l'ultimo dato, quindi i minimi possono essere anche più bassi di quelli registrati.
            </p>
          </CollapsibleContent>
        </Collapsible>

        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              {l.label}<ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
