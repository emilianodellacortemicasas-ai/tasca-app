/* Tasca: la sveglia delle notifiche.
   Qui arrivano solo l'indirizzo tecnico del telefono e gli orari. Mai nomi, spese o importi:
   il testo della notifica lo scrive il telefono con i dati che ha già. */
const SITO = 'https://emilianodellacortemicasas-ai.github.io';
const PUSH = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const testo = s => b64(new TextEncoder().encode(s));
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

let chiavi = null;
async function prendiChiavi(kv) {
  if (chiavi) return chiavi;
  let k = await kv.get('chiavi', 'json');
  if (!k) {
    const c = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
    k = { pub: b64(await crypto.subtle.exportKey('raw', c.publicKey)), priv: await crypto.subtle.exportKey('jwk', c.privateKey) };
    await kv.put('chiavi', JSON.stringify(k));
  }
  return chiavi = { pub: k.pub, priv: await crypto.subtle.importKey('jwk', k.priv, EC, false, ['sign']) };
}
const nome = async e => 'tel:' + b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e)));

async function suona(kv, k, e, firme = {}) {
  const aud = new URL(e).origin;
  if (!firme[aud]) {
    const t = testo('{"typ":"JWT","alg":"ES256"}') + '.' + testo(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: SITO + '/tasca-app/' }));
    firme[aud] = t + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.priv, new TextEncoder().encode(t)));
  }
  const r = await fetch(e, { method: 'POST', headers: { Authorization: `vapid t=${firme[aud]}, k=${k.pub}`, TTL: '43200', Urgency: 'high' } }).catch(() => null);
  if (r && (r.status === 404 || r.status === 410)) await kv.delete(await nome(e));
  else if (!r || !r.ok) console.log('invio non riuscito', aud, r?.status, r ? (await r.text()).slice(0, 200) : '');
  return r ? r.status : 0;
}

/* Prossima volta che nel fuso della persona saranno le "ora" (minuti dalla mezzanotte) */
function prossimaSera(ora, tz, da = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(da)).map(x => [x.type, x.value]));
  let d = ora - (+p.hour * 60 + +p.minute); if (d <= 0) d += 1440;
  return Math.floor(da / 6e4) * 6e4 + d * 6e4;
}
/* Una scheda per telefono: { e, ora, tz, sera, una: [orari] }. In "metadata" il prossimo orario, così il giro legge solo chi serve. */
const metti = async (kv, t) => { const p = Math.min(t.sera ?? Infinity, ...t.una); await kv.put(await nome(t.e), JSON.stringify(t), { metadata: { p: isFinite(p) ? p : 0 }, expirationTtl: 180 * 86400 }); };

export async function giro(env) {
  const kv = env.KV, ora = Date.now(), { keys } = await kv.list({ prefix: 'tel:', limit: 1000 });
  const chi = keys.filter(x => x.metadata?.p && x.metadata.p <= ora).sort((a, b) => a.metadata.p - b.metadata.p).slice(0, 12); if (!chi.length) return;
  const k = await prendiChiavi(kv), firme = {};
  for (const { name } of chi) {
    const t = await kv.get(name, 'json'); if (!t) continue;
    // entro un'ora dall'orario: meglio saltare un avviso che mandarlo in piena notte
    const una = t.una.filter(x => x <= ora), sera = t.sera && t.sera <= ora && ora - t.sera < 36e5;
    t.una = t.una.filter(x => x > ora); if (t.sera && t.sera <= ora) t.sera = prossimaSera(t.ora, t.tz);
    await metti(kv, t);                              // prima si segna, poi si invia: mai due volte
    if (una.length || sera) await suona(kv, k, t.e, firme);
  }
}

export default {
  async scheduled(_, env, ctx) { ctx.waitUntil(giro(env)); },
  async fetch(req, env) {
    const h = { 'Access-Control-Allow-Origin': env.ORIGINE || SITO, 'Access-Control-Allow-Headers': 'content-type', 'Content-Type': 'application/json', Vary: 'Origin' };
    const dai = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: h }), via = new URL(req.url).pathname, kv = env.KV;
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    try {
      if (via === '/chiave') return dai({ chiave: (await prendiChiavi(kv)).pub });
      if (req.method !== 'POST') return dai({ servizio: 'Tasca avvisi' });
      const x = await req.text(); if (x.length > 6000) return dai({ errore: 'troppo lungo' }, 413);
      let b; try { b = JSON.parse(x); } catch { return dai({ errore: 'richiesta non valida' }, 400); }
      const e = b?.endpoint; if (typeof e !== 'string' || e.length > 1500 || !(PUSH.test(e) || (env.FINTO && e.startsWith(env.FINTO)))) return dai({ errore: 'indirizzo non valido' }, 400);
      if (via === '/stato') {
        const ora = Number.isInteger(b.ora) && b.ora >= 0 && b.ora < 1440 ? b.ora : null; let tz = 'Europe/Rome'; try { if (typeof b.tz === 'string') { new Intl.DateTimeFormat('it', { timeZone: b.tz }); tz = b.tz; } } catch { }
        const una = [...new Set((Array.isArray(b.quando) ? b.quando : []).filter(q => Number.isInteger(q) && q > Date.now() - 6e4 && q < Date.now() + 40 * 864e5))].slice(0, 30);
        await metti(kv, { e, ora, tz, sera: ora == null ? null : prossimaSera(ora, tz), una }); return dai({ ok: true, n: una.length });
      }
      if (via === '/prova') { const s = await suona(kv, await prendiChiavi(kv), e); return dai({ ok: s >= 200 && s < 300, stato: s }); }
      if (via === '/esci') { await kv.delete(await nome(e)); return dai({ ok: true }); }
      return dai({ errore: 'non trovato' }, 404);
    } catch (x) { console.log(x?.stack || x); return dai({ errore: 'servizio non disponibile' }, 500); }
  }
};
