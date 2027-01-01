import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, DOMINIO_LOGIN } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
export const emailDe = (login) => `${login.trim().toLowerCase()}@${DOMINIO_LOGIN}`;

export const AVATARES = ['🧬','🦠','🌱','🐸','🦋','🐝','🐢','🦉','🐙','🦈','🌵','🍄','🐞','🦎','🐬','🌻',
  '🦊','🐼','🐧','🦜','🐳','🌳','🔬','🧫'];

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function linkSeguro(url) {
  try { const u = new URL(url); return ['http:', 'https:'].includes(u.protocol) ? u.href : null; } catch { return null; }
}
export const num = (n, casas = 1) => Number(n ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });
// Dia no horário de Brasília (AAAA-MM-DD): os prazos vencem à meia-noite daqui, não na de Londres.
export const diaBR = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
export const dataBR = (d) => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR') : '';
export const dataHora = (d) => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';

let toastT;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 3200);
}
export function erroMsg(e) {
  const m = e?.message || String(e);
  if (/Invalid login credentials/i.test(m)) return 'Usuário ou senha incorretos.';
  if (/already registered|already exists/i.test(m)) return 'Esse usuário já existe. Escolha outro.';
  if (/duplicate key.*login/i.test(m)) return 'Esse usuário já existe. Escolha outro.';
  if (/Database error saving new user/i.test(m)) return 'Esse usuário já existe. Escolha outro.';
  if (/Failed to fetch/i.test(m)) return 'Sem conexão com o servidor. Tente de novo.';
  return m;
}
export async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

export function modal(html, aoMontar) {
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  fundo.innerHTML = `<div class="modal">${html}</div>`;
  const fechar = () => fundo.remove();
  fundo.addEventListener('click', e => { if (e.target === fundo || e.target.closest('[data-fechar]')) fechar(); });
  document.body.appendChild(fundo);
  aoMontar?.(fundo.firstElementChild, fechar);
  return fechar;
}

export function vazio(emoji, texto) {
  return `<div class="card vazio"><div class="emoji">${emoji}</div>${esc(texto)}</div>`;
}

export const LOGO = `<img src="img/mascote.svg" alt="" width="48" height="48">`;

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONES = {
  atividades: svg('<path d="M9 3h6l1 3H8z"/><rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 12l2 2 4-4"/>'),
  vistos: svg('<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M9 12l2 2 4-4"/>'),
  extras: svg('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
  notas: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>'),
  pergunte: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M10 9.5a2 2 0 1 1 3 1.7c-.7.4-1 .9-1 1.6M12 16h.01"/>'),
  notificacoes: '<span class="ico-masc" aria-hidden="true"></span>',
  alunos: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>'),
  moedas: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5h3.5a1.5 1.5 0 0 1 0 3h-2a1.5 1.5 0 0 0 0 3H15"/>'),
  grafico: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  config: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
};

export function abas(lista, ativa, badges = {}) {
  return `<nav class="abas">${lista.map(([id, rotulo, icone]) => `
    <button class="aba ${id === ativa ? 'ativa' : ''}" data-aba="${id}">
      ${badges[id] ? `<span class="badge">${badges[id]}</span>` : ''}
      ${ICONES[icone]}<span>${rotulo}</span>
    </button>`).join('')}</nav>`;
}

export function escolherAvatar(container, atual, aoEscolher) {
  container.innerHTML = AVATARES.map(a => `<button type="button" class="${a === atual ? 'sel' : ''}">${a}</button>`).join('');
  container.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('button', container).forEach(x => x.classList.remove('sel'));
    b.classList.add('sel'); aoEscolher(b.textContent);
  });
}

// Ícone da moeda (Sinapse)
export const MOEDA = `<img class="moeda-ico" src="img/moeda.png" alt="">`;

// Baixa uma tabela como planilha .csv (abre no Excel e no Google Planilhas)
export function baixarCSV(nomeArquivo, linhas) {
  const cel = (v) => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const texto = '\ufeff' + linhas.map(l => l.map(cel).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = nomeArquivo.replace(/[\\/:*?"<>|]+/g, '-') + '.csv';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Imprime uma tabela simples (linhas[0] é o cabeçalho)
export function imprimirTabela(titulo, linhas) {
  const w = window.open('', '_blank');
  if (!w) { toast('Permita janelas pop-up para imprimir.'); return; }
  w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
    <style>body{font-family:system-ui,sans-serif;margin:24px;color:#1b2b22}h1{font-size:18px;margin:0 0 4px}p{margin:0 0 14px;color:#556}
    table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #bbb;padding:5px 8px;text-align:left}th{background:#e6f4ec}</style></head>
    <body><h1>${esc(titulo)}</h1><p>Biologando · ${new Date().toLocaleDateString('pt-BR')}</p><table>
    <tr>${linhas[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr>
    ${linhas.slice(1).map(l => `<tr>${l.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>
    <script>window.onload=()=>{window.print()}<\/script></body></html>`);
  w.document.close();
}

// Tipos de aviso: ícone e nome
export const TIPO_AVISO = { atividade: ['📝', 'Atividade'], prova: ['📋', 'Prova'], seminario: ['🎤', 'Seminário'], recado: ['💬', 'Recado'] };

// Ícone de notificação (mascote)
export const ICONE_AVISO = (tam = 40) => `<img src="img/mascote.svg" alt="" width="${tam}" height="${tam}" style="vertical-align:middle">`;

// Mostra no celular/computador os avisos novos, se o aluno ativou as notificações neste aparelho.
export async function notificarAvisos(avisos) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !avisos.length) return;
  const reg = await navigator.serviceWorker?.getRegistration?.();
  for (const n of avisos.slice(0, 3)) {
    const opc = { body: n.mensagem || '', icon: /Android/i.test(navigator.userAgent) ? 'img/notificacao-vazio.png' : 'img/notificacao-192.png', badge: 'img/notificacao-badge-96.png', tag: 'aviso-' + n.id, lang: 'pt-BR' };
    try { if (reg) await reg.showNotification(n.titulo, opc); else new Notification(n.titulo, opc); } catch { /* navegador sem suporte */ }
  }
}
