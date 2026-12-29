// Notificações no celular (Web Push), sem serviço pago nem biblioteca.
// Pedidos (POST, com o login de quem chama):
//   { acao: 'chave' }                              -> { publica } (cria o par de chaves na primeira vez)
//   { acao: 'avisar', tipo: 'aviso' | 'atividade', id }  -> só o professor; { enviadas, total }
//   { acao: 'testar' }                             -> manda um teste para os aparelhos de quem chamou
// Publicar: Supabase > Edge Functions > nome "push" > colar este arquivo.

const URL_SB = Deno.env.get('SUPABASE_URL')!;
const SITE = 'https://biologando.github.io';
const segredo = (): string => {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; if (k) return k; } catch { /* usa a chave antiga */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
};
const CORS = {
  'Access-Control-Allow-Origin': SITE,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---------- Banco ----------
async function banco(caminho: string, opc: RequestInit = {}) {
  const k = segredo();
  const headers: Record<string, string> = { apikey: k, 'Content-Type': 'application/json', ...(opc.headers as Record<string, string> || {}) };
  if (!k.startsWith('sb_')) headers.Authorization = `Bearer ${k}`;
  const r = await fetch(`${URL_SB}/rest/v1/${caminho}`, { ...opc, headers });
  if (!r.ok) throw new Error(`banco ${r.status}: ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
// Pergunta ao banco com o login de quem chamou (o banco confere o login)
async function comoUsuario(req: Request, funcao: string) {
  const auth = req.headers.get('Authorization'), apikey = req.headers.get('apikey');
  if (!auth || !apikey) return null;
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${funcao}`, {
    method: 'POST', body: '{}', headers: { apikey, Authorization: auth, 'Content-Type': 'application/json' },
  });
  return r.ok ? await r.json() : null;
}

// ---------- Criptografia (RFC 8291 e RFC 8292) ----------
const txt = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const junta = (...ps: Uint8Array[]) => {
  const r = new Uint8Array(ps.reduce((n, p) => n + p.length, 0));
  let i = 0; for (const p of ps) { r.set(p, i); i += p.length; }
  return r;
};
async function hkdf(sal: Uint8Array, chave: Uint8Array, info: Uint8Array, bytes: number) {
  const k = await crypto.subtle.importKey('raw', chave, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, k, bytes * 8));
}
async function cifrar(texto: string, p256dh: string, auth: string) {
  const pubAparelho = deB64(p256dh);
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const pubNossa = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const chAparelho = await crypto.subtle.importKey('raw', pubAparelho, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: chAparelho }, par.privateKey, 256));
  const ikm = await hkdf(deB64(auth), comum, junta(txt.encode('WebPush: info\0'), pubAparelho, pubNossa), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, txt.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sal, ikm, txt.encode('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const corpo = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, junta(txt.encode(texto), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, pubNossa.length]), pubNossa, corpo);
}

type Chaves = { push_publica: string; push_privada: JsonWebKey };
async function lerChaves(): Promise<Chaves> {
  const [linha] = await banco('config_privada?id=eq.1&select=push_publica,push_privada');
  if (linha?.push_publica && linha?.push_privada) return linha;
  if (!linha) await banco('config_privada?on_conflict=id', { method: 'POST', body: '{"id":1}', headers: { Prefer: 'resolution=ignore-duplicates' } });
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']) as CryptoKeyPair;
  const novas = { push_publica: b64(await crypto.subtle.exportKey('raw', par.publicKey)), push_privada: await crypto.subtle.exportKey('jwk', par.privateKey) };
  // só grava se ainda estiver vazio: se dois pedidos chegarem juntos, vale o primeiro
  await banco('config_privada?id=eq.1&push_publica=is.null', { method: 'PATCH', body: JSON.stringify(novas) });
  return (await banco('config_privada?id=eq.1&select=push_publica,push_privada'))[0];
}
async function assinar(origem: string, ch: Chaves) {
  const k = await crypto.subtle.importKey('jwk', ch.push_privada, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const parte = (o: unknown) => b64(txt.encode(JSON.stringify(o)));
  const base = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: origem, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE })}`;
  const ass = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, txt.encode(base));
  return `vapid t=${base}.${b64(ass)}, k=${ch.push_publica}`;
}

// ---------- Envio ----------
type Inscricao = { endpoint: string; p256dh: string; auth: string };
async function enviar(ins: Inscricao[], aviso: Record<string, unknown>) {
  const ch = await lerChaves(), texto = JSON.stringify(aviso);
  const assinaturas = new Map<string, Promise<string>>();
  let enviadas = 0;
  const um = async (i: Inscricao) => {
    try {
      const origem = new URL(i.endpoint).origin;
      if (!assinaturas.has(origem)) assinaturas.set(origem, assinar(origem, ch));
      const r = await fetch(i.endpoint, {
        method: 'POST', body: await cifrar(texto, i.p256dh, i.auth), signal: AbortSignal.timeout(15000),
        headers: { Authorization: await assinaturas.get(origem)!, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '172800', Urgency: 'high' },
      });
      await r.body?.cancel();
      if (r.ok) enviadas++;
      // o aluno desligou as notificações ou trocou de aparelho
      else if (r.status === 404 || r.status === 410) await banco(`push_inscricoes?endpoint=eq.${encodeURIComponent(i.endpoint)}`, { method: 'DELETE' });
      else console.error('push', origem, r.status);
    } catch (e) { console.error('push', (e as Error).message); }
  };
  for (let k = 0; k < ins.length; k += 40) await Promise.all(ins.slice(k, k + 40).map(um));
  return { enviadas, total: ins.length };
}
async function inscricoes(filtro: string) {
  const todas: Inscricao[] = [];
  for (let de = 0; ; de += 500) {
    const p = await banco(`push_inscricoes?select=endpoint,p256dh,auth,perfis!inner(id)&perfis.aprovado=is.true${filtro}&order=endpoint&limit=500&offset=${de}`);
    todas.push(...p);
    if (p.length < 500) return todas;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const p = await req.json().catch(() => ({}));
    if (p.acao === 'chave') {
      if (await comoUsuario(req, 'meu_perfil_aprovado') !== true) return json({ erro: 'Entre no site primeiro.' }, 403);
      return json({ publica: (await lerChaves()).push_publica });
    }
    if (p.acao === 'testar') {
      const eu = await comoUsuario(req, 'push_quem_sou');
      if (typeof eu !== 'string') return json({ erro: 'Entre no site primeiro.' }, 403);
      return json(await enviar(await inscricoes(`&aluno_id=eq.${encodeURIComponent(eu)}`),
        { titulo: 'Biologando', corpo: 'Deu certo! As notificações chegam neste aparelho.', tag: 'teste', aba: '' }));
    }
    if (p.acao === 'avisar') {
      if (await comoUsuario(req, 'is_professor') !== true) return json({ erro: 'Apenas o professor.' }, 403);
      const id = Number(p.id);
      if (!Number.isSafeInteger(id)) return json({ erro: 'Pedido inválido.' }, 400);
      const alunos = '&perfis.papel=eq.aluno', turma = (t: string | null) => t ? `&perfis.turma=eq.${encodeURIComponent(t)}` : '';
      if (p.tipo === 'aviso') {
        const [n] = await banco(`notificacoes?id=eq.${id}`);
        if (!n) return json({ erro: 'Aviso não encontrado.' }, 404);
        const quem = n.aluno_id ? `&aluno_id=eq.${n.aluno_id}` : turma(n.destino_turma);
        const quando = n.data_evento ? `${n.data_evento.slice(8, 10)}/${n.data_evento.slice(5, 7)}` : '';
        return json(await enviar(await inscricoes(alunos + quem),
          { titulo: n.titulo, corpo: [quando && `Dia ${quando}.`, (n.mensagem || '').slice(0, 300)].filter(Boolean).join(' '), tag: `aviso-${id}`, aba: 'notificacoes' }));
      }
      if (p.tipo === 'atividade') {
        const [a] = await banco(`atividades?id=eq.${id}&publicada=is.true&select=titulo,tipo,turma,prazo,moedas`);
        if (!a) return json({ erro: 'Atividade não encontrada.' }, 404);
        const prazo = a.prazo ? `Prazo: ${a.prazo.slice(8, 10)}/${a.prazo.slice(5, 7)}. ` : '';
        return json(await enviar(await inscricoes(alunos + turma(a.turma)),
          { titulo: `${a.tipo === 'prova' ? 'Nova prova' : 'Nova atividade'}: ${a.titulo}`, corpo: `${prazo}Vale até ${a.moedas} sinapses.`, tag: `atividade-${id}`, aba: 'atividades' }));
      }
    }
    return json({ erro: 'Pedido inválido.' }, 400);
  } catch (e) {
    console.error((e as Error).message);
    return json({ erro: 'Não foi possível enviar a notificação.' }, 500);
  }
});
