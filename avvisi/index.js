/* Tasca: la sveglia delle notifiche.
   Qui arrivano solo l'indirizzo tecnico del telefono e gli orari. Mai nomi, spese o importi:
   il testo della notifica lo scrive il telefono con i dati che ha già. */
const SITO = 'https://emilianodellacortemicasas-ai.github.io';
const PUSH = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const testo = s => b64(new TextEncoder().encode(s));
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

let pronto = null;
function prepara(db) {
  return pronto ||= (async () => {
    await db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS tel (e TEXT PRIMARY KEY, ora INTEGER, tz TEXT, ult TEXT, prova INTEGER DEFAULT 0, visto INTEGER)'),
      db.prepare('CREATE TABLE IF NOT EXISTS una (e TEXT, q INTEGER, PRIMARY KEY (e, q))'),
      db.prepare('CREATE INDEX IF NOT EXISTS una_q ON una (q)'),
      db.prepare('CREATE TABLE IF NOT EXISTS chiavi (id INTEGER PRIMARY KEY, pub TEXT, priv TEXT)')
    ]);
    let k = await db.prepare('SELECT pub, priv FROM chiavi WHERE id = 1').first();
    if (!k) {
      const c = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
      await db.prepare('INSERT OR IGNORE INTO chiavi VALUES (1, ?, ?)').bind(b64(await crypto.subtle.exportKey('raw', c.publicKey)), JSON.stringify(await crypto.subtle.exportKey('jwk', c.privateKey))).run();
      k = await db.prepare('SELECT pub, priv FROM chiavi WHERE id = 1').first();
    }
    return { pub: k.pub, priv: await crypto.subtle.importKey('jwk', JSON.parse(k.priv), EC, false, ['sign']) };
  })().catch(e => { pronto = null; throw e; });
}

async function suona(db, k, e, firme = {}) {
  const aud = new URL(e).origin;
  if (!firme[aud]) {
    const t = testo('{"typ":"JWT","alg":"ES256"}') + '.' + testo(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: SITO + '/tasca-app/' }));
    firme[aud] = t + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.priv, new TextEncoder().encode(t)));
  }
  const r = await fetch(e, { method: 'POST', headers: { Authorization: `vapid t=${firme[aud]}, k=${k.pub}`, TTL: '43200', Urgency: 'high' } }).catch(() => null);
  if (r && (r.status === 404 || r.status === 410)) await db.batch([db.prepare('DELETE FROM tel WHERE e = ?').bind(e), db.prepare('DELETE FROM una WHERE e = ?').bind(e)]);
  else if (!r || !r.ok) console.log('invio non riuscito', aud, r?.status, r ? (await r.text()).slice(0, 200) : '');
  return r ? r.status : 0;
}

const locale = tz => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); return { d: `${p.year}-${p.month}-${p.day}`, m: +p.hour * 60 + +p.minute }; };

export async function giro(env) {
  const db = env.DB, k = await prepara(db), ora = Date.now(), chi = new Set(), firme = {};
  const una = (await db.prepare('SELECT DISTINCT e FROM una WHERE q <= ? LIMIT 20').bind(ora).all()).results; una.forEach(x => chi.add(x.e));
  const fusi = (await db.prepare('SELECT DISTINCT tz FROM tel WHERE ora IS NOT NULL').all()).results, segna = [];
  for (const { tz } of fusi) {
    const l = locale(tz);
    // solo entro un'ora dall'orario scelto: meglio saltare un avviso che mandarlo in piena notte
    for (const { e } of (await db.prepare("SELECT e FROM tel WHERE tz = ? AND ora <= ? AND ora > ? AND (ult IS NULL OR ult <> ?) LIMIT 20").bind(tz, l.m, l.m - 60, l.d).all()).results) { chi.add(e); segna.push(db.prepare('UPDATE tel SET ult = ? WHERE e = ?').bind(l.d, e)); }
  }
  if (!chi.size) return 0;
  // prima si segna, poi si invia: così nessuno riceve due volte lo stesso avviso
  await db.batch([...segna, ...una.map(x => db.prepare('DELETE FROM una WHERE e = ? AND q <= ?').bind(x.e, ora))]);
  for (const e of chi) await suona(db, k, e, firme);
  return chi.size;
}

export default {
  async scheduled(_, env, ctx) { ctx.waitUntil(giro(env)); },
  async fetch(req, env) {
    const h = { 'Access-Control-Allow-Origin': env.ORIGINE || SITO, 'Access-Control-Allow-Headers': 'content-type', 'Content-Type': 'application/json', Vary: 'Origin' };
    const dai = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: h });
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    const via = new URL(req.url).pathname, db = env.DB;
    try {
      const k = await prepara(db);
      if (via === '/chiave') return dai({ chiave: k.pub });
      if (req.method !== 'POST') return dai({ servizio: 'Tasca avvisi' });
      const t = await req.text(); if (t.length > 6000) return dai({ errore: 'troppo lungo' }, 413);
      let b; try { b = JSON.parse(t); } catch { return dai({ errore: 'richiesta non valida' }, 400); }
      const e = b?.endpoint; if (typeof e !== 'string' || e.length > 1500 || !(PUSH.test(e) || (env.FINTO && e.startsWith(env.FINTO)))) return dai({ errore: 'indirizzo non valido' }, 400);
      if (via === '/iscrivi') {
        const ora = Number.isInteger(b.ora) && b.ora >= 0 && b.ora < 1440 ? b.ora : null; let tz = 'Europe/Rome'; try { new Intl.DateTimeFormat('it', { timeZone: b.tz }); if (typeof b.tz === 'string') tz = b.tz; } catch { }
        const c = await db.prepare('SELECT COUNT(*) AS n FROM tel').first(); if (c.n >= 500 && !await db.prepare('SELECT 1 FROM tel WHERE e = ?').bind(e).first()) return dai({ errore: 'posti finiti' }, 429);
        // se l'orario di oggi è già passato si comincia da domani
        const l = locale(tz), ult = ora != null && ora <= l.m ? l.d : null;
        await db.prepare('INSERT INTO tel (e, ora, tz, ult, visto) VALUES (?, ?, ?, ?, ?) ON CONFLICT(e) DO UPDATE SET ult = CASE WHEN tel.ora IS excluded.ora THEN tel.ult ELSE excluded.ult END, ora = excluded.ora, tz = excluded.tz, visto = excluded.visto').bind(e, ora, tz, ult, Date.now()).run();
        return dai({ ok: true });
      }
      const tel = await db.prepare('SELECT prova FROM tel WHERE e = ?').bind(e).first(); if (!tel) return dai({ errore: 'telefono non iscritto' }, 404);
      if (via === '/avvisi') {
        const q = [...new Set((Array.isArray(b.quando) ? b.quando : []).filter(x => Number.isInteger(x) && x > Date.now() - 6e4 && x < Date.now() + 40 * 864e5))].slice(0, 30);
        await db.batch([db.prepare('DELETE FROM una WHERE e = ?').bind(e), ...q.map(x => db.prepare('INSERT INTO una VALUES (?, ?)').bind(e, x))]); return dai({ ok: true, n: q.length });
      }
      if (via === '/prova') { if (Date.now() - tel.prova < 10000) return dai({ errore: 'aspetta qualche secondo' }, 429); await db.prepare('UPDATE tel SET prova = ? WHERE e = ?').bind(Date.now(), e).run(); const s = await suona(db, k, e); return dai({ ok: s >= 200 && s < 300, stato: s }); }
      if (via === '/esci') { await db.batch([db.prepare('DELETE FROM tel WHERE e = ?').bind(e), db.prepare('DELETE FROM una WHERE e = ?').bind(e)]); return dai({ ok: true }); }
      return dai({ errore: 'non trovato' }, 404);
    } catch (x) { console.log(x?.stack || x); return dai({ errore: 'servizio non disponibile' }, 500); }
  }
};
