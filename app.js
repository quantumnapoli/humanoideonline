/* =========================================================================
   Humanoide — comportamento della pagina
   Due strati:
   1. BASE: lingua, menu, intestazione, mappa, copertina. Funziona sempre.
   2. MOVIMENTO: GSAP + ScrollTrigger + Lenis. Parte solo se le librerie
      ci sono e chi legge non ha chiesto di ridurre il movimento.
   ========================================================================= */
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var lenis = null;
  var dopoLingua = [];
  var stretto = window.matchMedia('(max-width: 980px)');
  if (!fine) root.classList.add('tocco');

  /* ---------------------------------------------------------------- lingua */
  function titolo(l) { return root.getAttribute('data-titolo-' + l) || document.title; }
  var bottoni = $$('[data-lingua]');
  function lingua(l, salva) {
    root.lang = l;
    document.title = titolo(l);
    bottoni.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lingua') === l)); });
    $$('a[data-it]').forEach(function (a) { a.href = a.getAttribute('data-' + l); });
    if (salva) { try { localStorage.setItem('humanoide-lingua', l); } catch (e) {} }
    dopoLingua.forEach(function (f) { f(l); });
  }
  bottoni.forEach(function (b) { b.addEventListener('click', function () { lingua(b.getAttribute('data-lingua'), true); }); });
  var salvata = null;
  try { salvata = localStorage.getItem('humanoide-lingua'); } catch (e) {}
  lingua(salvata === 'en' ? 'en' : 'it', false);

  /* ---------------------------------------------------------------- scorrimento verso un'ancora */
  var testa = $('#testa');
  function vaiA(id) {
    var el = id === 'top' ? null : document.getElementById(id);
    if (id !== 'top' && !el) return false;
    if (lenis) {
      lenis.scrollTo(el || 0, { offset: el ? -(testa ? testa.offsetHeight : 0) + 1 : 0, duration: 1.4 });
    } else if (el) {
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    }
    // per chi usa la tastiera: il fuoco segue il salto
    var dove = el || $('#contenuto');
    if (dove) {
      if (!dove.hasAttribute('tabindex')) dove.setAttribute('tabindex', '-1');
      dove.focus({ preventScroll: true });
    }
    if (history.replaceState) history.replaceState(null, '', id === 'top' ? location.pathname : '#' + id);
    return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var id = a.getAttribute('href').slice(1);
    if (!id) return;
    if (menuAperto) chiudiMenu(false);
    if (vaiA(id)) e.preventDefault();
  });

  /* ---------------------------------------------------------------- menu su telefono */
  var menuBtn = $('#menu-btn'), menu = $('#menu-mob'), menuAperto = false;
  function apriMenu() {
    menuAperto = true;
    menu.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    root.classList.add('menu-aperto');
    if (testa) testa.classList.remove('via');
    if (lenis) lenis.stop();
    if (window.gsap && !reduce) gsap.from($$('nav a, .btn', menu), { y: 24, opacity: 0, duration: .6, stagger: .05, ease: 'expo.out' });
    var primo = $('a', menu); if (primo) primo.focus();
  }
  function chiudiMenu(restituisciFuoco) {
    menuAperto = false;
    menu.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    root.classList.remove('menu-aperto');
    if (lenis) lenis.start();
    if (restituisciFuoco) menuBtn.focus();
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () { menuAperto ? chiudiMenu(true) : apriMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menuAperto) chiudiMenu(true); });
    window.addEventListener('resize', function () { if (menuAperto && window.innerWidth > 1100) chiudiMenu(false); });
    // il fuoco resta dentro il menu aperto (tasto Tab)
    document.addEventListener('keydown', function (e) {
      if (!menuAperto || e.key !== 'Tab') return;
      var f = [menuBtn].concat($$('a, button', menu)); var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
  }

  /* ---------------------------------------------------------------- intestazione e barra di avanzamento */
  var barra = $('#avanza'), tick = false, ultimoY = window.scrollY;
  function aggiorna() {
    var y = window.scrollY, max = root.scrollHeight - window.innerHeight;
    if (testa) {
      testa.classList.toggle('sc', y > 24);
      // si nasconde scendendo, ricompare appena si risale
      if (!menuAperto) testa.classList.toggle('via', y > 480 && y > ultimoY + 2);
      if (y < ultimoY - 2) testa.classList.remove('via');
    }
    if (y < 160) $$('.nav a[aria-current]').forEach(function (n) { n.removeAttribute('aria-current'); });
    if (barra) barra.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
    ultimoY = y; tick = false;
  }
  window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(aggiorna); } }, { passive: true });
  // chi naviga con la tastiera deve sempre vedere l'intestazione
  if (testa) testa.addEventListener('focusin', function () { testa.classList.remove('via'); });
  aggiorna();

  /* ---------------------------------------------------------------- voce di menu attiva */
  var link = {};
  $$('.nav a').forEach(function (a) { var h = a.getAttribute('href'); if (h.charAt(0) === '#') link[h.slice(1)] = a; });
  if ('IntersectionObserver' in window) {
    var so = new IntersectionObserver(function (voci) {
      voci.forEach(function (v) {
        if (!v.isIntersecting) return;
        Object.keys(link).forEach(function (k) { link[k].removeAttribute('aria-current'); });
        if (link[v.target.id]) link[v.target.id].setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(link).forEach(function (k) { var s = document.getElementById(k); if (s) so.observe(s); });
  }

  /* ---------------------------------------------------------------- pausa delle animazioni continue */
  var pausa = $('#pausa');
  var allaPausa = [];
  if (pausa) {
    if (reduce) $('#pausa-riga').hidden = true;
    pausa.addEventListener('click', function () {
      var ferma = root.classList.toggle('ferma');
      pausa.setAttribute('aria-pressed', String(ferma));
      allaPausa.forEach(function (f) { f(ferma); });
    });
  }

  /* ---------------------------------------------------------------- copertina: inclinazione e riflesso */
  var cop = $('#cop'), ci = $('#copin');
  if (cop && ci && !reduce && fine) {
    cop.addEventListener('pointermove', function (e) {
      var r = ci.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      ci.classList.add('muove');
      ci.style.setProperty('--ry', ((x - .5) * 14).toFixed(2) + 'deg');
      ci.style.setProperty('--rx', ((.5 - y) * 12).toFixed(2) + 'deg');
      ci.style.setProperty('--lx', (x * 100).toFixed(1) + '%');
      ci.style.setProperty('--ly', (y * 100).toFixed(1) + '%');
    });
    cop.addEventListener('pointerleave', function () {
      ci.classList.remove('muove');
      ci.style.setProperty('--rx', '0deg'); ci.style.setProperty('--ry', '0deg');
    });
  }

  /* ---------------------------------------------------------------- mappa del Consiglio scientifico */
  var mappa = $('#mappa');
  if (mappa) {
    var etichettaMappa = function (l) { mappa.setAttribute('aria-label', mappa.getAttribute('data-label-' + l) || ''); };
    etichettaMappa(root.lang); dopoLingua.push(etichettaMappa);
    var gCitta = {}, archi = $$('.arco', mappa), membri = $$('.membro');
    $$('.citta', mappa).forEach(function (g) { gCitta[g.getAttribute('data-citta')] = g; });
    // dalla lista si accende solo la persona scelta; dalla mappa tutte quelle della città
    var attuale = null, attualeM = null;
    var attiva = function (id, persona) {
      if (id === attuale && persona === attualeM) return;
      attuale = id; attualeM = persona || null;
      mappa.classList.toggle('c-on', !!id);
      Object.keys(gCitta).forEach(function (k) { gCitta[k].classList.toggle('attiva', k === id); });
      if (id && gCitta[id]) gCitta[id].parentNode.appendChild(gCitta[id]); // davanti alle altre
      archi.forEach(function (a) { a.classList.toggle('attivo', !!id && (id === 'lisbona' || a.getAttribute('data-citta') === id)); });
      membri.forEach(function (m) { m.classList.toggle('attivo', !!id && (persona ? m === persona : m.getAttribute('data-citta') === id)); });
    };
    membri.forEach(function (m) {
      var id = m.getAttribute('data-citta');
      m.addEventListener('pointerenter', function () { attiva(id, m); });
      m.addEventListener('pointerleave', function () { attiva(null); });
      m.addEventListener('focus', function () { attiva(id, m); });
      m.addEventListener('blur', function () { attiva(null); });
      m.addEventListener('click', function () { attiva(id, m); });
    });
    Object.keys(gCitta).forEach(function (id) {
      var g = gCitta[id];
      g.addEventListener('pointerenter', function () { attiva(id); });
      g.addEventListener('pointerleave', function () { attiva(null); });
      g.addEventListener('click', function () { attiva(attuale === id ? null : id); });
    });
  }

  /* ---------------------------------------------------------------- sommario: la copertina segue il cursore */
  var somm = $('#sommario'), ant = $('#anteprima');
  if (somm && ant && fine && !reduce) {
    var ax = 0, ay = 0, tx = 0, ty = 0, vis = false, raf = null;
    var muovi = function () {
      ax += (tx - ax) * .16; ay += (ty - ay) * .16;
      ant.style.transform = 'translate(' + (ax - 95).toFixed(1) + 'px,' + (ay - 126).toFixed(1) + 'px) rotate(' + ((tx - ax) * .04).toFixed(2) + 'deg)';
      raf = (vis || Math.abs(tx - ax) > .5) ? requestAnimationFrame(muovi) : null;
    };
    somm.addEventListener('pointermove', function (e) {
      tx = e.clientX + 120; ty = e.clientY;
      if (!vis) { vis = true; ant.classList.add('vis'); if (!ax) { ax = tx; ay = ty; } }
      if (!raf) raf = requestAnimationFrame(muovi);
    });
    somm.addEventListener('pointerleave', function () { vis = false; ant.classList.remove('vis'); });
  }

  /* ---------------------------------------------------------------- scheletro umanoide nell'hero
     Una figura umanoide fatta di giunti e segmenti (cinematica diretta): respira, oscilla le braccia,
     gira la testa verso il cursore, e una scansione luminosa la attraversa dall'alto in basso. */
  var tela = $('#rete');
  if (tela && tela.getContext) {
    var cx = tela.getContext('2d'), W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1);
    var punt = { x: 0, y: 0, ok: false }, visibile = true, ultimo = 0, hero = tela.parentElement;
    var piccolo = false, polvere = [];
    var misura = function () {
      var r = hero.getBoundingClientRect();
      W = r.width; H = r.height; piccolo = W < 820;
      tela.width = W * dpr; tela.height = H * dpr;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      polvere = [];
      for (var i = 0; i < (piccolo ? 18 : 36); i++) polvere.push({ x: Math.random(), y: Math.random(), v: .00006 + Math.random() * .00012, r: Math.random() * 1.2 + .4 });
    };
    var ORO = '212,168,67', BIA = '246,244,238';
    var rot = function (len, a) { return [Math.sin(a) * len, Math.cos(a) * len]; };
    var disegna = function (t) {
      var k = t / 1000;
      cx.clearRect(0, 0, W, H);
      var U = H * (piccolo ? .6 : .70), ox = W * (piccolo ? .5 : .535), oy = H * (piccolo ? .2 : .1);
      var respiro = Math.sin(k * 1.3) * .0035, osc = Math.sin(k * .8);
      var P = function (x, y) { return [ox + x * U, oy + y * U]; };
      // giunti (coordinate normalizzate: 0 = cima della testa, 1 = piedi)
      var spL = [-.105, .185 + respiro], spR = [.105, .185 + respiro];
      var braccio = function (sp, lato, fase) {
        var a1 = lato * (.11 + .05 * Math.sin(k * .8 + fase)), a2 = lato * (.03) + .14 * Math.sin(k * .8 + fase - .7);
        var g1 = rot(.15, a1), el = [sp[0] + g1[0], sp[1] + g1[1]];
        var g2 = rot(.14, a1 + a2 * .6), ma = [el[0] + g2[0], el[1] + g2[1]];
        return [el, ma];
      };
      var gamba = function (an, lato, fase) {
        var a1 = lato * .025 + .05 * Math.sin(k * .8 + fase), g1 = rot(.215, a1), gi = [an[0] + g1[0], an[1] + g1[1]];
        var g2 = rot(.225, a1 - .02 * Math.sin(k * .8 + fase)), pi = [gi[0] + g2[0], gi[1] + g2[1]];
        return [gi, pi];
      };
      var brL = braccio(spL, -1, 0), brR = braccio(spR, 1, Math.PI);
      var anL = [-.06, .50], anR = [.06, .50];
      var gaL = gamba(anL, -1, Math.PI), gaR = gamba(anR, 1, 0);
      // la testa segue il cursore (o, senza mouse, un lieve andirivieni)
      var dx = punt.ok ? Math.max(-1, Math.min(1, (punt.x - (ox)) / (W * .5))) : Math.sin(k * .5) * .6;
      var dy = punt.ok ? Math.max(-1, Math.min(1, (punt.y - (oy + .07 * U)) / (H * .5))) : 0;
      var testa = [dx * .012, .075 + dy * .004 + respiro], coll = [dx * .004, .142 + respiro];
      var torace = [0, .27 + respiro], bacino = [0, .5];
      var nodi = [
        ['neck', coll], ['spL', spL], ['spR', spR], ['elL', brL[0]], ['elR', brR[0]], ['haL', brL[1]], ['haR', brR[1]],
        ['chest', torace], ['pel', bacino], ['hiL', anL], ['hiR', anR], ['knL', gaL[0]], ['knR', gaR[0]], ['ftL', gaL[1]], ['ftR', gaR[1]]
      ];
      var scan = ((k * .18) % 1.5) - .25;   // altezza (0-1) della scansione
      var luce = function (y) { var d = y - scan; return Math.exp(-d * d / .006); };
      var linea = function (p, q, spess) {
        var A = P(p[0], p[1]), B = P(q[0], q[1]), my = (p[1] + q[1]) / 2;
        var al = .26 + .7 * luce(my);
        cx.strokeStyle = 'rgba(' + (luce(my) > .35 ? BIA : ORO) + ',' + al.toFixed(3) + ')';
        cx.lineWidth = spess || 1.2; cx.beginPath(); cx.moveTo(A[0], A[1]); cx.lineTo(B[0], B[1]); cx.stroke();
      };
      // busto: un poligono tenue tra spalle e bacino
      var s1 = P(spL[0], spL[1]), s2 = P(spR[0], spR[1]), p2 = P(.075, .5), p1 = P(-.075, .5);
      var g = cx.createLinearGradient(0, s1[1], 0, p1[1]); g.addColorStop(0, 'rgba(' + ORO + ',.10)'); g.addColorStop(1, 'rgba(' + ORO + ',0)');
      cx.fillStyle = g; cx.beginPath(); cx.moveTo(s1[0], s1[1]); cx.lineTo(s2[0], s2[1]); cx.lineTo(p2[0], p2[1]); cx.lineTo(p1[0], p1[1]); cx.closePath(); cx.fill();
      // scheletro
      linea(coll, torace, 1.6); linea(torace, bacino, 1.6); linea(spL, spR, 1.4);
      linea(spL, coll); linea(spR, coll);
      linea(spL, brL[0]); linea(brL[0], brL[1]); linea(spR, brR[0]); linea(brR[0], brR[1]);
      linea(anL, anR, 1.4); linea(anL, gaL[0]); linea(gaL[0], gaL[1]); linea(anR, gaR[0]); linea(gaR[0], gaR[1]);
      linea(spL, anL, .7); linea(spR, anR, .7); linea(spL, anR, .5); linea(spR, anL, .5);   // traliccio del busto
      // piedi
      [[gaL[1], -1], [gaR[1], 1]].forEach(function (f) { var q = [f[0][0] + f[1] * .045, f[0][1] + .012]; linea(f[0], q, 1.4); });
      // testa: cerchio, visiera e occhi che seguono lo sguardo
      var T = P(testa[0], testa[1]), rT = .052 * U;
      var lt = luce(testa[1]);
      cx.strokeStyle = 'rgba(' + (lt > .35 ? BIA : ORO) + ',' + (.5 + .5 * lt).toFixed(3) + ')'; cx.lineWidth = 1.5;
      cx.beginPath(); cx.arc(T[0], T[1], rT, 0, 6.2832); cx.stroke();
      cx.beginPath(); cx.arc(T[0], T[1], rT * 1.35, -2.4, -.7); cx.strokeStyle = 'rgba(' + ORO + ',.25)'; cx.lineWidth = 1; cx.stroke();
      cx.fillStyle = 'rgba(' + ORO + ',.14)'; cx.beginPath(); cx.roundRect ? cx.roundRect(T[0] - rT * .7 + dx * 3, T[1] - rT * .28, rT * 1.4, rT * .56, rT * .28) : cx.rect(T[0] - rT * .7, T[1] - rT * .28, rT * 1.4, rT * .56); cx.fill();
      cx.fillStyle = 'rgba(' + BIA + ',.95)';
      [-1, 1].forEach(function (l) { cx.beginPath(); cx.arc(T[0] + l * rT * .3 + dx * rT * .22, T[1] + dy * rT * .12, Math.max(1.6, rT * .075), 0, 6.2832); cx.fill(); });
      linea(testa, coll, 1.2);
      // giunti: anello + punto, con una piccola etichetta tecnica sui principali
      var ang = { elL: 'ELBOW_L', knL: 'KNEE_L', spL: 'SHOULDER_L' };
      cx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'; cx.textBaseline = 'middle';
      nodi.forEach(function (n, i) {
        var q = P(n[1][0], n[1][1]), l = luce(n[1][1]);
        cx.strokeStyle = 'rgba(' + ORO + ',' + (.55 + .4 * l).toFixed(3) + ')'; cx.lineWidth = 1.2;
        cx.beginPath(); cx.arc(q[0], q[1], 5 + 2 * l, 0, 6.2832); cx.stroke();
        cx.fillStyle = 'rgba(' + (l > .35 ? BIA : ORO) + ',.95)'; cx.beginPath(); cx.arc(q[0], q[1], 2, 0, 6.2832); cx.fill();
        if (!piccolo && ang[n[0]]) {
          var lato = n[1][0] < 0 ? -1 : 1, deg = (Math.sin(k * .8 + i) * 24 + 40).toFixed(1);
          cx.fillStyle = 'rgba(' + ORO + ',' + (.45 + .5 * l).toFixed(3) + ')';
          cx.textAlign = lato < 0 ? 'right' : 'left';
          cx.fillText(ang[n[0]] + ' ' + deg + '°', q[0] + lato * 14, q[1]);
        }
      });
      // linea di scansione
      var sy = oy + scan * U;
      if (scan > -.05 && scan < 1.05) {
        var gs = cx.createLinearGradient(ox - .3 * U, 0, ox + .3 * U, 0);
        gs.addColorStop(0, 'rgba(' + BIA + ',0)'); gs.addColorStop(.5, 'rgba(' + BIA + ',.55)'); gs.addColorStop(1, 'rgba(' + BIA + ',0)');
        cx.fillStyle = gs; cx.fillRect(ox - .3 * U, sy - .5, .6 * U, 1);
      }
      // pulviscolo di dati che sale
      polvere.forEach(function (d) {
        d.y -= d.v * 16; if (d.y < -.02) { d.y = 1.02; d.x = Math.random(); }
        cx.fillStyle = 'rgba(' + ORO + ',.35)'; cx.beginPath(); cx.arc(d.x * W, d.y * H, d.r, 0, 6.2832); cx.fill();
      });
    };
    var giro = function (t) {
      requestAnimationFrame(giro);
      if (!visibile || document.hidden || root.classList.contains('ferma') || t - ultimo < 30) return;
      ultimo = t; disegna(t);
    };
    misura();
    if (reduce) { disegna(1400); }
    else {
      hero.addEventListener('pointermove', function (e) { var r = hero.getBoundingClientRect(); punt.x = e.clientX - r.left; punt.y = e.clientY - r.top; punt.ok = true; });
      hero.addEventListener('pointerleave', function () { punt.ok = false; });
      if ('IntersectionObserver' in window) new IntersectionObserver(function (v) { visibile = v[0].isIntersecting; }).observe(hero);
      requestAnimationFrame(giro);
    }
    var tmr;
    window.addEventListener('resize', function () { clearTimeout(tmr); tmr = setTimeout(function () { misura(); if (reduce) disegna(1400); }, 200); });
  }

  /* =======================================================================
     MOVIMENTO
     ======================================================================= */
  if (reduce || !window.gsap || !window.ScrollTrigger || !$('.hero')) { root.classList.remove('mo-pre'); return; }
  gsap.registerPlugin(ScrollTrigger);
  root.classList.add('mo');

  /* ---- scorrimento morbido (Lenis), sincronizzato con ScrollTrigger ---- */
  if (window.Lenis) {
    lenis = new Lenis({ lerp: .1, smoothWheel: true, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    if (location.hash.length > 1) { var h = location.hash.slice(1); setTimeout(function () { vaiA(h); }, 60); }
  }

  /* ---- spezzare il testo in parole (senza toccare i tag interni come <em>) ---- */
  function spezza(el, classe, maschera) {
    var parole = [];
    (function giro(nodo) {
      Array.prototype.slice.call(nodo.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var pezzi = n.textContent.split(/(\s+)/), f = document.createDocumentFragment();
          pezzi.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { f.appendChild(document.createTextNode(' ')); return; }
            var s = document.createElement('span'); s.className = classe;
            if (maschera) { var i = document.createElement('i'); i.textContent = p; s.appendChild(i); parole.push(i); }
            else { s.textContent = p; parole.push(s); }
            f.appendChild(s);
          });
          n.parentNode.replaceChild(f, n);
        } else if (n.nodeType === 1) giro(n);
      });
    })(el);
    return parole;
  }
  // un gruppo di parole per lingua: la lingua nascosta non deve "rubare" tempo all'animazione
  function perLingua(el, classe, maschera) {
    var span = $$(':scope > [lang]', el);
    if (!span.length) span = [el];
    return span.map(function (s) { return spezza(s, classe, maschera); });
  }

  /* ---- HERO: il titolo diventa lettere (la copia intera resta per i lettori di schermo) ---- */
  var lettere = $$('.hero-titolo > [lang]').map(function (lng) {
    var tutte = [];
    $$('.riga-in', lng).forEach(function (r) {
      var testo = r.textContent, vis = document.createElement('span'), sr = document.createElement('span');
      vis.setAttribute('aria-hidden', 'true'); sr.className = 'vh'; sr.textContent = testo;
      Array.prototype.forEach.call(testo, function (c) { var ch = document.createElement('span'); ch.className = 'ch'; ch.textContent = c; vis.appendChild(ch); tutte.push(ch); });
      r.textContent = ''; r.appendChild(sr); r.appendChild(vis);
    });
    return tutte;
  });

  /* ---- HERO: stati iniziali, nascosti dal caricamento ---- */
  var righe = $$('.hero-titolo .riga-in'), su = $$('.h-su'), anello = $('.cop-anello');
  var telefono = stretto.matches;
  gsap.set(righe, { y: 0, yPercent: 0 });
  gsap.set($$('.ch'), { yPercent: 118, rotate: 9, opacity: 0 });
  gsap.set(su, { opacity: 0, y: 26 });
  gsap.set(cop, telefono
    ? { opacity: 0, y: 160, rotateX: 58, rotateY: -32, rotateZ: 8, scale: .62, transformPerspective: 900 }
    : { opacity: 0, y: 70, rotateY: -28, rotateX: 10, scale: .9, transformPerspective: 1200 });
  gsap.set(anello, { opacity: 0, scale: .45, rotate: -120 });
  gsap.set('.scorri', { opacity: 0 });
  gsap.set(testa, { opacity: 0, y: -20 });
  if (lenis && root.classList.contains('carica-on')) lenis.stop();
  root.classList.remove('mo-pre');

  /* ---- HERO: entrata, appena il caricamento si apre ---- */
  var entrata = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  lettere.forEach(function (g) { entrata.to(g, { yPercent: 0, rotate: 0, opacity: 1, duration: 1.25, stagger: .035, clearProps: 'transform,opacity' }, .05); });
  entrata
    .to(cop, telefono
      ? { opacity: 1, y: 0, rotateX: 8, rotateY: -16, rotateZ: 2, scale: 1, duration: 2 }
      : { opacity: 1, y: 0, rotateY: 0, rotateX: 0, scale: 1, duration: 1.8, clearProps: 'transform' }, .25)
    .to(anello, { opacity: 1, scale: 1, rotate: 0, duration: 2.4, clearProps: 'transform' }, .4)
    .to(su, { opacity: 1, y: 0, duration: 1.1, stagger: .09, clearProps: 'transform' }, .6)
    .to(testa, { opacity: 1, y: 0, duration: 1, clearProps: 'all' }, .7)
    .to('.scorri', { opacity: 1, duration: 1 }, 1.1);

  /* sul telefono la copertina resta viva: ondeggia piano nello spazio */
  if (telefono) {
    entrata.add(function () {
      var ondeggia = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut', duration: 3.4 } })
        .to(cop, { rotateY: 12, rotateX: -4, rotateZ: -1.5, y: -10 });
      allaPausa.push(function (ferma) { ferma ? ondeggia.pause() : ondeggia.resume(); });
      if (root.classList.contains('ferma')) ondeggia.pause();
    }, 2.2);
  }
  var partito = false;
  function parti() { if (partito) return; partito = true; if (lenis) lenis.start(); entrata.play(); }
  if (window.HUMANOIDE_PRONTO || !root.classList.contains('carica-on')) parti();
  else { document.addEventListener('humanoide:pronto', parti); setTimeout(parti, 7000); }

  /* ---- HERO: allo scorrimento la scena si allontana ---- */
  var scena = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
  if (telefono) {
    gsap.to('.hero-titolo', { yPercent: -28, ease: 'none', scrollTrigger: scena });
    gsap.to('.cop-para', { y: -50, scale: 1.1, ease: 'none', scrollTrigger: scena });
  } else {
    gsap.to('.hero-testo', { yPercent: -14, ease: 'none', scrollTrigger: scena });
    gsap.to('.cop-para', { y: 140, rotate: -5, ease: 'none', scrollTrigger: scena });
  }
  gsap.to('.rete, .hero-alone', { opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'center top', end: 'bottom top', scrub: true } });

  /* ---- titoli di sezione: le parole salgono dalla riga ---- */
  $$('[data-titolo]').forEach(function (el) {
    perLingua(el, 'pa', true).forEach(function (parole) {
      gsap.from(parole, { yPercent: 115, rotate: 3, duration: 1.2, ease: 'expo.out', stagger: .045,
        scrollTrigger: { trigger: el, start: 'top 86%', once: true } });
    });
  });

  /* ---- comparse generiche ---- */
  ScrollTrigger.batch('.rv', {
    start: 'top 90%', once: true,
    onEnter: function (b) { gsap.to(b, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: .08, overwrite: true, clearProps: 'transform' }); }
  });

  /* ---- manifesto: le parole si accendono mentre scorri ---- */
  var man = $('[data-accendi]');
  if (man) {
    perLingua(man, 'w', false).forEach(function (parole) {
      parole.forEach(function (w) { if (/umanoid|humanoid|convivenza|coexistence/i.test(w.textContent)) w.classList.add('k'); });
      gsap.to(parole, { opacity: 1, ease: 'none', stagger: .1,
        scrollTrigger: { trigger: man, start: 'top 80%', end: 'bottom 45%', scrub: .5 } });
    });
  }

  /* ---- fascia: velocità e verso seguono lo scorrimento ---- */
  var pista = $('#fascia');
  if (pista) {
    var giroF = gsap.to(pista, { xPercent: -50, duration: 46, ease: 'none', repeat: -1 });
    giroF.totalTime(46 * 200); // lontano dallo zero: può anche andare all'indietro
    var verso = 1;
    ScrollTrigger.create({
      trigger: '.fascia', start: 'top bottom', end: 'bottom top',
      onUpdate: function (s) {
        if (root.classList.contains('ferma')) return;
        verso = s.direction;
        var v = Math.min(6, 1 + Math.abs(s.getVelocity()) / 250);
        gsap.to(giroF, { timeScale: verso * v, duration: .25, overwrite: true,
          onComplete: function () { gsap.to(giroF, { timeScale: verso, duration: 1.2, ease: 'power2.out' }); } });
      }
    });
    allaPausa.push(function (ferma) { ferma ? giroF.pause() : giroF.resume(); });
  }

  /* ---- come si legge: scorrimento orizzontale su schermi ampi ---- */
  var come = $('#come'), comePista = $('#come-pista');
  var mm = gsap.matchMedia();
  mm.add('(min-width: 981px)', function () {
    come.classList.add('orizz');
    var distanza = function () { return Math.max(0, comePista.scrollWidth - window.innerWidth); };
    var oriz = gsap.to(comePista, { x: function () { return -distanza(); }, ease: 'none',
      scrollTrigger: { trigger: come, pin: '.come-pin', start: 'top top', end: function () { return '+=' + distanza(); },
        scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
        onUpdate: function (s) { gsap.set('#come-barra', { scaleX: s.progress }); } } });
    // le schede arrivano in 3D: ruotate sul bordo, lontane, e si raddrizzano davanti a chi legge
    $$('.passo, .come-volto', come).forEach(function (p) {
      gsap.fromTo(p, { rotateY: -48, z: -260, x: 90, opacity: .15, transformPerspective: 1300, transformOrigin: '0% 50%' },
        { rotateY: 0, z: 0, x: 0, opacity: 1, ease: 'none',
          scrollTrigger: { containerAnimation: oriz, trigger: p, start: 'left 100%', end: p.classList.contains('passo') ? 'left 50%' : 'right 100%', scrub: true } });
      if (!p.classList.contains('passo')) return;
      disegnaIcona(p, { containerAnimation: oriz, trigger: p, start: 'left 80%' });
    });
    return function () { come.classList.remove('orizz'); gsap.set(comePista, { clearProps: 'transform' }); };
  });
  mm.add('(max-width: 980px)', function () {
    $$('.passo, .come-volto', come).forEach(function (p) {
      gsap.from(p, { y: 60, rotateX: 28, opacity: 0, transformPerspective: 1000, transformOrigin: '50% 100%', duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: p, start: 'top 90%', once: true } });
      if (p.classList.contains('passo')) disegnaIcona(p, { trigger: p, start: 'top 80%' });
    });
  });
  function disegnaIcona(p, st) {
    var tratti = $$('.ico path, .ico circle', p);
    tratti.forEach(function (t) { var l = t.getTotalLength ? t.getTotalLength() : 200; t.style.strokeDasharray = l; t.style.strokeDashoffset = l; });
    st.once = true;
    gsap.to(tratti, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', stagger: .08, scrollTrigger: st });
  }

  /* ---- sommario del numero 1 ---- */
  gsap.fromTo('.voce', { opacity: 0, y: 46 }, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: .07, clearProps: 'all',
    scrollTrigger: { trigger: '#sommario', start: 'top 82%', once: true } });

  /* ---- numeri del Consiglio: contano ---- */
  $$('[data-conta]').forEach(function (d) {
    var fine = +d.getAttribute('data-conta'), o = { v: 0 };
    gsap.to(o, { v: fine, duration: 1.8, ease: 'power3.out', snap: { v: 1 },
      onUpdate: function () { d.textContent = o.v; },
      scrollTrigger: { trigger: d, start: 'top 88%', once: true } });
  });

  /* ---- mappa: i collegamenti si disegnano, le sedi si accendono ---- */
  if (mappa) {
    var archiM = $$('.arco', mappa);
    archiM.forEach(function (a) { var l = a.getTotalLength(); a.style.strokeDasharray = l; a.style.strokeDashoffset = l; });
    var tlM = gsap.timeline({ scrollTrigger: { trigger: mappa, start: 'top 78%', once: true } });
    tlM.from('.m-punti', { opacity: 0, duration: 1.4, ease: 'power2.out' })
       .from('.c-punto', { attr: { r: 0 }, duration: .8, ease: 'back.out(3)', stagger: .06 }, .3)
       .to(archiM, { strokeDashoffset: 0, duration: 1.5, ease: 'power3.inOut', stagger: .08,
         onComplete: function () { archiM.forEach(function (a) { a.style.strokeDasharray = ''; a.style.strokeDashoffset = ''; }); } }, .5);
    // fromTo + clearProps: a fine animazione lo spostamento torna al CSS (effetto al passaggio)
    gsap.fromTo('.membro', { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 1, ease: 'expo.out', stagger: .05, clearProps: 'all',
      scrollTrigger: { trigger: '#membri', start: 'top 85%', once: true } });
  }

  /* ---- chiusura: il simbolo si avvicina ---- */
  gsap.fromTo('.iscr-simbolo', { scale: .7 }, { scale: 1.15, ease: 'none',
    scrollTrigger: { trigger: '.iscr', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.from('.piede-logo', { yPercent: 40, opacity: 0, ease: 'none',
    scrollTrigger: { trigger: '.piede', start: 'top bottom', end: 'bottom bottom', scrub: true } });

  /* ---- bottoni magnetici (solo mouse) ---- */
  if (fine) {
    $$('.magnete').forEach(function (b) {
      var qx = gsap.quickTo(b, 'x', { duration: .5, ease: 'power3.out' }), qy = gsap.quickTo(b, 'y', { duration: .5, ease: 'power3.out' });
      b.addEventListener('pointermove', function (e) {
        var r = b.getBoundingClientRect();
        qx((e.clientX - r.left - r.width / 2) * .22); qy((e.clientY - r.top - r.height / 2) * .32);
      });
      b.addEventListener('pointerleave', function () { qx(0); qy(0); });
    });
  }

  /* ---- dopo un cambio di lingua le altezze cambiano: si ricalcola ---- */
  dopoLingua.push(function () { requestAnimationFrame(function () { ScrollTrigger.refresh(); }); });
  window.addEventListener('load', function () { ScrollTrigger.refresh(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
