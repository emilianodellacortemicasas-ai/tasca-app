/* Tasca: regole e calcoli. Nessun accesso a schermo o rete: si prova anche da riga di comando.
   Gli importi sono sempre in centesimi, le date sempre "AAAA-MM-GG" locali. */
(function (root) {
  'use strict';

  // tipo: necessaria | libera | fissa. tol = quante a settimana sono previste nel livello equilibrato (null = mai evitabile)
  const CATEGORIE = [
    { id: 'alimentari', nome: 'Spesa alimentare', tol: null, k: 'supermercato conad coop esselunga lidl eurospin carrefour pam todis aldi penny macell* frutt* verdur* panett* pane pescheria alimentar* "spesa al" "fare la spesa" "fatto la spesa" "la spesa"' },
    { id: 'bar', nome: 'Colazioni e bar', tol: 2, k: 'colazion* caffe cornett* cappuccin* bar brioche aperitiv* spritz birr* gelat* merend* cocktail snack distributore' },
    { id: 'fuori', nome: 'Pranzi e cene fuori', tol: 1, k: 'pranz* cen* ristorant* pizz* sushi mcdonald* burger* trattoria osteria panin* glovo deliveroo "just eat" justeat asporto kebab hamburger tavola' },
    { id: 'casa', nome: 'Casa e bollette', tol: null, k: 'affitto mutuo bollett* luce gas internet wifi condomini* idraulic* elettricist* "ricarica telefon*" tari imu detersiv*' },
    { id: 'abbonamenti', nome: 'Abbonamenti', tol: null, k: 'abbonament* netflix spotify disney microsoft office icloud apple google youtube prime chatgpt openai claude canva adobe dazn sky now playstation xbox iliad vodafone tim fastweb wind* dropbox tradingview audible paramount linkedin' },
    { id: 'trasporti', nome: 'Trasporti', tol: null, k: 'benzina gasolio diesel carburante parchegg* autostrad* telepass casello tren* metro taxi uber autobus bus meccanic* assicurazion* gomme bollo multa pedaggio rifornimento biglietto' },
    { id: 'salute', nome: 'Salute e cura', tol: null, k: 'farmaci* medic* dentist* visita analisi occhial* palestra barbier* parrucchier* estetist* psicolog* fisioterap*' },
    { id: 'famiglia', nome: 'Famiglia e figli', tol: null, k: 'figli* scuola quadern* zain* mensa pannolin* doposcuola veterinari* croccantini' },
    { id: 'shopping', nome: 'Acquisti e shopping', tol: 0, k: 'vestit* scarp* amazon zara magli* giacc* pantalon* jeans profum* shopping borsa cuffie temu shein felp* camici* gadget' },
    { id: 'svago', nome: 'Svago', tol: 1, k: 'cinema concert* videogioc* teatro stadio discoteca museo sigarett* tabacc* partita calcetto padel' },
    { id: 'giochi', nome: 'Giochi e scommesse', tol: 0, k: 'scommess* schedin* "gratta e vinci" gratta lotto superenalotto slot bookmaker' },
    { id: 'regali', nome: 'Regali', tol: null, k: 'regal* compleann* donazion* beneficenza' },
    { id: 'altro', nome: 'Altro', tol: null, k: '' }
  ];
  const catById = Object.fromEntries(CATEGORIE.map(c => [c.id, c]));
  const LIVELLI = {
    morbido: { nome: 'Morbido', d: 'Ti lascio spazio', f: t => t + 2 },
    equilibrato: { nome: 'Equilibrato', d: 'Consigliato', f: t => t },
    deciso: { nome: 'Deciso', d: 'Segno quasi tutto', f: () => 0 }
  };
  const UMORI = ['Voglia vera', 'Noia', 'Stress', 'Stanchezza', 'Festa', 'Abitudine', 'Compagnia'];
  const tolleranze = liv => Object.fromEntries(CATEGORIE.filter(c => c.tol != null).map(c => [c.id, LIVELLI[liv].f(c.tol)]));

  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'");
  const reCat = CATEGORIE.map(c => ({
    id: c.id,
    re: (c.k.match(/"[^"]+"|\S+/g) || []).map(w => new RegExp('(^|[^a-z])' + w.replace(/"/g, '').replace(/\*/g, '[a-z]*') + '(?![a-z])'))
  }));

  /* ---------- date ---------- */
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const daIso = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g, 12); };
  const piu = (s, n) => { const d = daIso(s); d.setDate(d.getDate() + n); return iso(d); };
  const giorniMese = ym => { const [a, m] = ym.split('-').map(Number); return new Date(a, m, 0).getDate(); };
  const lunedi = s => piu(s, -((daIso(s).getDay() + 6) % 7));
  const piuMesi = (ym, n) => { const [a, m] = ym.split('-').map(Number); const d = new Date(a, m - 1 + n, 1, 12); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };

  /* ---------- numeri scritti a parole ---------- */
  const UNITA = { zero: 0, un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19 };
  const DECINE = { venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90 };
  function parolaNumero(w) {
    if (w in UNITA) return UNITA[w];
    let m = w.match(/^(.*?)(mila|mille)(.*)$/);
    if (m) {
      const a = m[2] === 'mille' ? (m[1] ? null : 1) : parolaNumero(m[1]);
      const b = m[3] ? parolaNumero(m[3]) : 0;
      return a == null || b == null ? null : a * 1000 + b;
    }
    m = w.match(/^(.*?)cento?(.*)$/);
    if (m && /cent/.test(w)) {
      const a = m[1] ? UNITA[m[1]] : 1;
      const b = m[2] ? parolaNumero(m[2]) : 0;
      return a == null || a < 1 || a > 9 || b == null ? null : a * 100 + b;
    }
    for (const d in DECINE) {
      if (w === d) return DECINE[d];
      const radice = d.slice(0, -1);
      if (w.startsWith(d) && UNITA[w.slice(d.length)] < 10) return DECINE[d] + UNITA[w.slice(d.length)];
      if ((w === radice + 'uno' || w === radice + 'un')) return DECINE[d] + 1;
      if (w === radice + 'otto') return DECINE[d] + 8;
    }
    return null;
  }
  const paroleInCifre = s => s.replace(/[a-z]+/g, (w, i) => {
    if (w === 'una' || w === 'uno') return w;                    // quasi sempre articoli
    if (w === 'un' && !/^un\s+euro/.test(s.slice(i))) return w;
    const n = parolaNumero(w);
    return n == null ? w : String(n);
  });

  /* ---------- importi ---------- */
  const inCent = t => {
    let s = t.trim();
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Math.round(parseFloat(s) * 100);
    return isFinite(n) ? n : 0;
  };
  function trovaImporti(s, largo) {
    const N = '\\d+(?:\\.\\d{3})*(?:[.,]\\d{1,2})?';
    const out = [];
    const prendi = (re, f) => { let m; while ((m = re.exec(s))) { if (m.index && /[\d.,]/.test(s[m.index - 1])) { re.lastIndex = m.index + 1; continue; } const a = m.index, b = a + m[0].length; if (!out.some(o => a < o.b && b > o.a)) { const c = f(m); if (c > 0) out.push({ a, b, c }); } } };
    prendi(new RegExp('(' + N + ')\\s*(?:€|euro|eur\\b)(?:\\s*(?:e|,)?\\s*(\\d{1,2})(?!\\d|[.,]\\d|\\s*(?:€|euro' + (largo ? '|sul|sui|nel|al ' : '') + '))(?:\\s*cent\\w*)?)?', 'g'),
      m => inCent(m[1]) + (m[2] ? (m[2].length === 1 ? +m[2] * (/cent/.test(m[0]) ? 1 : 10) : +m[2]) : 0));
    prendi(new RegExp('€\\s*(' + N + ')', 'g'), m => inCent(m[1]));
    prendi(/(\d{1,2})\s*cent(?:esimi|esimo)?\b/g, m => +m[1]);
    // "e 12 di pranzo", "speso 8 al bar"
    prendi(new RegExp('(' + N + ')(?=\\s+(?:di|per|al|alla|allo|dal|dalla|in)\\s)', 'g'), m => inCent(m[1]));
    // nelle frasi sui fondi gli importi si dicono spesso senza "euro": "1000 sul pac, 100 sui viaggi"
    if (largo) prendi(new RegExp('(' + N + ')(?!\\d|[.,]\\d|\\s*(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|giorni|mesi|anni|cent))', 'g'), m => /\b(?:il|del|al|dal|entro)\s*$/.test(s.slice(0, m.index)) ? 0 : inCent(m[1]));
    if (!out.length) {
      const nudi = [...s.matchAll(new RegExp(N + '(?![\\d])', 'g'))].filter(m => !m.index || !/[\d.,]/.test(s[m.index - 1]));
      if (nudi.length === 1) out.push({ a: nudi[0].index, b: nudi[0].index + nudi[0][0].length, c: inCent(nudi[0][0]) });
    }
    return out.sort((x, y) => x.a - y.a);
  }

  function categoria(testo) {
    const s = norm(testo);
    let best = null;
    for (const c of reCat) for (const re of c.re) {
      const m = s.match(re);
      if (m && (!best || m[0].trim().length > best.l)) best = { id: c.id, l: m[0].trim().length };
    }
    return best ? best.id : null;
  }

  const GIORNI = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
  function dataDa(s, oggi) {
    if (/l'altro ieri|altroieri|avantieri/.test(s)) return piu(oggi, -2);
    if (/\bieri\b/.test(s)) return piu(oggi, -1);
    for (let i = 0; i < 7; i++) if (new RegExp('\\b' + GIORNI[i] + '\\b').test(s)) {
      return piu(oggi, -(((daIso(oggi).getDay() - i + 7) % 7) || 7));
    }
    return oggi;
  }
  const VUOTE = /\b(gia|ho|abbiamo|hanno|ha|appena|ora|adesso|scalato|scalati|scalata|addebitato|addebitati|addebitata|prelevato|tolto|tolti|sul|su|sulla|conto|carta|nel|speso|spesi|pagato|pagata|comprato|comprata|preso|presa|oggi|ieri|l'altro|stamattina|stasera|sera|mattina|pomeriggio|euro|circa|e|ed|per|di|al|allo|alla|a|in|un|una|uno|il|lo|la|le|i|gli|del|della|dei|poi|anche|da|dal|mi|sono|costato|costata|registra|segna|aggiungi|spesa|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\b/g;
  const nucleo = s => norm(s).replace(VUOTE, ' ').replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  function nota(s) {
    let t = s.replace(/^[\s,.;:]+|[\s,.;:]+$/g, '');
    const togli = /^(gia|fatto|oggi|ieri sera|ieri mattina|ieri|stamattina|stasera|l'altro ieri|mi hanno|mi ha|mi|appena|scalato|scalati|addebitato|addebitati|prelevato|dal conto|sul conto|sulla carta|l'abbonamento (?:di|a|su|per|al|del|della)|abbonamento (?:di|a|su|per|al|del|della)|di|su|ho|abbiamo|speso|pagato|comprato|preso|registra|segna|aggiungi|una spesa|e|ed|poi|anche|per|di|al|allo|alla|in|un|una|il|lo|la|le|i|gli|dal|dalla|del|dello|della|dei|degli|delle|con|,)\s+/i;
    let p; do { p = t; t = t.replace(togli, ''); } while (p !== t);
    t = t.replace(/\s+(e|ed|per|di|a|al|alla|in|ho|speso|pagato|poi|mi hanno|mi hanno scalato|scalato|,)$/i, '').replace(/^[\s,.;:]+|[\s,.;:]+$/g, '');
    if (/^(oggi|ieri|gia|spesa)$/i.test(t)) return ''; return t ? t[0].toUpperCase() + t.slice(1, 80) : '';
  }

  const ENTRATA = /\b(incassat\w*|stipendio|entrat[aeio]|ricevut\w*|provvigion\w*|guadagnat\w*|mi hanno pagato|bonificat\w*|bonifico da|accreditat\w*|rimborso)\b/;
  const entrataDa = (t, c, d) => ({ t: 'entrata', c, d, n: /stipendio/.test(t) ? 'Stipendio' : /provvigion/.test(t) ? 'Provvigioni' : /rimborso/.test(t) ? 'Rimborso' : 'Entrata' });
  function spesaDa(t, c, d) {
    const k = categoria(t), imprev = /imprevist/.test(t);
    return { t: 'spesa', c, k: k || 'altro', n: nota(t.replace(/\s+/g, ' ')) || (k ? catById[k].nome : 'Spesa'), d, dubbio: !k && !imprev, ...(imprev ? { p: true } : {}), ric: /abbonament|\brat[ae]\b|canone|affitto|mutuo|finanziament/.test(t) && !/annual|all'anno|l'anno/.test(t) };
  }
  // la dettatura scrive "PAC" in molti modi
  const fondoDi = t => /\bsos\b|\bs\.? ?o\.? ?s\b|esse o esse|emergenz/.test(t) ? 'sos' : /\b(?:pac|pack|pak|p\.a\.c)\b|piano (?:di |d')?accumulo|trade republic/.test(t) ? 'pac' : /vacanz|\bviaggi/.test(t) ? 'vac' : null;
  // un pezzo di frase per ogni importo
  function dividi(s, imp, nomePrima) {
    if (nomePrima) return [0, ...imp.slice(0, -1).map(x => x.b)];
    const tagli = [0];
    for (let i = 0; i < imp.length - 1; i++) {
      const g = s.slice(imp[i].b, imp[i + 1].a), sep = [...g.matchAll(/[,;]|\b(?:e|ed|poi|piu|oppure|o)\b/g)].pop();
      tagli.push(sep ? imp[i].b + sep.index + sep[0].length : /^\s*(?:sul|sui|nel|nei|di|per|in|al|a|dal|dai)\b/.test(g) ? imp[i + 1].a : imp[i].b);
    }
    return tagli;
  }
  /* "il mio saldo e 1638,89 e nel pac ci sono 11591,56": la cifra vera di adesso, non un movimento */
  function frasiSaldi(s) {
    if (/\b(scalat|tolt|tolg|addebit|pagat|pago|spes[oi]|incassat|entrat[aeio]|ricevut|mess[oiae]|mett|vers|pres[oi]|prend|prelev|spost|accanton|comprat|vorrei)/.test(s)) return null;
    const conto = /\bsaldo\b|\b(?:sul|nel|il|del) (?:mio )?conto\b/, c_e = /\b(?:ci sono|c'e|ce|ho|abbiamo|e|risulta(?:no)?|vale|sta(?:nno)?|aggiorn\w*|corregg\w*|allinea\w*|cambia|modifica|porta|metti|adesso|ora)\b/;
    if (!c_e.test(s) || !(conto.test(s) || fondoDi(s))) return null;
    const imp = trovaImporti(s, true); if (!imp.length) return null;
    const testa = s.slice(0, imp[0].a), tagli = dividi(s, imp, imp.length > 1 && !!(conto.test(testa) || fondoDi(testa))), azioni = imp.map((x, i) => { const t = s.slice(tagli[i], tagli[i + 1]), f = fondoDi(t); return f ? { t: 'rettf', f, vero: x.c } : conto.test(t) ? { t: 'rett', vero: x.c } : null; });
    return azioni.every(Boolean) ? { sicuro: true, azioni } : null;
  }
  /* "ho incassato 2000 euro, metto 1000 sul pac, 100 sui viaggi e 10 sull'sos": divide la frase, un pezzo per importo */
  function frasiFondi(s, d) {
    if (!fondoDi(s)) return null;
    const mette = /\b(mess[oiae]|versat[oi]|mett\w*|vers[ao]|versare|accanton\w*|spost\w*|risparmiat[oi]|aggiung\w*)\b/.test(s), toglie = /\b(tolt[oi]|tolgo|prelev\w*|pres[oi]|prendo|ritirat\w*)\b[^,]*\b(?:dal|dai|dalle|dall)\b/.test(s), sul = /\b(?:sul|sui|sulle|sull|nel|nei) ?'? ?(?:fondo |piano |mio )?(?:pac|pack|pak|sos|viaggi|vacanz)/.test(s);
    if (!mette && !toglie && !sul) return null;
    const imp = trovaImporti(s, true); if (!imp.length) return null;
    const tagli = dividi(s, imp);
    const desidero = /\b(vorrei|vorremmo|mi piacerebbe)\b/.test(s), azioni = imp.map((x, i) => {
      const pezzo = s.slice(tagli[i], tagli[i + 1]), t = s.slice(tagli[i], x.a) + ' ' + s.slice(x.b, tagli[i + 1]), f = fondoDi(pezzo);
      if (f && !(f === 'vac' && categoria(t) && !/fondo/.test(t))) return desidero ? { t: 'quota', f, c: x.c } : { t: 'fondo', f, c: /\b(?:tolt|tolgo|prelev|pres[oi]|prendo|ritirat)/.test(toglie ? s : t) && /\b(?:dal|dai|dalle|dall)\b/.test(t) ? -x.c : x.c, d, n: '' };
      return ENTRATA.test(t) ? entrataDa(t, x.c, d) : spesaDa(t, x.c, d);
    });
    return azioni.some(a => a.f) ? { sicuro: azioni.every(a => !a.dubbio), azioni, delMese: /questo mese/.test(s) } : null;
  }

  /* "cambia la pizza a 15 euro", "elimina la benzina di ieri", "ho sbagliato, erano 12 euro": corregge una voce gia scritta */
  function correzione(s, oggi) {
    const imp = trovaImporti(s, true);
    const via = /^(?:no,? |ok,? )?(?:per favore )?(?:elimina|cancella|rimuovi|annulla)\b/.test(s) || (/^(?:togli|leva)\b/.test(s) && !imp.length);
    const muta = /^(?:no,? |ok,? )?(?:correggi|modifica|cambia|sposta)\b|\bho sbagliato\b|\bmi sono sbagliat[oa]\b|\bnon (?:era|erano)\b|\b(?:era|erano|costava)\b.*\bnon \d/.test(s);
    const giaC = !imp.length && (GIA.test(s) || /^(?:metti|segna)\b.*\b(?:tra (?:le|gli|i)|in categoria|come)\b/.test(s));
    if (!via && !muta && !giaC) return null;
    const pv = /spese? previst|totale previsto/.test(s); if (muta && pv && imp.length) return { op: 'previste', c: imp[imp.length - 1].c };
    if (imp.length && !via && (fondoDi(s) || /\bsaldo\b/.test(s)) && !GIA.test(s)) return null;      // cifra di un barattolo o del conto
    const o = { op: via ? 'elimina' : 'cambia', ultima: /\bultim[ao]\b/.test(s), tipo: /\bentrat[ae]\b|\bincass[oi]\b|\bstipendio\b/.test(s) ? 'entrata' : /\bspes[ae]\b/.test(s) ? 'spesa' : null };
    let t = s; if (GIA.test(s)) { o.gia = true; t = t.replace(GIA, ' '); }
    if (!via) {
      const m = t.match(/\b(?:in categoria|nella categoria|categoria|tra (?:le|gli|i|la)|fra (?:le|gli|i|la)|come)\s+([a-z' ]+)$/);
      if (m) { const x = m[1].trim(), c = CATEGORIE.find(c => norm(c.nome).split(/[^a-z]+/).some(w => w.length > 3 && x.includes(w.slice(0, Math.max(4, w.length - 2)))) || x === c.id); o.k = c ? c.id : categoria(x); t = t.slice(0, m.index); }
    }
    const G = "(l'altro ieri|ieri|oggi|" + GIORNI.join('|') + ')', nd = !via && t.match(new RegExp('\\b(?:a|al|alla|era di|erano di|era|di data)\\s+' + G + '\\b'));
    if (nd) { o.d = dataDa(nd[1], oggi); t = t.replace(nd[0], ' '); }
    else if (new RegExp('\\b' + G + '\\b').test(t)) o.del = dataDa(t, oggi);
    if (via) { if (imp.length) o.cerco = imp[0].c; }
    else if (imp.length) { const buoni = imp.filter(x => !/\b(?:da|non|non era|non erano|invece (?:di|che))\s*$/.test(s.slice(0, x.a))); o.c = (buoni.length ? buoni : imp).pop().c; }
    o.parole = t.replace(new RegExp(G, 'g'), ' ').replace(/\b(?:e' )?(elimina|cancella|rimuovi|annulla|togli|leva|correggi|modifica|cambia|sposta|metti|segna|ho|sbagliato|sbagliata|mi|sono|per|favore|no|ok|non|ma|era|erano|costava|invece|che|spes[ae]|entrat[ae]|incass[oi]|voce|importo|prezzo|cifra|data|giorno|categoria|ultim[ao]|fatt[ao]|registrat[ao]|quell[ao]|quest[ao]|euro|cent\w*|il|lo|la|le|i|gli|l|un|una|di|da|del|della|dello|dei|delle|a|ad|al|alla|allo|in|con|e|ed|e'|su|sul|sulla|stat[ao])\b/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
    return o;
  }
  /* La voce di cui parla la correzione: la piu somigliante e, a parita, la piu recente */
  function trovaVoce(st, o) {
    const l = st.items.filter(i => (o.tipo ? i.t === o.tipo : ['spesa', 'entrata', 'fondo'].includes(i.t)) && (!o.del || i.d === o.del) && (!o.cerco || Math.abs(i.c) === o.cerco));
    const rad = w => w.length > 4 ? w.slice(0, -1) : w, voto = i => { const n = norm(i.n), a = norm((i.t === 'spesa' && catById[i.k] ? catById[i.k].nome : '') + ' ' + (i.det || '')); return o.parole.reduce((t, w) => t + (n.includes(rad(w)) ? 3 : a.includes(rad(w)) ? 1 : 0), 0); };
    const v = l.map(i => ({ i, p: o.parole.length ? voto(i) : 1 })).filter(x => x.p > 0);
    const rec = (a, b) => o.ultima || !o.parole.length ? (b.i.at || 0) - (a.i.at || 0) : b.p - a.p || b.i.d.localeCompare(a.i.d) || (b.i.at || 0) - (a.i.at || 0);
    return v.length ? v.sort(rec)[0].i : null;
  }
  // "gia tolti dal saldo": la spesa va in archivio, il saldo non si tocca
  const GIA = /,?\s*\b(?:(?:che|ma|e|pero|l'|li|le|la|lo|sono|era|erano|e'|ho|hai|stat[aeio]|quest[aeio])\s+)*gia (?:stat[aeio] )?(?:(?:scalat|tolt|detratt|levat|sottratt)[aeio]\b(?=\s*(?:$|[,.;]|dal|dai|nel|da quest))(?:\s+(?:dal|nel|dai|da quest[oi])\s*(?:mio )?(?:saldo|conto|soldi)?)?|(?:compres|inclus|contat|conteggiat|calcolat|considerat)[aeio]\b(?:\s+(?:nel|dal)\s*(?:mio )?(?:saldo|conto)?)?)/;

  /* Capisce una frase. sicuro=false: meglio farla leggere all'AI, se c'è. */
  function interpreta(frase, oggi) {
    const r = leggi(frase, oggi), mappa = {};
    for (const w of String(frase || '').toLowerCase().match(/[a-zà-ÿ]+/g) || []) mappa[norm(w)] = w;   // rimette gli accenti
    const acc = t => { const x = t.replace(/[A-Za-z]+/g, w => mappa[w.toLowerCase()] || w); return x ? x[0].toUpperCase() + x.slice(1) : x; };
    r.azioni.forEach(a => { if (a.t === 'spesa') a.n = acc(a.n); });
    if (r.voglia) r.voglia.n = acc(r.voglia.n);
    return r;
  }
  const COMPRA = /\b(spes[oi]|spend\w*|pagat\w*|pago|comprat\w*|compro|scalat\w*|addebit\w*|costat\w*|preso|presa|prelev\w*)\b/;
  function leggi(frase, oggi) {
    const r = leggiFrase(frase, oggi), s = norm(frase), a = r.azioni[0]; if (r.corr || r.voglia || COMPRA.test(s) || !r.azioni.some(x => x.t === 'spesa' && x.dubbio)) return r;
    // il nome di un barattolo con una cifra e nessun acquisto: e' quanto c'e' dentro, non una spesa
    const f = fondoDi(s); if (f && r.azioni.length === 1 && (f !== 'vac' || /\bfondo\b/.test(s))) return { sicuro: true, azioni: [{ t: 'rettf', f, vero: a.c }] };
    // "ci sono", "aggiorna", "saldo": parla di quanto ha, non di un acquisto. Meglio chiedere che inventare una spesa
    return /\b(?:ci sono|c'e|aggiorn\w*|allinea\w*|saldo|conto)\b/.test(s) ? { sicuro: false, azioni: [], domanda: false, cifra: true } : r;
  }
  function leggiFrase(frase, oggi) {
    let s = paroleInCifre(norm(frase)).trim(); const corr = correzione(s, oggi); if (corr) return { sicuro: true, azioni: [], corr };
    const pv = /^(?:le )?spese previste\b|^prevedo di spendere\b/.test(s) && trovaImporti(s, true); if (pv && pv.length === 1) return { sicuro: true, azioni: [], corr: { op: 'previste', c: pv[0].c } };
    if (GIA.test(s)) { const r = leggi(s.replace(GIA, ' ').replace(/\s+/g, ' ').trim(), oggi); r.azioni.forEach(a => { if (a.t !== 'quota' && a.vero == null) a.gia = true; }); return r; }
    const imp = trovaImporti(s);
    const domanda = /\?|^(quanto|quanti|quante|come|cosa|posso|perche|dove|quando|dimmi|aiutami|sto andando)\b/.test(s.trim());
    const voglia = /(vorrei|voglio|sto per|ho voglia|mi viene voglia|stavo per|sono tentat\w)\s+(di\s+)?(compr|prend|acquist|ordin)/.test(s);
    if (voglia) {
      const dopo = s.replace(/^.*?(compr\w*|prend\w*|acquist\w*|ordin\w*)\s*/, '');
      return { sicuro: true, voglia: { n: nota(dopo.replace(/(?:€\s*)?\d[\d.,]*\s*(?:€|euro)?/g, ' ').replace(/\s+(da|a|per)\s*$/, '').replace(/\s+/g, ' ')), c: imp[0] ? imp[0].c : 0 }, azioni: [] };
    }
    if (domanda) return { sicuro: false, azioni: [], domanda };
    const d = dataDa(s, oggi), fr = frasiSaldi(s) || frasiFondi(s, d); if (fr) return fr;
    if (!imp.length) return { sicuro: false, azioni: [], domanda };
    if ((ENTRATA.test(s) || /\baggiung\w*\b.*\b(?:al|sul) (?:mio )?(?:saldo|conto)\b/.test(s)) && imp.length === 1) return { sicuro: true, azioni: [entrataDa(s, imp[0].c, d)] };
    // a chi appartiene il testo: prima dell'importo ("colazione 3 euro") o dopo ("3 euro di colazione")
    const prima = nucleo(s.slice(0, imp[0].a)).length > 0;
    const azioni = imp.map((x, i) => {
      let t;
      if (imp.length === 1) t = s.slice(0, x.a) + ' ' + s.slice(x.b);
      else if (prima) t = s.slice(i ? imp[i - 1].b : 0, x.a) + (i === imp.length - 1 ? ' ' + s.slice(x.b) : '');
      else t = s.slice(x.b, i < imp.length - 1 ? imp[i + 1].a : undefined);
      return spesaDa(t, x.c, d);
    });
    return { sicuro: azioni.every(a => !a.dubbio), azioni };
  }

  /* ---------- conti ----------
     Si parte dai soldi veri: saldo di partenza + entrate - uscite.
     Da lì si toglie ciò che va ancora coperto nel mese (spese fisse e fondi). Il resto è libero. */
  const somma = a => a.reduce((t, x) => t + x.c, 0);
  const fondiAttivi = cfg => cfg.fondi.filter(f => f.on);
  // Rientra nel totale previsto del mese? Lo decide la persona (p), altrimenti casa, abbonamenti e voci che si ripetono.
  const fissa = i => i.t === 'spesa' && (i.p ?? (!!i.r || i.k === 'casa' || i.k === 'abbonamenti'));
  const prevista = (cfg, m) => cfg.previste?.[m] ?? cfg.fisse ?? 0;
  // Quanto la persona vorrebbe mettere nel fondo in quel mese. Finché non lo aggiorna vale l'ultima cifra scritta.
  const quotaMese = (cfg, f, m) => cfg.quote?.[m]?.[f.id] ?? f.mese ?? 0;
  const daAggiornare = (cfg, m) => m !== cfg.partenza.d.slice(0, 7) && (cfg.previste?.[m] == null || fondiAttivi(cfg).some(f => cfg.quote?.[m]?.[f.id] == null));
  const giaPagate = cfg => cfg.partenza.gia ?? Math.max(0, (cfg.fisse || 0) - cfg.partenza.fisse);   // prima di iniziare a usare Tasca
  const viva = i => i.t === 'spesa' && !fissa(i);                          // spesa di tutti i giorni
  const SEGNO = { entrata: 1, spesa: -1, fondo: -1, rett: 1 };

  /* ---------- il saldo ----------
     Quando la persona scrive il saldo vero (rett con v) quella cifra e' il nuovo punto fermo: tutto cio' che era gia' scritto
     e' compreso, e solo quello che si registra dopo la fa salire o scendere. Lo stesso vale per i barattoli (rettf con v). */
  const dopoDi = (i, a) => i.at && a.at ? i.at > a.at : i.d > a.d;
  const fermo = l => l.filter(i => i.v != null).sort((a, b) => (b.at || 0) - (a.at || 0) || b.d.localeCompare(a.d))[0];
  const puntoFermo = (st, d) => fermo(st.items.filter(i => i.t === 'rett' && (!d || i.d <= d)));
  const nelSaldo = (st, i) => { const A = puntoFermo(st); return !!i.gia || i.d < st.cfg.partenza.d || !!(A && !dopoDi(i, A)); };
  // spesa di tutti i giorni che ha fatto scendere il saldo: se era gia' compresa nella cifra scritta a mano non conta due volte
  const scala = (st, i, d) => { const A = puntoFermo(st, d); return viva(i) && !i.gia && i.d >= st.cfg.partenza.d && (!A || dopoDi(i, A)); };
  function soldi(st, d) {
    const P = st.cfg.partenza, A = puntoFermo(st, d);
    return st.items.reduce((t, i) => SEGNO[i.t] && i.v == null && !i.gia && i.d >= P.d && i.d <= d && (!A || dopoDi(i, A)) ? t + SEGNO[i.t] * i.c : t, A ? A.v : P.cassa);
  }

  /* ---------- fino a quando devono bastare i soldi ----------
     cfg.incassi = giorni del mese in cui arrivano i soldi; cfg.fino = { a, dal } se la persona sceglie una data a mano. */
  const fineM = ym => ym + '-' + pad(giorniMese(ym));
  const nelMese = (ym, g) => ym + '-' + pad(Math.min(g, giorniMese(ym)));
  const dista = (a, b) => Math.round((daIso(b) - daIso(a)) / 864e5);
  function dateIncasso(cfg, da, mesi = 3) { const o = []; for (let i = -1; i < mesi; i++) for (const g of [...new Set(cfg.incassi || [])].sort((x, y) => x - y)) o.push(nelMese(piuMesi(da.slice(0, 7), i), g)); return [...new Set(o)].sort(); }
  /* L'incasso previsto a cui corrisponde un'entrata: quello più vicino, entro 7 giorni */
  const incassoDi = (cfg, d) => dateIncasso(cfg, d).filter(x => Math.abs(dista(d, x)) <= 7).sort((x, y) => Math.abs(dista(d, x)) - Math.abs(dista(d, y)))[0];
  function finoA(st, d) {
    const { cfg } = st, entr = st.items.filter(i => i.t === 'entrata' && i.d <= d && i.d >= cfg.partenza.d), F = cfg.fino;
    // la data scelta a mano vale finché non passa o finché non arrivano i soldi che si aspettavano
    if (F && d >= F.dal && d < F.a && !entr.some(i => i.d >= F.dal && dista(i.d, F.a) <= 4)) return F.a;
    if (!cfg.incassi?.length) return fineM(d.slice(0, 7));
    // soldi in ritardo: per qualche giorno si aspetta, senza far partire il periodo nuovo
    const tardi = incassoAtteso(st, d), arrivati = new Set(entr.map(i => incassoDi(cfg, i.d)));
    const pross = dateIncasso(cfg, d, 4).find(x => x > d && !arrivati.has(x)) || fineM(d.slice(0, 7));
    return tardi && piu(d, 10) < pross ? piu(d, 10) : pross;
  }
  /* Un incasso atteso negli ultimi giorni e non ancora registrato */
  function incassoAtteso(st, d) {
    const { cfg } = st; if (!cfg.incassi?.length) return null;
    const x = dateIncasso(cfg, d).filter(x => x <= d && dista(x, d) <= 4 && x > cfg.partenza.d).pop();
    return x && !st.items.some(i => i.t === 'entrata' && i.d >= cfg.partenza.d && i.d <= piu(d, 0) && incassoDi(cfg, i.d) === x) ? x : null;
  }

  /* Fotografia alla data d. prima=true: come stavi prima delle spese vive di quel giorno.
     Da coprire: spese fisse che scadono entro la data H, e fondi. Ogni incasso del mese copre la sua parte dei fondi. */
  function stato(st, d, prima) {
    const { cfg } = st, P = cfg.partenza, ym = d.slice(0, 7), H = finoA(st, d), mIni = P.d.slice(0, 7);
    const val = st.items.filter(i => SEGNO[i.t] && i.d >= P.d && (i.d < d || (i.d === d && !(prima && viva(i)))));
    const cassa = soldi(st, d) + (prima ? somma(st.items.filter(i => i.d === d && scala(st, i, d))) : 0);
    const di = m => val.filter(i => i.d.slice(0, 7) === m), mio = di(ym), elenco = st.items.filter(i => i.t === 'fissa');
    const pagataIn = (v, m) => di(m).some(i => i.r === v.id) || (m === mIni && v.g < +P.d.slice(8));
    const voci = elenco.map(v => ({ ...v, pagata: pagataIn(v, ym) }));
    let serveFisse = 0, dopoFisse = 0, poi = null; const scadenze = [];
    // quanta parte del mese in corso devono coprire i soldi già arrivati: ogni incasso copre la sua
    const inc = dateIncasso(cfg, d, 1).filter(x => x.slice(0, 7) === ym), tardi = incassoAtteso(st, d);
    const parte = !inc.length || (!tardi && H >= fineM(ym)) ? 1 : inc.filter(x => x <= d && x !== tardi).length / inc.length;
    for (let m = ym; m <= H.slice(0, 7); m = piuMesi(m, 1)) {
      const inizioP = m === mIni, conta = elenco.filter(v => !(inizioP && v.g < +P.d.slice(8) && !di(m).some(i => i.r === v.id)));
      for (const v of conta) if (!pagataIn(v, m) && nelMese(m, v.g) <= H) { serveFisse += v.c; scadenze.push({ n: v.n, c: v.c, d: nelMese(m, v.g) }); } else if (m === ym && !pagataIn(v, m)) dopoFisse += v.c;
      // il totale previsto non ha date: lo copre ogni incasso del suo mese. Il mese dopo aspetta i soldi del mese dopo.
      const senzaNome = Math.max(0, prevista(cfg, m) - (inizioP ? giaPagate(cfg) : 0) - somma(conta) - somma(di(m).filter(i => fissa(i) && !i.r)));
      const pezzo = Math.round(senzaNome * (m === ym ? parte : H >= fineM(m) ? 1 : 0)); serveFisse += pezzo; if (m === ym) dopoFisse += senzaNome - pezzo; else if (senzaNome > pezzo) poi = { m, c: senzaNome - pezzo };
    }
    const impegni = [{ id: 'fisse', nome: 'Spese previste', serve: serveFisse, fatto: somma(mio.filter(fissa)), dopo: dopoFisse }];
    // i fondi non stanno qui: quanto si vorrebbe mettere e' solo un'idea. Escono dal saldo quando la persona dice di averli messi.
    const entrato = somma(mio.filter(i => i.t === 'entrata'));
    const attesa = cfg.tipo === 'fissa' && ym !== mIni && !cfg.incassi?.length && !(cfg.fino && H === cfg.fino.a) ? Math.max(0, (cfg.entrata || 0) - entrato) : 0;
    let c = Math.max(0, cassa + attesa);
    for (const x of impegni) { x.coperto = Math.min(c, x.serve); c -= x.coperto; }
    const daCoprire = impegni.reduce((t, x) => t + x.serve, 0), libero = cassa + attesa - daCoprire;
    const giorniMancanti = dista(d, H) + 1;
    return { poi, rimandati: impegni.reduce((t, x) => t + x.dopo, 0), fino: H, scadenze: scadenze.sort((a, b) => a.d.localeCompare(b.d)), cassa, attesa, impegni, daCoprire, scoperto: impegni.reduce((t, x) => t + x.serve - x.coperto, 0), libero, giorniMancanti, quota: Math.floor(libero / giorniMancanti), voci, entrato };
  }
  function mese(st, ym) {
    const del = st.items.filter(i => i.d && i.d.slice(0, 7) === ym), spese = del.filter(i => i.t === 'spesa'), entrate = del.filter(i => i.t === 'entrata');
    return { ym, spese, entrate, entrateTot: somma(entrate), fissePagate: somma(spese.filter(fissa)), versato: somma(del.filter(i => i.t === 'fondo')), vive: somma(spese.filter(viva)) };
  }
  function quadro(st, oggi) {
    const m = mese(st, oggi.slice(0, 7)), s = stato(st, oggi), q = stato(st, oggi, true).quota;
    const spesiOggi = somma(m.spese.filter(i => i.d === oggi && viva(i))), scalati = somma(m.spese.filter(i => i.d === oggi && scala(st, i, oggi)));
    return { ...m, ...s, resta: s.libero, quotaOggi: q, spesiOggi, scalati, oggiResta: q - scalati };
  }
  /* Quale voce fissa sta pagando questa spesa? */
  function trovaFissa(st, n) {
    const a = norm(n).replace(/[^a-z0-9 ]/g, ' ').trim(); if (!a) return null;
    return st.items.find(i => { if (i.t !== 'fissa') return false; const b = norm(i.n).replace(/[^a-z0-9 ]/g, ' ').trim(); return b && (a === b || (' ' + a + ' ').includes(' ' + b + ' ')); }) || null;
  }

  /* Una spesa è evitabile rispetto a quello che la persona ha deciso di concedersi ogni settimana. */
  function evitabile(st, it) {
    if (it.t !== 'spesa' || it.sf || fissa(it)) return { si: false };
    const tol = st.cfg.evit[it.k];
    const nome = (catById[it.k] || catById.altro).nome;
    if (it.e != null) return { si: it.e, scelta: true, perche: it.e ? 'L\'hai segnata tu come evitabile.' : 'L\'hai segnata tu come giusta.' };
    if (tol == null) return { si: false };
    const lun = lunedi(it.d), fine = piu(lun, 6);
    const prima = st.items.filter(x => x.t === 'spesa' && !x.sf && x.k === it.k && x.id !== it.id && x.d >= lun && x.d <= fine && (x.d < it.d || (x.d === it.d && (x.at || 0) < (it.at || 0)))).length;
    if (prima < tol) return { si: false, n: prima + 1, tol, perche: `${nome}: ${prima + 1} di ${tol} previste questa settimana.` };
    return { si: true, n: prima + 1, tol, perche: tol === 0 ? `${nome}: nel tuo budget non è prevista. Se era giusta, tocca e dimmelo.` : `${nome}: è la ${prima + 1}ª della settimana, ne avevi previste ${tol}.` };
  }

  function saldoFondo(st, f) {
    const l = st.items.filter(i => (i.t === 'fondo' || i.t === 'rettf') && i.f === f.id), A = fermo(l);
    return (A ? A.v : f.ini || 0) + somma(l.filter(i => i.v == null && (!A || dopoDi(i, A))));
  }

  /* Giorno buono: hai registrato qualcosa (o "zero spese") e sei rimasto nella quota di quel giorno. */
  function giornoBuono(st, d) {
    if (d < st.cfg.inizio || !st.items.some(i => i.d === d && (i.t === 'spesa' || i.t === 'zero'))) return false;
    const l = st.items.filter(i => i.d === d && scala(st, i, d) && !i.sf), q = stato(st, d, true).quota;
    // con la quota a zero non si chiede l'impossibile: basta non fare spese evitabili
    return q > 0 ? somma(l) <= q : !l.some(i => evitabile(st, i).si);
  }
  function percorso(st, oggi) {
    const serve = st.cfg.sfizio.giorni, ultimo = st.items.filter(i => i.sf).map(i => i.d).sort().pop();
    let da = ultimo || st.cfg.inizio; if (da < piu(oggi, -90)) da = piu(oggi, -90);
    let buoni = 0, serie = 0;
    for (let d = da; d < oggi; d = piu(d, 1)) if (d !== ultimo && giornoBuono(st, d)) buoni++;
    for (let d = piu(oggi, -1); d >= st.cfg.inizio && serie < 90 && giornoBuono(st, d); d = piu(d, -1)) serie++;
    const valore = Math.max(0, Math.min(st.cfg.sfizio.c, stato(st, oggi).libero));
    return { buoni: Math.min(buoni, serve), serve, serie, valore, pronto: buoni >= serve && valore > 0 };
  }

  function settimana(st, oggi) {
    const conta = (a, b) => { const l = st.items.filter(i => i.t === 'spesa' && i.d >= a && i.d <= b && evitabile(st, i).si); return { n: l.length, c: somma(l) }; };
    const lun = lunedi(oggi), diff = Math.round((daIso(oggi) - daIso(lun)) / 864e5);
    return { ora: conta(lun, oggi), prima: conta(piu(lun, -7), piu(lun, -7 + diff)), confrontabile: st.cfg.inizio <= piu(lun, -7) };
  }
  const rinunce = st => somma(st.items.filter(i => i.t === 'voglia' && i.s === 'rinuncia'));

  const euro = (c, sec) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always', minimumFractionDigits: sec === 0 || c % 100 === 0 ? 0 : 2, maximumFractionDigits: sec === 0 ? 0 : 2 }).format(c / 100);

  const giorno = d => daIso(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });

  /* Il messaggio del giorno: sempre un dato vero, mai un complimento a vuoto. */
  function messaggio(st, oggi) {
    const m = quadro(st, oggi), p = percorso(st, oggi), w = settimana(st, oggi), dom = m.giorniMancanti > 1 ? Math.max(0, Math.floor(m.libero / (m.giorniMancanti - 1))) : null;
    if (m.scoperto > 0) return { tono: 'attento', t: `Mancano ${euro(m.scoperto)} per le spese previste`, x: `Sul conto hai ${euro(m.cassa)}, le spese previste da pagare entro il ${giorno(m.fino)} sono ${euro(m.daCoprire)}. Se la cifra è troppo alta, modificala.` };
    if (m.oggiResta < 0) return { tono: 'neutro', t: `Oggi hai speso ${euro(m.scalati)}`, x: `Sul conto restano ${euro(m.cassa)}.${dom != null ? ` Da domani sono circa ${euro(dom)} al giorno fino al ${giorno(m.fino)}.` : ''}` };
    if (p.pronto) return { tono: 'festa', t: 'Te lo sei guadagnato', x: `${p.serve} giorni nel budget: hai ${euro(p.valore)} per uno sfizio, senza sensi di colpa. Ci stanno nel budget del mese.` };
    if (p.serie >= 3) return { tono: 'bene', t: `Stai andando bene: ${p.serie} giorni di fila`, x: `Spendi meno della media da ${p.serie} giorni. Oggi hai ancora ${euro(m.oggiResta)}.` };
    if (w.confrontabile && w.prima.c > w.ora.c && w.prima.c > 0) return { tono: 'bene', t: 'Meglio della settimana scorsa', x: `Spese evitabili: ${euro(w.ora.c)} contro ${euro(w.prima.c)} a questo punto della settimana scorsa.` };
    if (w.ora.n >= 3) return { tono: 'attento', t: `${w.ora.n} spese evitabili questa settimana`, x: `In tutto ${euro(w.ora.c)}. Scegline una sola da saltare nei prossimi giorni: basta quella.` };
    if (p.serie > 0) return { tono: 'bene', t: 'Ieri sei rimasto nel budget', x: `Ancora ${Math.max(1, p.serve - p.buoni)} ${p.serve - p.buoni === 1 ? 'giorno buono' : 'giorni buoni'} e ti sblocchi uno sfizio da ${euro(st.cfg.sfizio.c, 0)}.` };
    return { tono: 'neutro', t: m.spesiOggi ? 'Oggi tutto nella norma' : 'Oggi si parte puliti', x: `Hai ${euro(m.resta)} per ${m.giorniMancanti} ${m.giorniMancanti === 1 ? 'giorno' : 'giorni'}, fino al ${giorno(m.fino)}.` };
  }

  /* Il premio: scatta la mattina dopo l'ultimo giorno buono che mancava, e si ripete dopo 3 e 7 giorni se non lo prendi. */
  const alle = (d, h) => { const x = daIso(d); x.setHours(h, 0, 0, 0); return +x; };
  function premio(st, oggi) {
    const p = percorso(st, oggi), ultimo = st.items.filter(i => i.sf).map(i => i.d).sort().pop(), da = ultimo || st.cfg.inizio; let n = 0, giornoP = null;
    if (p.valore <= 0) return null;
    for (let d = da < piu(oggi, -90) ? piu(oggi, -90) : da; d <= oggi && !giornoP; d = piu(d, 1)) if (d !== ultimo && giornoBuono(st, d) && ++n >= p.serve) giornoP = piu(d, 1);
    return giornoP && { id: da, valore: p.valore, serve: p.serve, quando: [0, 3, 7].map(x => alle(piu(giornoP, x), 10)) };
  }
  /* Tutto quello che serve alle notifiche, calcolato dai dati: lo usano la pagina e il servizio in sottofondo */
  function avvisi(st, ora = Date.now()) {
    const o = iso(new Date(ora)), m = quadro(st, o), g = messaggio(st, o), pr = premio(st, o);
    const voglie = st.items.filter(i => i.t === 'voglia' && i.s === 'attesa').map(i => ({ id: i.id, n: i.n, c: i.c ? euro(i.c) : '', fino: i.fino }));
    const riga = m.spesiOggi ? `Oggi hai speso ${euro(m.spesiOggi)}. ` + (m.oggiResta >= 0 ? `Sei nel budget, avanzano ${euro(m.oggiResta)}.` : `Sul conto restano ${euro(m.cassa)}.`) : 'Oggi nessuna spesa di tutti i giorni.', nuovo = daAggiornare(st.cfg, o.slice(0, 7)) ? ' È un mese nuovo: aggiorna spese previste e fondi.' : '';
    return { segnato: st.items.some(i => i.d === o && (i.t === 'spesa' || i.t === 'zero')), sera: { t: g.t, x: riga + nuovo }, voglie,
      premio: pr && { ...pr, t: `${pr.serve} giorni nel budget: puoi premiarti`, x: `Hai ${euro(pr.valore)} per uno sfizio, senza sensi di colpa.${st.cfg.obiettivo ? ` Il tuo obiettivo resta al sicuro: ${st.cfg.obiettivo}.` : ''}` },
      quando: [...voglie.map(v => v.fino), ...(pr ? pr.quando : [])].filter(x => x > ora).sort((a, b) => a - b) };
  }

  root.Tasca = { nelSaldo, trovaVoce, puntoFermo, quotaMese, daAggiornare, premio, avvisi, prevista, giaPagate, finoA, dateIncasso, incassoAtteso, giorno, dista, fineM, CATEGORIE, catById, LIVELLI, UMORI, tolleranze, iso, daIso, piu, piuMesi, lunedi, giorniMese, interpreta, categoria, inCent, mese, stato, quadro, viva, fissa, trovaFissa, norm, evitabile, saldoFondo, percorso, settimana, rinunce, messaggio, euro, somma, fondiAttivi, giornoBuono };
})(typeof globalThis !== 'undefined' ? globalThis : this);
