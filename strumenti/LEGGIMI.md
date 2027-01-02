# Strumenti

- `index.template.html` è la sorgente della home: `index.html` si genera con
  `node costruisci.mjs`, che inserisce la mappa del Consiglio scientifico
  (SVG statico, proiezione conica conforme, dati Natural Earth via world-atlas).
  Per rigenerare: `cd strumenti && npm i --no-save d3-geo@3 topojson-client@3 world-atlas@2 && node costruisci.mjs`.
  Per cambiare i testi della home si modifica il template, poi si rigenera.
- Librerie in `vendor/` (servite dal sito, nessun CDN esterno):
  GSAP 3.13.0 + ScrollTrigger (licenza standard gratuita GreenSock, uso commerciale consentito),
  Lenis 1.3.4 (MIT).
- `digest.py` genera `/digest` (`digest.html`, elenco delle puntate di Human Daily) e una pagina per puntata (`digest/DATA.html`), con i
  testi presi da human-daily.netlify.app. `controlla` dice se ce n'è una nuova, `pubblica FOTO "alt it" "alt en" [DATA]` la aggiunge,
  `rifai` riscrive solo le pagine (dopo una modifica alla grafica o al colophon, da cui prendono intestazione e piè di pagina).
  I dati sono in `digest-dati/`, le foto in `digest-foto/`. Le pagine generate non si modificano a mano; sono `noindex` e fuori dai menu.
