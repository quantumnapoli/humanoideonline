#!/usr/bin/env python3
"""Genera /digest: l'elenco delle puntate di Human Daily e una pagina per ogni puntata (/digest/AAAA-MM-GG).

  python3 strumenti/digest.py controlla            # dice se c'è una puntata nuova (exit 0 = sì, 3 = no)
  python3 strumenti/digest.py pubblica FOTO "alt it" "alt en" [AAAA-MM-GG]   # aggiunge una puntata (senza data: l'ultima) e rifà le pagine
  python3 strumenti/digest.py rifai                # riscrive solo le pagine (dopo una modifica alla grafica)

La copertina del podcast è fissa (digest-foto/copertina.webp); ogni articolo ha la sua foto (digest-foto/DATA.webp).
I dati stanno in digest-dati/DATA.json; digest-dati/ultima.json è la copia dell'ultima (da lì il database prende la foto).
Fonte: https://human-daily.netlify.app/ (articolo, trascrizione e MP3 in italiano e in inglese).
Il testo arriva da fuori: si tengono solo testo, titoli e link https, tutto il resto si scarta.
"""
import glob, html, json, os, re, sys, urllib.request
from html.parser import HTMLParser

FONTE = "https://human-daily.netlify.app/"
QUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARTELLA = os.path.join(QUI, "digest-dati")
COPERTINA = {"file": "digest-foto/copertina.webp", "it": "Copertina di Human Daily: Ada e Alan, due teste di robot umanoidi, una con le cuffie",
             "en": "Human Daily cover: Ada and Alan, two humanoid robot heads, one wearing headphones"}
MESI = {"it": "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split(),
        "en": "January February March April May June July August September October November December".split()}


class Lettore(HTMLParser):
    """Trasforma la pagina in puntate: blocchi ('h'|'p', [(testo, link|None)])."""
    def __init__(s):
        super().__init__(); s.ep = []; s.cur = None; s.dove = None; s.pezzi = None; s.link = None
    def handle_starttag(s, t, a):
        a = dict(a); c = a.get("class", "")
        if t == "article" and "ep" in c.split():
            s.cur = {"lang": a.get("data-lang"), "meta": "", "titolo_audio": "", "audio": None, "sezioni": []}; s.ep.append(s.cur)
        if not s.cur: return
        if t == "div" and c == "meta": s.dove = "meta"
        elif t == "h2": s.dove = "titolo_audio"
        elif t == "audio": s.cur["audio"] = a.get("src")
        elif t == "details": s.cur["sezioni"].append([])
        elif t in ("h3", "p") and s.cur["sezioni"]: s.pezzi = []; s.cur["sezioni"][-1].append(("h" if t == "h3" else "p", s.pezzi))
        elif t == "a" and s.pezzi is not None: s.link = a.get("href") if (a.get("href") or "").startswith("https://") else None
    def handle_endtag(s, t):
        if t == "article": s.cur = None
        elif t in ("div", "h2"): s.dove = None
        elif t in ("h3", "p"): s.pezzi = None
        elif t == "a": s.link = None
    def handle_data(s, d):
        if not s.cur: return
        if s.pezzi is not None: s.pezzi.append((d, s.link))
        elif s.dove: s.cur[s.dove] += d


def leggi(data=None):
    with urllib.request.urlopen(FONTE, timeout=40) as r: testo = r.read(5_000_000).decode("utf-8")
    p = Lettore(); p.feed(testo); giorni = {}
    for e in p.ep:
        m = re.match(r"\s*(\d{4}-\d\d-\d\d).*?(\d+:\d\d)\s*$", e["meta"], re.S)
        if not m or e["lang"] not in ("it", "en") or not re.fullmatch(r"[\w.-]+\.mp3", e["audio"] or "") or len(e["sezioni"]) < 2: continue
        piano = lambda b: "".join(x for x, _ in b).strip()
        art = [(k, b) for k, b in e["sezioni"][0] if piano(b)]
        titolo = piano(art.pop(0)[1]) if art and art[0][0] == "h" else e["titolo_audio"].strip()
        art = [(k, b) for k, b in art if not re.fullmatch(r"\*.*\*", piano(b), re.S)]   # riga "*Human Daily — data*"
        fonti, corpo, in_fonti = [], [], False
        for k, b in art:
            if k == "h": in_fonti = piano(b).lower() in ("fonti", "sources")
            if in_fonti: fonti += [{"testo": x.strip(), "url": u} for x, u in b if u]
            else: corpo.append({"tipo": k, "testo": piano(b)})
        sommario = corpo.pop(0)["testo"] if corpo and corpo[0]["tipo"] == "p" else ""
        battute = []
        for k, b in e["sezioni"][1]:
            t = piano(b); v = re.match(r"(Ada|Alan):\s*(.+)", t, re.S)
            if t: battute.append({"voce": v[1] if v else "", "testo": v[2] if v else t})
        giorni.setdefault(m[1], {})[e["lang"]] = {"titolo": titolo, "titolo_audio": e["titolo_audio"].strip(), "sommario": sommario, "corpo": corpo,
            "fonti": fonti, "trascrizione": battute, "audio": FONTE + e["audio"], "durata": m[2]}
    completi = [g for g in sorted(giorni) if {"it", "en"} <= set(giorni[g])]
    if not completi: raise SystemExit("Nessuna puntata completa (italiano + inglese, con articolo e trascrizione) sulla pagina sorgente.")
    data = data or completi[-1]
    if data not in completi: raise SystemExit(f"La puntata del {data} non c'è o non è completa. Complete: {', '.join(completi)}")
    return {"data": data, **giorni[data]}


def archivio():
    """Le puntate pubblicate, dalla più recente."""
    return [json.load(open(f, encoding="utf-8")) for f in sorted(glob.glob(os.path.join(CARTELLA, "2???-??-??.json")), reverse=True)]


def salva(nome, d): json.dump(d, open(os.path.join(CARTELLA, nome), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


E_ = html.escape
T = {"it": {"occh": "Human Daily – il podcast di Humanoide", "ascolta": "Ascolta la puntata", "con": "Con Ada e Alan, voci generate con l’AI", "fonti": "Fonti", "tr": "Trascrizione completa", "scarica": "Scarica l’MP3",
            "disc": "Podcast e articolo sono realizzati con l’intelligenza artificiale. I personaggi in copertina sono immaginari.", "min": "minuti", "foto": "Immagine creata con l’intelligenza artificiale",
            "tutte": "Tutte le puntate", "prec": "Puntata precedente", "succ": "Puntata successiva", "h1": "Gli umanoidi, ogni mattina", "leggi": "Ascolta e leggi", "nota": "Podcast, articoli e immagini sono realizzati con l’intelligenza artificiale.", "ultima": "L’ultima puntata", "altre": "Le puntate precedenti",
            "lead": "Ada e Alan raccontano le notizie del giorno sui robot umanoidi. Ogni puntata si ascolta in pochi minuti, oppure si legge: articolo, fonti e trascrizione."},
     "en": {"occh": "Human Daily – the Humanoide podcast", "ascolta": "Listen to the episode", "con": "With Ada and Alan, AI-generated voices", "fonti": "Sources", "tr": "Full transcript", "scarica": "Download the MP3",
            "disc": "Podcast and article are produced with artificial intelligence. The cover characters are fictional.", "min": "minutes", "foto": "Image created with artificial intelligence",
            "tutte": "All episodes", "prec": "Previous episode", "succ": "Next episode", "h1": "Humanoids, every morning", "leggi": "Listen and read", "nota": "Podcast, articles and images are produced with artificial intelligence.", "ultima": "Latest episode", "altre": "Previous episodes",
            "lead": "Ada and Alan cover the day’s news on humanoid robots. Each episode takes a few minutes to hear, or you can read it: article, sources and transcript."}}


def giorno_(l, d):
    a, m, g = d["data"].split("-")
    return f"{int(g)} {MESI['it'][int(m)-1]} {a}" if l == "it" else f"{MESI['en'][int(m)-1]} {int(g)}, {a}"


def blocco(l, d, prec, succ):
    t, e, giorno = T[l], d[l], giorno_(l, d)
    vicine = "".join(f'<a class="hd-vic" href="/digest/{x["data"]}"><span>{t[k]}</span><b>{E_(x[l]["titolo_audio"])}</b></a>' for k, x in (("prec", prec), ("succ", succ)) if x)
    corpo = "".join(f"<h2>{E_(b['testo'])}</h2>" if b["tipo"] == "h" else f"<p>{E_(b['testo'])}</p>" for b in e["corpo"])
    fonti = "".join(f'<li><a href="{E_(f["url"])}" target="_blank" rel="noopener">{E_(f["testo"])}</a></li>' for f in e["fonti"])
    tr = "".join(f'<p>{"<b>"+E_(b["voce"])+"</b> " if b["voce"] else ""}{E_(b["testo"])}</p>' for b in e["trascrizione"])
    return f'''
  <div lang="{l}">
    <section class="hd-hero">
      <div class="wrap hd-griglia">
        <div>
          <p class="hd-torna"><a href="/digest">← {t["tutte"]}</a></p>
          <h1>{E_(e["titolo"])}</h1>
          <p class="hd-data"><time datetime="{d["data"]}">{giorno}</time> · {e["durata"]} {t["min"]}</p>
          <audio controls preload="none" src="{E_(e["audio"])}" aria-label="{t["ascolta"]}: {E_(e["titolo_audio"])}"></audio>
          <p class="hd-con">{t["con"]}</p>
        </div>
        <img class="hd-cop" src="/{COPERTINA["file"]}" width="1400" height="1400" alt="{E_(COPERTINA[l])}"{' fetchpriority="high"' if l=="it" else ' loading="lazy"'}>
      </div>
    </section>
    <section class="carta hd-corpo">
      <article class="wrap-s hd-art">
        <figure class="hd-foto"><img src="/{d["foto"]}" width="1600" height="900" alt="{E_(d["alt_"+l])}" loading="lazy"><figcaption>{t["foto"]}</figcaption></figure>
        {f'<p class="hd-sommario">{E_(e["sommario"])}</p>' if e["sommario"] else ''}
        {corpo}
        <div class="hd-fonti"><h2>{t["fonti"]}</h2><ol>{fonti}</ol></div>
        <details class="hd-tr"><summary>{t["tr"]}</summary><div>{tr}</div></details>
        <p class="hd-disc">{t["disc"]} <a href="{E_(e["audio"])}" download>{t["scarica"]}</a></p>
        <nav class="hd-vicine" aria-label="{t["tutte"]}">{vicine}<a class="hd-vic hd-tutte" href="/digest"><b>{t["tutte"]}</b></a></nav>
      </article>
    </section>
  </div>'''



def scheda(l, d, grande=False):
    t, e = T[l], d[l]
    return f'''<li class="hd-sch{" hd-gra" if grande else ""}"><a href="/digest/{d["data"]}">
          <img src="/{d["foto"]}" width="1600" height="900" alt="" loading="lazy">
          <div><p class="hd-sd"><time datetime="{d["data"]}">{giorno_(l, d)}</time> · {e["durata"]} {t["min"]}</p>
          <h3>{E_(e["titolo"])}</h3>{f'<p class="hd-ss">{E_(e["sommario"])}</p><p class="hd-go">{t["leggi"]} →</p>' if grande else ""}</div></a></li>'''


def elenco(l, tutte):
    t = T[l]
    return f'''
  <div lang="{l}">
    <section class="hd-hero">
      <div class="wrap hd-griglia">
        <div><p class="occhiello">{t["occh"]}</p><h1 class="hd-h1">{t["h1"]}</h1><p class="lead">{t["lead"]}</p></div>
        <img class="hd-cop" src="/{COPERTINA["file"]}" width="1400" height="1400" alt="{E_(COPERTINA[l])}"{' fetchpriority="high"' if l=="it" else ' loading="lazy"'}>
      </div>
    </section>
    <section class="carta hd-corpo hd-lista"><div class="wrap">
      <h2>{t["ultima"]}</h2>
      <ul>{scheda(l, tutte[0], True)}</ul>
      {f'<h2>{t["altre"]}</h2><ul>{"".join(scheda(l, d) for d in tutte[1:])}</ul>' if tutte[1:] else ""}
      <p class="hd-nota">{t["nota"]}</p>
    </div></section>
  </div>'''

CSS = '''
.hd-hero{padding:calc(var(--testa-h) + clamp(36px,5vw,72px)) 0 clamp(48px,6vw,88px)}
.hd-griglia{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:clamp(32px,5vw,80px);align-items:center}
.hd-hero h1{font-size:clamp(34px,4.3vw,62px);line-height:1.05;letter-spacing:-.042em;margin:20px 0 18px;text-wrap:balance}
.hd-data{color:var(--muto);margin:0 0 26px;font-size:17px}.hd-hero audio{display:block;width:100%;color-scheme:dark}.hd-con{color:var(--muto);font-size:15px;margin:12px 0 0}
.hd-cop{width:100%;height:auto;display:block;border-radius:clamp(14px,2vw,24px);box-shadow:0 0 0 1px var(--linea)}
.hd-corpo{display:flow-root;padding:0 0 clamp(72px,10vw,128px)}
.hd-art{margin-top:clamp(36px,5vw,64px);max-width:720px}
.hd-foto{margin:0 calc(-1*clamp(0px,6vw,90px)) clamp(32px,4vw,52px)}.hd-foto img{width:100%;height:auto;display:block;border-radius:clamp(14px,2vw,24px)}.hd-foto figcaption{font-size:14px;color:var(--muto-c);margin-top:10px}
.hd-art p{font-size:clamp(17.5px,1.4vw,19px);line-height:1.68;color:#27324e;margin:0 0 1.15em}
.hd-art .hd-sommario{font-size:clamp(21px,2.1vw,26px);line-height:1.42;letter-spacing:-.015em;color:var(--navy);font-weight:500;margin-bottom:1.4em}
.hd-art h2{font-size:clamp(25px,2.8vw,34px);line-height:1.14;letter-spacing:-.03em;color:var(--navy);margin:1.7em 0 .6em;text-wrap:balance}
.hd-fonti{border-top:1px solid var(--linea-c);margin-top:56px}.hd-fonti h2{font-size:21px;margin:28px 0 12px}
.hd-fonti ol{margin:0;padding-left:1.3em;color:var(--muto-c)}.hd-fonti li{margin:0 0 9px;font-size:16px;line-height:1.45}.hd-fonti a{color:inherit;text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
.hd-tr{border-top:1px solid var(--linea-c);border-bottom:1px solid var(--linea-c);margin:36px 0 28px}
.hd-tr summary{cursor:pointer;padding:20px 0;font-weight:600;font-size:18px;color:var(--navy)}.hd-tr p{font-size:17px}.hd-tr b{color:var(--oro-s);margin-right:.35em}
.hd-art .hd-disc{font-size:15px;color:var(--muto-c);line-height:1.5}.hd-disc a{color:inherit}
.hd-torna{margin:0;font-size:16px}.hd-torna a{color:var(--oro-l);text-decoration:none}.hd-torna a:hover{text-decoration:underline;text-underline-offset:4px}
.hd-hero .hd-h1{font-size:clamp(44px,6.2vw,92px);line-height:1}.hd-hero .lead{margin:0}
.hd-vicine{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:48px}.hd-vic{display:block;border:1px solid var(--linea-c);border-radius:14px;padding:18px 20px;text-decoration:none;color:var(--navy);transition:background .2s}.hd-vic:hover{background:var(--carta-2)}
.hd-vic span{display:block;font-size:14px;color:var(--muto-c);margin-bottom:6px}.hd-vic b{font-weight:600;line-height:1.35;font-size:17px}.hd-tutte{grid-column:1/-1;text-align:center}
.hd-lista{padding-top:clamp(44px,6vw,80px)}.hd-lista h2{font-size:clamp(26px,3vw,38px);letter-spacing:-.035em;color:var(--navy);margin:0 0 24px}.hd-lista ul+h2{margin-top:clamp(52px,7vw,92px)}
.hd-lista ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(32px,4vw,56px) clamp(20px,2.6vw,36px)}
.hd-sch a{display:block;text-decoration:none;color:var(--navy)}.hd-sch img{width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;display:block;border-radius:clamp(12px,1.4vw,18px)}
.hd-sd{font-size:15px;color:var(--muto-c);margin:16px 0 8px}.hd-sch h3{font-size:clamp(19px,1.6vw,23px);line-height:1.25;letter-spacing:-.022em;margin:0;text-wrap:pretty}.hd-sch a:hover h3{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.hd-gra{grid-column:1/-1}.hd-gra a{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:clamp(24px,4vw,60px);align-items:center}.hd-gra h3{font-size:clamp(26px,3vw,42px);line-height:1.1;letter-spacing:-.035em}.hd-gra .hd-sd{margin-top:0}
.hd-ss{font-size:clamp(17px,1.35vw,19px);line-height:1.55;color:#27324e;margin:18px 0 0}.hd-go{font-weight:600;margin:20px 0 0;color:var(--oro-s)}
.hd-nota{font-size:15px;color:var(--muto-c);margin:clamp(48px,6vw,80px) 0 0}
@media (max-width:1000px){.hd-lista ul{grid-template-columns:1fr 1fr}}
@media (max-width:620px){.hd-lista ul,.hd-vicine{grid-template-columns:1fr}}
@media (max-width:860px){.hd-gra a{grid-template-columns:1fr;gap:0}.hd-gra .hd-sd{margin-top:16px}.hd-griglia{grid-template-columns:1fr}.hd-cop{order:-1;max-width:440px;margin:0 auto}.hd-foto{margin-left:0;margin-right:0}}
'''


def pagina(perc, tipo, titoli, descr, og, foto, corpo):
    """Usa intestazione, menu e piè di pagina del colophon, così restano uguali al resto della rivista."""
    c = open(os.path.join(QUI, "colophon.html"), encoding="utf-8").read()
    testa, resto = c.split('<main id="contenuto">', 1); piede = resto.split("</main>", 1)[1]
    ti, te = titoli; u = "https://humanoideonline.com/"
    testa = re.sub(r'data-titolo-it="[^"]*" data-titolo-en="[^"]*"', lambda _: f'data-titolo-it="{E_(ti)}" data-titolo-en="{E_(te)}"', testa)
    testa = re.sub(r"<title>.*?</title>", lambda _: f"<title>{E_(ti)}</title>", testa)
    for k, v in {"name=\"description\"": descr, "name=\"robots\"": "noindex, nofollow", "property=\"og:title\"": og, "property=\"og:description\"": descr,
                 "property=\"og:url\"": u + perc, "property=\"og:type\"": tipo, "property=\"og:image\"": u + foto}.items():
        testa, n = re.subn(rf'<meta {k} content="[^"]*">', lambda _: f'<meta {k} content="{E_(v)}">', testa)
        assert n == 1, k
    testa = re.sub(r'<link rel="canonical"[^>]*>', f'<link rel="canonical" href="{u}{perc}">', testa)
    testa = testa.replace("<meta charset=\"utf-8\">", "<meta charset=\"utf-8\">\n<base href=\"/\">", 1).replace('href="#contenuto"', f'href="/{perc}#contenuto"')
    testa = testa.replace("</head>", f"<style>{CSS}</style>\n</head>", 1)
    open(os.path.join(QUI, perc + ".html"), "w", encoding="utf-8").write(testa + '<main id="contenuto">' + corpo + "\n</main>" + piede)


def scrivi():
    tutte = archivio(); os.makedirs(os.path.join(QUI, "digest"), exist_ok=True)
    pagina("digest", "website", ("Human Daily, il podcast di Humanoide", "Human Daily, the Humanoide podcast"), T["it"]["lead"], "Human Daily, il podcast di Humanoide", COPERTINA["file"],
           elenco("it", tutte) + elenco("en", tutte))
    for i, d in enumerate(tutte):
        succ, prec = tutte[i - 1] if i else None, tutte[i + 1] if i + 1 < len(tutte) else None
        pagina(f"digest/{d['data']}", "article", [f"{d[l]['titolo']} – Human Daily" for l in ("it", "en")], d["it"]["sommario"], d["it"]["titolo"], d["foto"],
               blocco("it", d, prec, succ) + blocco("en", d, prec, succ))
    salva("ultima.json", tutte[0]); print(f"scritte {len(tutte)} puntate, ultima {tutte[0]['data']}")


def main():
    if sys.argv[1:2] == ["controlla"]:
        d, online = leggi(), (archivio() or [{"data": ""}])[0]["data"]; nuova = d["data"] > online
        print(json.dumps({"nuova": nuova, "data": d["data"], "online": online, "titolo": d["it"]["titolo"], "sommario": d["it"]["sommario"]}, ensure_ascii=False, indent=1)); sys.exit(0 if nuova else 3)
    if sys.argv[1:2] == ["pubblica"] and len(sys.argv) in (5, 6):
        from PIL import Image, ImageOps
        d = leggi(*sys.argv[5:]); d["foto"] = f"digest-foto/{d['data']}.webp"; d["alt_it"], d["alt_en"] = sys.argv[3:5]
        ImageOps.fit(Image.open(sys.argv[2]).convert("RGB"), (1600, 900)).save(os.path.join(QUI, d["foto"]), quality=80)
        salva(d["data"] + ".json", d)
    elif sys.argv[1:] != ["rifai"]: raise SystemExit(__doc__)
    scrivi()


main()
