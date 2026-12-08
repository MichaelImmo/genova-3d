# Dati della scena

La scena utilizza i dati di [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), disponibili con la [licenza ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `genoa.js` è la copia trasformata dei dati cartografici. Include le sagome degli edifici, i tracciati dei percorsi, le piazze, gli alberi mappati e la linea di costa. Gli identificativi OSM accompagnano gli edifici, le vie e le aree.

Le coordinate sono espresse in metri rispetto a 8,92860° E, 44,40912° N. L'asse X cresce verso est, l'asse Z verso sud. Le altezze esplicite vengono conservate se mappate. Dove è disponibile solo il numero di piani, l’altezza è stimata a 3,2 metri per piano. Il valore `0` segnala un'altezza mancante. Le larghezze delle strade senza una misura esplicita sono stimate in base al tipo di strada. Materiali, dettagli delle facciate e rilievo non si ricavano da queste sagome.

Per rigenerare i dati da un nuovo estratto:

```sh
curl -fL 'https://api.openstreetmap.org/api/0.6/map?bbox=8.9235,44.4040,8.9342,44.4137' -o genoa.osm
python3 data/build-map.py genoa.osm data/genoa.js
```

Il generatore controlla che la passeggiata suggerita parta dalla Calata Falcone e Borsellino, termini dentro Piazza Banchi e non attraversi sagome di edifici a livello della strada.

## Mappa e voce guida

`guide.js` disegna la minimappa e la mappa grande partendo da `genoa.js`: atlante statico in una tela fuori schermo (scala 1,5 px/m), poi ritaglio ruotato sulla posizione del giocatore. Non usa tessere esterne, quindi funziona anche senza rete.

Le sei tappe (posizione, testo scritto e domanda del quiz) sono nell'array `stops` di `guide.js`. I testi parlati stanno in `tools/voice-lines.json` e vengono letti da `tools/make-voice.sh`, che usa la voce italiana del sistema (`Alice`) e normalizza ogni traccia a -16 LUFS:

```sh
bash tools/make-voice.sh            # voce Alice, 168 parole al minuto
bash tools/make-voice.sh Flo 165    # un'altra voce di sistema
```

Le tracce finiscono in `audio/*.m4a`. I due testi non sono identici: quello scritto usa le cifre, quello parlato le scrive a lettere perché il sintetizzatore le pronunci correttamente.
