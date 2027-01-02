# Strumenti

- `index.template.html` è la sorgente della home: `index.html` si genera con
  `node costruisci.mjs`, che inserisce la mappa del Consiglio scientifico
  (SVG statico, proiezione conica conforme, dati Natural Earth via world-atlas).
  Per rigenerare: `cd strumenti && npm i --no-save d3-geo@3 topojson-client@3 world-atlas@2 && node costruisci.mjs`.
  Per cambiare i testi della home si modifica il template, poi si rigenera.
- Librerie in `vendor/` (servite dal sito, nessun CDN esterno):
  GSAP 3.13.0 + ScrollTrigger (licenza standard gratuita GreenSock, uso commerciale consentito),
  Lenis 1.3.4 (MIT).
- `digest.py` aggiorna la pagina `/digest` (`digest.html`) con l'ultima puntata di Human Daily presa da human-daily.netlify.app:
  `controlla` dice se ce n'è una nuova, `pubblica` scrive pagina e dati (`digest-dati/ultima.json`), `rifai` riscrive solo la pagina
  (dopo una modifica alla grafica o al colophon, da cui prende intestazione e piè di pagina). La copertina è fissa
  (`digest-foto/copertina.webp`). `digest.html` non si modifica a mano. La pagina è `noindex` e non è nei menu.
- `.github/workflows/human-daily.yml` lancia `pubblica` ogni mattina su `main`. GitHub esegue le azioni a orario solo dal ramo
  predefinito del repository: deve essere `main`.
