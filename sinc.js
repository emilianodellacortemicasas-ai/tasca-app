/* Tasca: sincronizzazione cifrata tra i dispositivi della stessa persona.
   Registro: { id: [quando, dati | null] }. Vince sempre la modifica più recente di ogni voce; null = eliminata.
   Usato sia dalla pagina sia dal servizio che mostra le notifiche. */
(function (root) {
  'use strict';
  const SRV = 'https://tasca-avvisi.emilianodc-myedu.workers.dev', ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', te = new TextEncoder();
  const nuovoCodice = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => ABC[x & 31]).join('').match(/.{4}/g).join('-');
  const codice = t => { const s = String(t || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, ''); return s.length === 16 && [...s].every(x => ABC.includes(x)) ? s.match(/.{4}/g).join('-') : null; };
  async function chiavi(cod) {
    const base = await crypto.subtle.importKey('raw', te.encode(cod.replace(/-/g, '')), 'HKDF', false, ['deriveBits', 'deriveKey']), h = i => ({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('tasca-sinc-1'), info: te.encode(i) });
    const id = [...new Uint8Array(await crypto.subtle.deriveBits(h('id'), base, 128))].map(x => x.toString(16).padStart(2, '0')).join('');
    return { id, k: await crypto.subtle.deriveKey(h('dati'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
  }
  const inB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const daB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  async function cifra(ch, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ch.k, te.encode(JSON.stringify(o)))), u = new Uint8Array(12 + c.length); u.set(iv); u.set(c, 12); return inB64(u); }
  async function decifra(ch, t) { const u = daB64(t); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, ch.k, u.subarray(12)))); }
  async function chiama(via, corpo, ms = 15000) {
    const a = new AbortController(), t = setTimeout(() => a.abort(), ms);
    try { const x = await fetch(SRV + via, { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo), signal: a.signal }), j = await x.json(); if (!x.ok) throw Object.assign(new Error(j.errore), { stato: x.status }); return j; } finally { clearTimeout(t); }
  }
  /* Copie depositate dagli altri dispositivi, saltando quelle già viste (ho = { posto: versione }) */
  async function scarica(ch, ho = {}, ms) {
    const { posti } = await chiama('/sinc/leggi', { id: ch.id, ho }, ms), o = [];
    for (const x of posti) { if (!x.c) { o.push({ p: x.p, v: x.v }); continue; } try { const d = await decifra(ch, x.c); if (d && typeof d.r === 'object') o.push({ p: x.p, v: x.v, dev: d.dev, r: d.r }); } catch { /* copia illeggibile: la ignoro */ } }
    return o;
  }
  async function deposita(ch, p, dev, r) { const v = Date.now(); await chiama('/sinc/scrivi', `${ch.id} ${p} ${v}\n${await cifra(ch, { dev, r })}`); return v; }
  const TIPI = ['spesa', 'entrata', 'fondo', 'rett', 'fissa', 'voglia', 'zero', 'rettf'];
  const buona = (id, v) => /^[\w-]{1,40}$/.test(id) && Array.isArray(v) && Number.isFinite(v[0]) && (v[1] === null || (typeof v[1] === 'object' && (id === 'config' ? Array.isArray(v[1].fondi) : TIPI.includes(v[1].t))));
  /* Porta in "mio" ciò che è più recente in "altro". Restituisce gli id cambiati. */
  function unisci(mio, altro) {
    const c = [];
    for (const [id, v] of Object.entries(altro)) {
      if (!buona(id, v)) continue; const m = mio[id];
      // a parità di istante decide il contenuto, così tutti i dispositivi scelgono lo stesso
      if (!m || v[0] > m[0] || (v[0] === m[0] && JSON.stringify(v[1]) > JSON.stringify(m[1]))) { if (!m || JSON.stringify(m[1]) !== JSON.stringify(v[1])) c.push(id); mio[id] = v; }
    }
    return c;
  }
  const inStato = r => { const st = { cfg: r.config?.[1] || null, items: [] }; for (const [id, [, d]] of Object.entries(r)) if (id !== 'config' && d) st.items.push({ ...d, id }); return st; };
  root.TascaSinc = { nuovoCodice, codice, chiavi, cifra, decifra, chiama, scarica, deposita, unisci, inStato };
})(typeof globalThis !== 'undefined' ? globalThis : self);
