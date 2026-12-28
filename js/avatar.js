// Avatar do aluno, desenhado em SVG a partir de escolhas simples.
import { sb, q, $, esc, modal, toast, erroMsg } from './util.js';

export const OPCOES = {
  fundo: { titulo: 'Fundo', cor: true, itens: ['#d9f2e3', '#fff3c4', '#cfe8ff', '#ffd9e2', '#e6dcff', '#1a9a52', '#f7c719', '#2f6fd1'] },
  pele: { titulo: 'Pele', cor: true, itens: ['#fbe0cc', '#f2c6a0', '#dca57c', '#bf8459', '#94603c', '#663f25'] },
  cabelo: { titulo: 'Cabelo', itens: [['curto', 'Curto'], ['cacheado', 'Cacheado'], ['crespo', 'Black power'], ['longo', 'Longo'],
    ['coque', 'Coque'], ['trancas', 'Tranças'], ['raspado', 'Raspado'], ['paratras', 'Para trás, com entradas']] },
  corCabelo: { titulo: 'Cor do cabelo', cor: true, itens: ['#1d1a17', '#2e231c', '#4b2e1a', '#8b5a2b', '#d9b26a', '#b5482d', '#2f6fd1', '#1a9a52', '#d6559a'] },
  barba: { titulo: 'Barba', itens: [['nenhuma', 'Nenhuma'], ['cheia', 'Cheia'], ['longa', 'Longa'], ['rala', 'Por fazer'], ['cavanhaque', 'Cavanhaque'],
    ['bigode', 'Bigode']] },
  olhos: { titulo: 'Olhos', itens: [['normal', 'Normal'], ['feliz', 'Feliz'], ['piscando', 'Piscando'], ['surpreso', 'Surpreso']] },
  boca: { titulo: 'Boca', itens: [['sorriso', 'Sorriso'], ['risada', 'Risada'], ['tranquila', 'Tranquila'], ['lingua', 'Língua de fora']] },
  acessorio: { titulo: 'Acessório', itens: [['nenhum', 'Nenhum'], ['oculos', 'Óculos redondos'], ['quadrado', 'Óculos quadrados'], ['protecao', 'Óculos de laboratório'],
    ['bone', 'Boné'], ['fone', 'Fone'], ['brinco', 'Brincos'], ['laco', 'Laço']] },
  roupa: { titulo: 'Roupa', itens: [['camiseta', 'Camiseta'], ['jaleco', 'Jaleco'], ['moletom', 'Moletom']] },
  corRoupa: { titulo: 'Cor da roupa', cor: true, itens: ['#1a9a52', '#f7c719', '#2f6fd1', '#e0533d', '#7b5cd6', '#2b2b2b', '#f3f3f3', '#d6cdb6'] },
  estampa: { titulo: 'Estampa', itens: [['nenhuma', 'Nenhuma'], ['dna', 'DNA'], ['folha', 'Folha'], ['celula', 'Célula']] },
};

export const AVATAR_PADRAO = { fundo: '#d9f2e3', pele: '#dca57c', cabelo: 'curto', corCabelo: '#1d1a17', barba: 'nenhuma', olhos: 'normal',
  boca: 'sorriso', acessorio: 'nenhum', roupa: 'camiseta', corRoupa: '#1a9a52', estampa: 'dna' };

const valores = (k) => OPCOES[k].itens.map(i => Array.isArray(i) ? i[0] : i);

// Só aceita valores da lista (o avatar vem do banco e vai direto para o SVG).
export function limparAvatar(cfg) {
  const c = {};
  for (const k of Object.keys(AVATAR_PADRAO)) c[k] = cfg && valores(k).includes(cfg[k]) ? cfg[k] : AVATAR_PADRAO[k];
  return c;
}

export function sortearAvatar() {
  const c = {};
  for (const k of Object.keys(AVATAR_PADRAO)) { const v = valores(k); c[k] = v[Math.floor(Math.random() * v.length)]; }
  if (Math.random() < 0.5) c.acessorio = 'nenhum';
  if (Math.random() < 0.8) c.barba = 'nenhuma';
  return c;
}

function escurecer(hex, f = 0.82) {
  const n = parseInt(hex.slice(1), 16);
  const p = (s) => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, '0');
  return `#${p(16)}${p(8)}${p(0)}`;
}

function cabeloAtras(c) {
  const h = c.corCabelo;
  if (c.cabelo === 'longo') return `<path d="M28 44C26 23 39 17 50 17s24 6 22 27l3 34c-7 5-14 2-15-6H40c-1 8-8 11-15 6z" fill="${h}"/>`;
  if (c.cabelo === 'crespo') return `<circle cx="50" cy="35" r="27" fill="${h}"/><circle cx="27" cy="44" r="9" fill="${h}"/><circle cx="73" cy="44" r="9" fill="${h}"/>`;
  if (c.cabelo === 'coque') return `<circle cx="50" cy="15" r="9" fill="${h}"/>`;
  if (c.cabelo === 'trancas') {
    let s = '';
    for (let i = 0; i < 5; i++) s += `<ellipse cx="${28.5 - i * 0.4}" cy="${55 + i * 6}" rx="3.6" ry="3.4" fill="${h}"/><ellipse cx="${71.5 + i * 0.4}" cy="${55 + i * 6}" rx="3.6" ry="3.4" fill="${h}"/>`;
    return s;
  }
  return '';
}

function cabeloFrente(c) {
  const h = c.corCabelo;
  const franja = `<path d="M29 46c-2-17 9-26 21-26s23 9 21 26c-4-9-11-14-21-14s-17 5-21 14z" fill="${h}"/>`;
  switch (c.cabelo) {
    case 'curto': return `<path d="M29 46c-3-18 8-28 21-28 10 0 18 5 21 13 1 4 1 9 0 15-3-8-8-12-14-13-1 3-5 5-10 4-6 0-11 3-18 9z" fill="${h}"/>`;
    case 'cacheado': return [[33, 37, 7], [38, 28, 8], [48, 24, 8.5], [58, 25, 8], [66, 31, 7.5], [70, 40, 6], [30, 44, 5.5]]
      .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${h}"/>`).join('');
    case 'crespo': return '';
    case 'longo': case 'coque': case 'trancas': return franja;
    case 'paratras': return `<path d="M30.5 44C28.5 29 38 20 50 20s21.5 9 19.5 24c-1-6-2.5-11-4.5-15.5-2-2-4-2.5-6-2-3 .2-6-.2-9-1.8-3 1.6-6 2-9 1.8-2-.5-4 0-6 2-2 4.5-3.5 9.5-4.5 15.5z" fill="${h}"/>`;
    case 'raspado': return `<path d="M30 42c0-14 10-20 20-20s20 6 20 20c-5-8-12-11-20-11s-15 3-20 11z" fill="${h}" opacity=".55"/>`;
  }
  return franja;
}

// Barba usa a cor do cabelo. A boca é desenhada por cima.
function barba(c) {
  const h = c.corCabelo;
  const bigode = `<path d="M41 55.5c3-3.5 6-3.5 9-2 3-1.5 6-1.5 9 2-3 1.5-6 1-9-.5-3 1.5-6 2-9 .5z" fill="${h}"/>`;
  const cheia = `<path d="M30.5 45c.5 14 8 24 19.5 24s19-10 19.5-24c-2 5-4.5 8-8.5 9.5-3.5-1.5-7-2-11-2s-7.5.5-11 2c-4-1.5-6.5-4.5-8.5-9.5z" fill="${h}"/>`;
  const labios = `<ellipse cx="50" cy="58" rx="6.5" ry="3" fill="${c.pele}"/>`;
  switch (c.barba) {
    case 'cheia': return cheia + labios + bigode;
    case 'longa': return `<path d="M30.5 45c.5 16 7 29 19.5 29s19-13 19.5-29c-2 5-4.5 8-8.5 9.5-3.5-1.5-7-2-11-2s-7.5.5-11 2c-4-1.5-6.5-4.5-8.5-9.5z" fill="${h}"/>` + labios + bigode;
    case 'rala': return `<g opacity=".3">${cheia}</g>` + labios + `<g opacity=".55">${bigode}</g>`;
    case 'cavanhaque': return bigode + `<path d="M44.5 61.5q5.5 2 11 0l-1 5.5q-4.5 3.5-9 0z" fill="${h}"/>`;
    case 'bigode': return bigode;
  }
  return '';
}

function olhos(c) {
  const aberto = (x) => `<ellipse cx="${x}" cy="47" rx="2.7" ry="3.3" fill="#26211d"/><circle cx="${x + 0.9}" cy="45.8" r="0.9" fill="#fff"/>`;
  const fechado = (x) => `<path d="M${x - 3.4} 48q3.4-4 6.8 0" stroke="#26211d" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  switch (c.olhos) {
    case 'feliz': return fechado(42) + fechado(58);
    case 'piscando': return aberto(42) + `<path d="M54.6 47.5h6.8" stroke="#26211d" stroke-width="2" stroke-linecap="round"/>`;
    case 'surpreso': return [42, 58].map(x => `<circle cx="${x}" cy="47" r="3.8" fill="#fff" stroke="#26211d" stroke-width="1.2"/><circle cx="${x}" cy="47" r="2" fill="#26211d"/>`).join('');
  }
  return aberto(42) + aberto(58);
}

function boca(c) {
  switch (c.boca) {
    case 'risada': return `<path d="M42 56q8 11 16 0z" fill="#7a2b2b"/><path d="M45.5 60.5q4.5 3 9 0q-4.5-2-9 0z" fill="#ef7f8f"/>`;
    case 'tranquila': return `<path d="M45 58.5q5 2 10 0" stroke="#7a2b2b" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'lingua': return `<path d="M43 57q7 6 14 0" stroke="#7a2b2b" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M51 59.5h5v3a2.5 2.5 0 0 1-5 0z" fill="#ef7f8f"/>`;
  }
  return `<path d="M43 57q7 7 14 0" stroke="#7a2b2b" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
}

function estampa(c, x = 50, y = 85) {
  const t = ['#2b2b2b', '#1a9a52'].includes(c.corRoupa) ? '#ffffff' : '#0d5f31';
  switch (c.estampa) {
    case 'dna': return `<g stroke="${t}" stroke-width="1.6" fill="none" stroke-linecap="round"><path d="M${x - 4} ${y - 6}c8 4 0 8 8 12M${x + 4} ${y - 6}c-8 4 0 8-8 12"/><path d="M${x - 2.5} ${y - 3}h5M${x - 2.5} ${y + 3}h5"/></g>`;
    case 'folha': return `<path d="M${x - 5} ${y + 5}c0-8 5-11 11-11 0 7-4 11-11 11zm0 0l6-6" stroke="${t}" stroke-width="1.4" fill="none" stroke-linejoin="round"/>`;
    case 'celula': return `<ellipse cx="${x}" cy="${y}" rx="6.5" ry="5" stroke="${t}" stroke-width="1.5" fill="none"/><circle cx="${x + 1.5}" cy="${y - 0.5}" r="2" fill="${t}"/>`;
  }
  return '';
}

function roupa(c) {
  const corpo = 'M17 100c0-15 14-24 33-24s33 9 33 24z';
  const r = c.corRoupa;
  if (c.roupa === 'jaleco') {
    return `<path d="${corpo}" fill="#fbfdfc" stroke="#cfe0d6" stroke-width="1"/>
      <path d="M41 77l9 13 9-13c-3-1-6-1.5-9-1.5s-6 .5-9 1.5z" fill="${r}"/>
      <path d="M41 77l9 23M59 77l-9 23" stroke="#cfe0d6" stroke-width="1.4" fill="none"/>
      <rect x="61" y="88" width="9" height="8" rx="1.5" fill="none" stroke="#cfe0d6" stroke-width="1.2"/><path d="M64 86v6" stroke="#2f6fd1" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  if (c.roupa === 'moletom') {
    return `<path d="M33 80c-3-6 0-11 4-13h26c4 2 7 7 4 13" fill="${escurecer(r)}"/><path d="${corpo}" fill="${r}"/>
      <path d="M44 79v9M56 79v9" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>${estampa(c, 50, 87)}`;
  }
  return `<path d="${corpo}" fill="${r}"/><path d="M42 77q8 7 16 0" fill="none" stroke="${escurecer(r, 0.75)}" stroke-width="1.6"/>${estampa(c)}`;
}

function acessorio(c) {
  switch (c.acessorio) {
    case 'oculos': return `<g fill="none" stroke="#2b2b2b" stroke-width="1.8"><circle cx="42" cy="47" r="6"/><circle cx="58" cy="47" r="6"/><path d="M48 47h4M36 46l-5-1M64 46l5-1"/></g>`;
    case 'quadrado': return `<g fill="none" stroke="#2b2b2b" stroke-width="1.8"><rect x="35.5" y="42" width="13" height="10" rx="2.5"/><rect x="51.5" y="42" width="13" height="10" rx="2.5"/><path d="M48.5 46h3M35.5 45l-5-1M64.5 45l5-1"/></g>`;
    case 'protecao': return `<path d="M29 46h42" stroke="#2f6fd1" stroke-width="3"/><rect x="33" y="40" width="34" height="13" rx="6" fill="#bfe3ff" fill-opacity=".55" stroke="#2f6fd1" stroke-width="1.8"/><path d="M36 43h6" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>`;
    case 'bone': {
      const cor = c.corRoupa === '#f3f3f3' ? '#1a9a52' : c.corRoupa, borda = escurecer(cor, 0.6);
      return `<path d="M29 38c0-14 9-20 21-20s21 6 21 20z" fill="${cor}" stroke="${borda}" stroke-width="1.2"/><path d="M50 36.5h25c2.5 0 2.5 4.5-1 4.5H50z" fill="${escurecer(cor, 0.75)}" stroke="${borda}" stroke-width="1.2"/><circle cx="50" cy="18.5" r="2" fill="${borda}"/>`;
    }
    case 'fone': return `<path d="M27 47c0-19 10-28 23-28s23 9 23 28" fill="none" stroke="#2b2b2b" stroke-width="3"/><rect x="23" y="42" width="8" height="13" rx="3" fill="#e0533d"/><rect x="69" y="42" width="8" height="13" rx="3" fill="#e0533d"/>`;
    case 'brinco': return `<circle cx="30" cy="55" r="2.2" fill="#f0b400"/><circle cx="70" cy="55" r="2.2" fill="#f0b400"/>`;
    case 'laco': return `<path d="M62 24l9-6v12zM62 24l-8-6v12z" fill="#e0533d"/><circle cx="62" cy="24" r="2.4" fill="#b83a28"/>`;
  }
  return '';
}

export function avatarSVG(cfg) {
  const c = limparAvatar(cfg);
  const sombra = escurecer(c.pele, 0.88);
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="avatar">
    <rect width="100" height="100" fill="${c.fundo}"/>
    <g transform="translate(50 55) scale(1.12) translate(-50 -50)">
    ${cabeloAtras(c)}
    <rect x="43.5" y="62" width="13" height="16" rx="4" fill="${sombra}"/>
    ${roupa(c)}
    <circle cx="30" cy="48" r="4.2" fill="${sombra}"/><circle cx="70" cy="48" r="4.2" fill="${sombra}"/>
    <ellipse cx="50" cy="45" rx="20" ry="22" fill="${c.pele}"/>
    <circle cx="38" cy="54" r="3.4" fill="#ef7f8f" opacity=".3"/><circle cx="62" cy="54" r="3.4" fill="#ef7f8f" opacity=".3"/>
    ${cabeloFrente(c)}
    ${barba(c)}${olhos(c)}${boca(c)}${acessorio(c)}
    </g>
  </svg>`;
}

// Avatar de um perfil: desenho (se o aluno criou) ou o emoji escolhido no cadastro.
export function avatarHTML(p, cls = '') {
  if (p?.avatar_cfg) return `<span class="av ${cls}">${avatarSVG(p.avatar_cfg)}</span>`;
  return `<span class="av av-emoji ${cls}">${esc(p?.avatar || '🧬')}</span>`;
}

// Abre o criador de avatar. aoSalvar(cfg) deve gravar e pode lançar erro.
export function abrirCriadorAvatar(inicial, aoSalvar) {
  let c = limparAvatar(inicial);
  modal(`<h3>Crie seu avatar</h3>
    <div class="criador">
      <div class="criador-previa"><span class="av av-grande" id="cr-prev"></span>
        <button type="button" class="btn sec peq" id="cr-sortear">🎲 Sortear</button></div>
      <div class="criador-opcoes" id="cr-ops"></div>
    </div>
    <div class="acoes"><button class="btn" id="cr-salvar">Salvar avatar</button><button class="btn sec" data-fechar>Cancelar</button></div>`,
    (m, fechar) => {
      const desenhar = () => {
        $('#cr-prev', m).innerHTML = avatarSVG(c);
        $('#cr-ops', m).innerHTML = Object.entries(OPCOES).map(([k, o]) => `<div class="cr-grupo"><b>${o.titulo}</b><div class="cr-itens">${
          o.itens.map(i => o.cor
            ? `<button type="button" class="cr-cor ${c[k] === i ? 'sel' : ''}" data-k="${k}" data-v="${i}" style="background:${i}" aria-label="${o.titulo} ${i}"></button>`
            : `<button type="button" class="chip ${c[k] === i[0] ? 'sel' : ''}" data-k="${k}" data-v="${i[0]}">${i[1]}</button>`).join('')}</div></div>`).join('');
      };
      desenhar();
      $('#cr-ops', m).addEventListener('click', e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        c = { ...c, [b.dataset.k]: b.dataset.v }; desenhar();
      });
      $('#cr-sortear', m).onclick = () => { c = sortearAvatar(); desenhar(); };
      $('#cr-salvar', m).onclick = async (ev) => {
        ev.target.disabled = true;
        try { await aoSalvar(c); fechar(); } catch { ev.target.disabled = false; }
      };
    });
}

// Grava o avatar desenhado do próprio usuário e avisa a página para atualizar o topo.
export async function salvarMeuAvatar(perfil, cfg) {
  const c = cfg ? limparAvatar(cfg) : null;
  try { await q(sb.from('perfis').update({ avatar_cfg: c }).eq('id', perfil.id)); }
  catch (e) { toast(erroMsg(e)); throw e; }
  perfil.avatar_cfg = c;
  try { localStorage.setItem('avatar-editado-' + perfil.id, '1'); } catch {}
  document.dispatchEvent(new CustomEvent('avatar-mudou'));
  toast('Avatar salvo!');
}
