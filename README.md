# Babbo Segreto

Applicazione web per organizzare un Secret Santa: crea un evento, invita
i partecipanti e assegna a ciascuno una persona a cui fare un regalo.

## Funzionalità

-   Creazione e gestione degli eventi.
-   Iscrizione dei partecipanti tramite codice o link d'invito.
-   Estrazione casuale degli abbinamenti.
-   Possibilità di impostare esclusioni.
-   Consultazione del proprio abbinamento tramite PIN personale.
-   Gestione dell'evento da parte dell'organizzatore.

## Requisiti

-   Node.js e npm
-   Git

## Installazione

Clona il repository e accedi alla cartella del progetto.

Installa le dipendenze:

``` bash
npm install
```

Crea il file `.env` partendo dall'eventuale `.env.example` e inserisci
le impostazioni richieste dal progetto, ad esempio quelle del server e
del servizio email.

Avvia l'applicazione in modalità sviluppo:

``` bash
npm run dev
```

## Build

Per generare la versione di produzione:

``` bash
npm run build
```

Per l'avvio in produzione, usa il comando previsto dagli script del
progetto (`package.json`) e configura le variabili d'ambiente
necessarie.


