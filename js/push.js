// Notificações no celular, mesmo com o site fechado (Web Push).
import { sb, q } from './util.js';

const ehIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const temPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function chamar(corpo) {
  const { data, error } = await sb.functions.invoke('push', { body: corpo });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.erro || 'Não foi possível falar com o serviço de notificações.');
  return data;
}
const inscricaoAtual = async () => temPush ? (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) || null : null;
async function guardar(ins) {
  const j = ins.toJSON();
  await q(sb.rpc('push_ligar', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }));
}

// 'ligado' | 'desligado' | 'bloqueado' | 'instalar' (iPhone fora do aplicativo) | 'sem-suporte'
export async function estadoPush() {
  if (!temPush) return ehIphone && !instalado ? 'instalar' : 'sem-suporte';
  if (Notification.permission === 'denied') return 'bloqueado';
  return Notification.permission === 'granted' && await inscricaoAtual() ? 'ligado' : 'desligado';
}

export async function ligarPush() {
  // a permissão precisa ser pedida logo no toque, antes de qualquer espera
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notificações não ativadas. Dá para mudar nas configurações do navegador.');
  const { publica } = await chamar({ acao: 'chave' });
  const chave = Uint8Array.from(atob(publica.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const reg = await navigator.serviceWorker.ready;
  const opc = { userVisibleOnly: true, applicationServerKey: chave };
  let ins;
  try { ins = await reg.pushManager.subscribe(opc); }
  catch { await (await reg.pushManager.getSubscription())?.unsubscribe(); ins = await reg.pushManager.subscribe(opc); }
  await guardar(ins);
}

// Ao abrir o site: renova o registro deste aparelho para a conta que entrou.
export async function renovarPush() {
  try { const ins = await inscricaoAtual(); if (ins) await guardar(ins); return !!ins; } catch { return false; }
}

// Ao sair da conta: este aparelho para de receber os avisos dela.
export async function desligarPush() {
  try {
    const ins = await inscricaoAtual(); if (!ins) return;
    await sb.rpc('push_desligar', { p_endpoint: ins.endpoint });
    await ins.unsubscribe();
  } catch { /* sair não pode falhar por causa disso */ }
}

export const testarPush = () => chamar({ acao: 'testar' });

// Professor: avisa os alunos. Devolve o final da mensagem que aparece na tela.
export async function avisarCelulares(tipo, id) {
  try {
    const r = await chamar({ acao: 'avisar', tipo, id });
    return r.total ? ` Notificação enviada para ${r.enviadas} aparelho(s).` : ' Nenhum aluno ativou as notificações ainda.';
  } catch { return ' A notificação no celular não saiu, mas os alunos veem no site.'; }
}
