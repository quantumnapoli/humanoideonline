#!/usr/bin/env python3
"""Aggiorna la pagina /digest con l'ultima puntata di Human Daily.

  python3 strumenti/digest.py controlla            # dice se c'è una puntata nuova (exit 0 = sì, 3 = no)
  python3 strumenti/digest.py pubblica FOTO "alt it" "alt en"   # scarica i testi, converte la foto dell'articolo, scrive digest.html
  python3 strumenti/digest.py rifai                # riscrive solo la pagina (dopo una modifica alla grafica)

La copertina del podcast è fissa (digest-foto/copertina.webp); l'articolo ha una foto nuova ogni giorno (digest-foto/DATA.webp).

Fonte: https://human-daily.netlify.app/ (articolo, trascrizione e MP3 in italiano e in inglese).
Il testo arriva da fuori: si tengono solo testo, titoli e link https, tutto il resto si scarta.
"""
import html, json, os, re, sys, urllib.request
from html.parser import HTMLParser

FONTE = "https://human-daily.netlify.app/"
QUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATI = os.path.join(QUI, "digest-dati", "ultima.json")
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


def leggi():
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
    return {"data": completi[-1], **giorni[completi[-1]]}


def attuale():
    try: return json.load(open(DATI, encoding="utf-8"))["data"]
    except FileNotFoundError: return ""


E_ = html.escape
T = {"it": {"occh": "Human Daily – il podcast di Humanoide", "ascolta": "Ascolta la puntata", "con": "Con Ada e Alan, voci generate con l’AI", "fonti": "Fonti", "tr": "Trascrizione completa", "scarica": "Scarica l’MP3",
            "disc": "Podcast e articolo sono realizzati con l’intelligenza artificiale. I personaggi in copertina sono immaginari.", "min": "minuti", "foto": "Immagine creata con l’intelligenza artificiale"},
     "en": {"occh": "Human Daily – the Humanoide podcast", "ascolta": "Listen to the episode", "con": "With Ada and Alan, AI-generated voices", "fonti": "Sources", "tr": "Full transcript", "scarica": "Download the MP3",
            "disc": "Podcast and article are produced with artificial intelligence. The cover characters are fictional.", "min": "minutes", "foto": "Image created with artificial intelligence"}}


def blocco(l, d, n):
    t, e = T[l], d[l]; a, m, g = d["data"].split("-")
    giorno = f"{int(g)} {MESI['it'][int(m)-1]} {a}" if l == "it" else f"{MESI['en'][int(m)-1]} {int(g)}, {a}"
    corpo = "".join(f"<h2>{E_(b['testo'])}</h2>" if b["tipo"] == "h" else f"<p>{E_(b['testo'])}</p>" for b in e["corpo"])
    fonti = "".join(f'<li><a href="{E_(f["url"])}" target="_blank" rel="noopener">{E_(f["testo"])}</a></li>' for f in e["fonti"])
    tr = "".join(f'<p>{"<b>"+E_(b["voce"])+"</b> " if b["voce"] else ""}{E_(b["testo"])}</p>' for b in e["trascrizione"])
    return f'''
  <div lang="{l}">
    <section class="hd-hero">
      <div class="wrap hd-griglia">
        <div>
          <p class="occhiello">{t["occh"]}</p>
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
      </article>
    </section>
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
@media (max-width:860px){.hd-griglia{grid-template-columns:1fr}.hd-cop{order:-1;max-width:440px;margin:0 auto}.hd-foto{margin-left:0;margin-right:0}}
'''


def pagina(d):
    """Usa intestazione, menu e piè di pagina del colophon, così restano uguali al resto della rivista."""
    c = open(os.path.join(QUI, "colophon.html"), encoding="utf-8").read()
    testa, resto = c.split('<main id="contenuto">', 1); piede = resto.split("</main>", 1)[1]
    ti, te = (f"{d[l]['titolo']} – Human Daily" for l in ("it", "en")); u = "https://humanoideonline.com/"
    testa = re.sub(r'data-titolo-it="[^"]*" data-titolo-en="[^"]*"', lambda _: f'data-titolo-it="{E_(ti)}" data-titolo-en="{E_(te)}"', testa)
    testa = re.sub(r"<title>.*?</title>", lambda _: f"<title>{E_(ti)}</title>", testa)
    for k, v in {"name=\"description\"": d["it"]["sommario"], "name=\"robots\"": "noindex, nofollow", "property=\"og:title\"": d["it"]["titolo"], "property=\"og:description\"": d["it"]["sommario"],
                 "property=\"og:url\"": u + "digest", "property=\"og:type\"": "article", "property=\"og:image\"": u + d["foto"]}.items():
        testa, n = re.subn(rf'<meta {k} content="[^"]*">', lambda _: f'<meta {k} content="{E_(v)}">', testa)
        assert n == 1, k
    testa = re.sub(r'<link rel="canonical"[^>]*>', f'<link rel="canonical" href="{u}digest">', testa)
    testa = testa.replace("<meta charset=\"utf-8\">", "<meta charset=\"utf-8\">\n<base href=\"/\">", 1).replace('href="#contenuto"', 'href="/digest#contenuto"')
    testa = testa.replace("</head>", f"<style>{CSS}</style>\n</head>", 1)
    return testa + '<main id="contenuto">' + blocco("it", d, 0) + blocco("en", d, 1) + "\n</main>" + piede


def main():
    if sys.argv[1:2] == ["controlla"]:
        d = leggi(); nuova = d["data"] > attuale()
        print(json.dumps({"nuova": nuova, "data": d["data"], "online": attuale(), "titolo": d["it"]["titolo"], "sommario": d["it"]["sommario"]}, ensure_ascii=False, indent=1)); sys.exit(0 if nuova else 3)
    if sys.argv[1:2] == ["rifai"]:
        d = json.load(open(DATI, encoding="utf-8"))
    elif sys.argv[1:2] == ["pubblica"] and len(sys.argv) == 5:
        from PIL import Image, ImageOps
        d = leggi(); d["foto"] = f"digest-foto/{d['data']}.webp"; d["alt_it"], d["alt_en"] = sys.argv[3:5]
        ImageOps.fit(Image.open(sys.argv[2]).convert("RGB"), (1600, 900)).save(os.path.join(QUI, d["foto"]), quality=80)
        json.dump(d, open(DATI, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    else: raise SystemExit(__doc__)
    open(os.path.join(QUI, "digest.html"), "w", encoding="utf-8").write(pagina(d)); print("scritto digest.html", d["data"])


main()
