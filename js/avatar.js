// Avatar do aluno, desenhado em SVG a partir de escolhas simples.
import { sb, q, $, esc, modal, toast, erroMsg } from './util.js';

export const OPCOES = {
  fundo: { titulo: 'Fundo', cor: true, itens: ['#d9f2e3', '#fff3c4', '#cfe8ff', '#ffd9e2', '#e6dcff', '#1a9a52', '#f7c719', '#2f6fd1'] },
  pele: { titulo: 'Pele', cor: true, itens: ['#fbe0cc', '#f2c6a0', '#dca57c', '#bf8459', '#94603c', '#663f25'] },
  rosto: { titulo: 'Formato do rosto', itens: [['oval', 'Oval'], ['redondo', 'Redondo'], ['quadrado', 'Quadrado'], ['longo', 'Longo'], ['coracao', 'Coração']] },
  cabelo: { titulo: 'Cabelo', itens: [['curto', 'Curto'], ['franja', 'Franja de lado'], ['medio', 'Médio liso'], ['ondulado', 'Ondulado'],
    ['cacheado', 'Cacheado'], ['crespo', 'Black power'], ['longo', 'Longo'], ['rabo', 'Rabo de cavalo'], ['coque', 'Coque'],
    ['trancas', 'Tranças'], ['moicano', 'Moicano'], ['raspado', 'Raspado'], ['paratras', 'Para trás, com entradas'], ['careca', 'Careca']] },
  corCabelo: { titulo: 'Cor do cabelo', cor: true, itens: ['#1d1a17', '#2e231c', '#4b2e1a', '#8b5a2b', '#d9b26a', '#b5482d', '#9a9a9a', '#2f6fd1', '#1a9a52', '#d6559a'] },
  sobrancelha: { titulo: 'Sobrancelhas', itens: [['normal', 'Normal'], ['grossa', 'Grossas'], ['fina', 'Finas'], ['arqueada', 'Arqueadas'],
    ['reta', 'Retas'], ['brava', 'Bravas'], ['preocupada', 'Preocupadas']] },
  barba: { titulo: 'Barba', itens: [['nenhuma', 'Nenhuma'], ['cheia', 'Cheia'], ['longa', 'Longa'], ['rala', 'Por fazer'], ['cavanhaque', 'Cavanhaque'],
    ['bigode', 'Bigode']] },
  olhos: { titulo: 'Olhos', itens: [['normal', 'Normal'], ['feliz', 'Feliz'], ['piscando', 'Piscando'], ['surpreso', 'Surpreso'], ['cilios', 'Com cílios']] },
  boca: { titulo: 'Boca', itens: [['sorriso', 'Sorriso'], ['risada', 'Risada'], ['tranquila', 'Tranquila'], ['seria', 'Séria'], ['cheios', 'Lábios cheios'],
    ['biquinho', 'Biquinho'], ['lingua', 'Língua de fora']] },
  labios: { titulo: 'Cor dos lábios', cor: true, itens: ['#7a2b2b', '#a8434a', '#d9667a', '#c0283a', '#6b2140', '#8a4b3a'] },
  oculos: { titulo: 'Óculos', itens: [['nenhum', 'Nenhum'], ['redondo', 'Redondos'], ['quadrado', 'Quadrados'], ['grande', 'Grandes'],
    ['gatinho', 'Gatinho'], ['aviador', 'Aviador'], ['meio', 'Meio aro'], ['protecao', 'De laboratório']] },
  corOculos: { titulo: 'Cor dos óculos', cor: true, itens: ['#2b2b2b', '#6b3f22', '#c9a227', '#c0283a', '#2f6fd1', '#7b5cd6', '#1a9a52', '#d6559a'] },
  acessorio: { titulo: 'Acessório', itens: [['nenhum', 'Nenhum'], ['bone', 'Boné'], ['fone', 'Fone'], ['brinco', 'Brincos'], ['laco', 'Laço']] },
  ciencia: { titulo: 'Item de ciência', itens: [['nenhum', 'Nenhum'], ['estetoscopio', 'Estetoscópio'], ['tubos', 'Tubos de ensaio'], ['lupa', 'Lupa'],
    ['bequer', 'Béquer'], ['microscopio', 'Microscópio'], ['cracha', 'Crachá'], ['neuronio', 'Neurônio de pelúcia']] },
  roupa: { titulo: 'Roupa', itens: [['camiseta', 'Camiseta'], ['jaleco', 'Jaleco'], ['moletom', 'Moletom']] },
  corRoupa: { titulo: 'Cor da roupa', cor: true, itens: ['#1a9a52', '#f7c719', '#2f6fd1', '#e0533d', '#7b5cd6', '#2b2b2b', '#f3f3f3', '#d6cdb6'] },
  estampa: { titulo: 'Estampa', itens: [['nenhuma', 'Nenhuma'], ['dna', 'DNA'], ['folha', 'Folha'], ['celula', 'Célula']] },
};

export const AVATAR_PADRAO = { fundo: '#d9f2e3', pele: '#dca57c', rosto: 'oval', cabelo: 'curto', corCabelo: '#1d1a17', sobrancelha: 'normal',
  barba: 'nenhuma', olhos: 'normal', boca: 'sorriso', labios: '#7a2b2b', oculos: 'nenhum', corOculos: '#2b2b2b', acessorio: 'nenhum',
  ciencia: 'nenhum', roupa: 'camiseta', corRoupa: '#1a9a52', estampa: 'dna' };

const valores = (k) => OPCOES[k].itens.map(i => Array.isArray(i) ? i[0] : i);

// Só aceita valores da lista (o avatar vem do banco e vai direto para o SVG).
export function limparAvatar(cfg) {
  const c = {};
  const antigo = { oculos: 'redondo', quadrado: 'quadrado', protecao: 'protecao' }[cfg?.acessorio];
  if (antigo && !cfg.oculos) cfg = { ...cfg, oculos: antigo, acessorio: 'nenhum' };
  for (const k of Object.keys(AVATAR_PADRAO)) c[k] = cfg && valores(k).includes(cfg[k]) ? cfg[k] : AVATAR_PADRAO[k];
  return c;
}

export function sortearAvatar() {
  const c = {};
  for (const k of Object.keys(AVATAR_PADRAO)) { const v = valores(k); c[k] = v[Math.floor(Math.random() * v.length)]; }
  if (Math.random() < 0.5) c.acessorio = 'nenhum';
  if (Math.random() < 0.6) c.oculos = 'nenhum';
  if (Math.random() < 0.5) c.ciencia = 'nenhum';
  if (Math.random() < 0.7) c.sobrancelha = 'normal';
  if (Math.random() < 0.6) c.labios = '#7a2b2b';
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
  if (c.cabelo === 'medio') return `<path d="M28 44C26 23 39 17 50 17s24 6 22 27v17c-4 2-8 1-9-3H37c-1 4-5 5-9 3z" fill="${h}"/>`;
  if (c.cabelo === 'ondulado') return `<path d="M28 44C26 23 39 17 50 17s24 6 22 27l1 18c-3 3-6 3-8 0-2 3-5 3-7 0H43c-2 3-5 3-7 0-2 3-5 3-8 0z" fill="${h}"/>`;
  if (c.cabelo === 'rabo') return `<path d="M66 26c11 1 15 13 12 33-1 6-4 9-6 10 1-9-1-17-6-22z" fill="${h}"/>`;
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
    case 'franja': return `<path d="M29 47c-3-18 8-28 21-28s24 10 21 27c-3-7-7-11-12-12-8 6-18 9-30 13z" fill="${h}"/>`;
    case 'medio': case 'ondulado': case 'rabo': return franja;
    case 'moicano': return `<path d="M30 42c0-14 10-20 20-20s20 6 20 20c-5-8-12-11-20-11s-15 3-20 11z" fill="${h}" opacity=".35"/><path d="M44.5 33V22c0-6 2.5-9 5.5-9s5.5 3 5.5 9v11c-2-1-3.5-1.4-5.5-1.4s-3.5.4-5.5 1.4z" fill="${h}"/>`;
    case 'careca': return `<ellipse cx="43" cy="29" rx="5" ry="2.5" fill="#fff" opacity=".25"/>`;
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

function rosto(c) {
  const f = c.pele;
  switch (c.rosto) {
    case 'redondo': return `<ellipse cx="50" cy="45.5" rx="21.5" ry="21" fill="${f}"/>`;
    case 'quadrado': return `<path d="M30 40c0-13 9-19 20-19s20 6 20 19v7c0 13-8 20-20 20s-20-7-20-20z" fill="${f}"/>`;
    case 'longo': return `<ellipse cx="50" cy="45" rx="18.5" ry="23.5" fill="${f}"/>`;
    case 'coracao': return `<path d="M29.5 41c0-13 9-19 20.5-19s20.5 6 20.5 19c0 13-10 25-20.5 26-10.5-1-20.5-13-20.5-26z" fill="${f}"/>`;
  }
  return `<ellipse cx="50" cy="45" rx="20" ry="22" fill="${f}"/>`;
}

function sobrancelha(c) {
  const h = c.cabelo === 'careca' ? '#3a2a20' : c.corCabelo;
  const linha = (d, w) => `<path d="${d}" stroke="${h}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  switch (c.sobrancelha) {
    case 'grossa': return linha('M37.5 40q4.5-3 9 0M53.5 40q4.5-3 9 0', 3.2);
    case 'fina': return linha('M37.5 40q4.5-2.5 9 0M53.5 40q4.5-2.5 9 0', 1.1);
    case 'arqueada': return linha('M37 41q4-5.5 9.5-1.5M54 39.5q5.5-4 9.5 1.5', 1.8);
    case 'reta': return linha('M37.5 39.5h9M53.5 39.5h9', 2.2);
    case 'brava': return linha('M37.5 38l9 3M62.5 38l-9 3', 2.2);
    case 'preocupada': return linha('M37.5 40.5l9-3M62.5 40.5l-9-3', 2);
  }
  return linha('M37.5 40.5q4.5-3 9 0M53.5 40.5q4.5-3 9 0', 1.8);
}

function olhos(c) {
  const aberto = (x) => `<ellipse cx="${x}" cy="47" rx="2.7" ry="3.3" fill="#26211d"/><circle cx="${x + 0.9}" cy="45.8" r="0.9" fill="#fff"/>`;
  const fechado = (x) => `<path d="M${x - 3.4} 48q3.4-4 6.8 0" stroke="#26211d" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  switch (c.olhos) {
    case 'feliz': return fechado(42) + fechado(58);
    case 'piscando': return aberto(42) + `<path d="M54.6 47.5h6.8" stroke="#26211d" stroke-width="2" stroke-linecap="round"/>`;
    case 'cilios': return aberto(42) + aberto(58) + `<path d="M38.7 44.5l-1.8-1.6M39.6 43.6l-1-2M61.3 44.5l1.8-1.6M60.4 43.6l1-2" stroke="#26211d" stroke-width="1.1" stroke-linecap="round"/>`;
    case 'surpreso': return [42, 58].map(x => `<circle cx="${x}" cy="47" r="3.8" fill="#fff" stroke="#26211d" stroke-width="1.2"/><circle cx="${x}" cy="47" r="2" fill="#26211d"/>`).join('');
  }
  return aberto(42) + aberto(58);
}

function boca(c) {
  const l = c.labios;
  switch (c.boca) {
    case 'risada': return `<path d="M42 56q8 11 16 0z" fill="${l}"/><path d="M45.5 60.5q4.5 3 9 0q-4.5-2-9 0z" fill="#ef7f8f"/>`;
    case 'tranquila': return `<path d="M45 58.5q5 2 10 0" stroke="${l}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'seria': return `<path d="M45.5 58.5h9" stroke="${l}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'cheios': return `<path d="M43 57.5c2-2 4.5-2.5 7-1.3 2.5-1.2 5-.7 7 1.3-2 3.5-4.5 4.5-7 4.5s-5-1-7-4.5z" fill="${l}"/><path d="M43.5 57.6q6.5 1.6 13 0" stroke="${escurecer(l, 0.7)}" stroke-width=".9" fill="none"/>`;
    case 'biquinho': return `<ellipse cx="51" cy="58.5" rx="2.6" ry="2.2" fill="${l}"/><ellipse cx="51" cy="58.5" rx="1" ry=".8" fill="${escurecer(l, 0.6)}"/>`;
    case 'lingua': return `<path d="M43 57q7 6 14 0" stroke="${l}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M51 59.5h5v3a2.5 2.5 0 0 1-5 0z" fill="#ef7f8f"/>`;
  }
  return `<path d="M43 57q7 7 14 0" stroke="${l}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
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

function oculos(c) {
  const k = c.corOculos, lente = 'fill="#ffffff" fill-opacity=".18"';
  const hastes = (y = 46) => `<path d="M35.5 ${y}l-5-1M64.5 ${y}l5-1" stroke="${k}" stroke-width="1.8" fill="none"/>`;
  switch (c.oculos) {
    case 'redondo': return `<g stroke="${k}" stroke-width="1.8"><circle cx="42" cy="47" r="6" ${lente}/><circle cx="58" cy="47" r="6" ${lente}/><path d="M48 47h4M36 46l-5-1M64 46l5-1" fill="none"/></g>`;
    case 'quadrado': return `<g stroke="${k}" stroke-width="1.8"><rect x="35.5" y="42" width="13" height="10" rx="2.5" ${lente}/><rect x="51.5" y="42" width="13" height="10" rx="2.5" ${lente}/><path d="M48.5 46h3" fill="none"/></g>` + hastes(45);
    case 'grande': return `<g stroke="${k}" stroke-width="2.6"><rect x="34" y="40.5" width="15" height="12.5" rx="2.5" ${lente}/><rect x="51" y="40.5" width="15" height="12.5" rx="2.5" ${lente}/><path d="M49 45h2" fill="none"/></g>` + hastes(44);
    case 'gatinho': return `<g stroke="${k}" stroke-width="2" stroke-linejoin="round"><path d="M34 41.5l14 1.5v5c0 3-3 5-6 5s-6-2.5-6.5-6z" ${lente}/><path d="M66 41.5l-14 1.5v5c0 3 3 5 6 5s6-2.5 6.5-6z" ${lente}/><path d="M48 44.5h4" fill="none"/></g>`;
    case 'aviador': return `<g stroke="${k}" stroke-width="1.5"><path d="M35.5 42.5h13c0 6-2.5 10-6.5 10s-6.5-4-6.5-10z" fill="#3b4a5a" fill-opacity=".35"/><path d="M51.5 42.5h13c0 6-2.5 10-6.5 10s-6.5-4-6.5-10z" fill="#3b4a5a" fill-opacity=".35"/><path d="M48.5 43.5h3M48.5 42q1.5-1 3 0" fill="none"/></g>` + hastes(43.5);
    case 'meio': return `<g stroke="${k}" fill="none"><rect x="35.5" y="42.5" width="13" height="9" rx="3" stroke-width=".7"/><rect x="51.5" y="42.5" width="13" height="9" rx="3" stroke-width=".7"/><path d="M35.5 45.5c0-2 1-3 3-3h7c2 0 3 1 3 3M51.5 45.5c0-2 1-3 3-3h7c2 0 3 1 3 3" stroke-width="2.6"/><path d="M48.5 45h3" stroke-width="1.6"/></g>` + hastes(45);
    case 'protecao': return `<path d="M29 46h42" stroke="${k}" stroke-width="3"/><rect x="33" y="40" width="34" height="13" rx="6" fill="#bfe3ff" fill-opacity=".55" stroke="${k}" stroke-width="1.8"/><path d="M36 43h6" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>`;
  }
  return '';
}

// Itens de ciência ficam no corpo ou ao lado do avatar.
function ciencia(c) {
  switch (c.ciencia) {
    case 'estetoscopio': return `<g fill="none" stroke="#3a3f47" stroke-width="1.8" stroke-linecap="round"><path d="M39 77c-3 5-2 9 2 11M61 77c3 5 2 9-2 11"/><path d="M41 88c4 2.5 7 2.5 10 0"/></g><circle cx="56.5" cy="88" r="3.2" fill="#c9ced6" stroke="#3a3f47" stroke-width="1.3"/>`;
    case 'tubos': return `<rect x="30.5" y="82" width="12" height="8" rx="1.5" fill="#ffffff" fill-opacity=".55" stroke="#9aa6a0" stroke-width="1"/>
      <rect x="32.5" y="75" width="3" height="10" rx="1.5" fill="#e9f6ff" stroke="#7a8a96" stroke-width=".7"/><rect x="32.5" y="80" width="3" height="5" fill="#e0533d"/>
      <rect x="37.5" y="76.5" width="3" height="9" rx="1.5" fill="#e9f6ff" stroke="#7a8a96" stroke-width=".7"/><rect x="37.5" y="80.5" width="3" height="5" fill="#1a9a52"/>`;
    case 'lupa': return `<path d="M84 73l-4-6" stroke="#6b3f22" stroke-width="3.2" stroke-linecap="round"/><circle cx="77" cy="62" r="6.5" fill="#cfe8ff" fill-opacity=".6" stroke="#4a4f57" stroke-width="2.2"/><path d="M74 59.5a4 4 0 0 1 3.5-2" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
    case 'bequer': return `<path d="M15.5 59h12M17 59v13c0 2 1 3 3 3h4.5c2 0 3-1 3-3V59" fill="#e9f6ff" fill-opacity=".8" stroke="#7a8a96" stroke-width="1.2"/><path d="M17.7 66h9.1v6c0 1.6-.8 2.3-2.3 2.3h-4.5c-1.5 0-2.3-.7-2.3-2.3z" fill="#1a9a52" opacity=".8"/><circle cx="21" cy="63.5" r="1.1" fill="#1a9a52" opacity=".6"/><circle cx="23.5" cy="61.3" r=".8" fill="#1a9a52" opacity=".5"/>`;
    case 'microscopio': return `<g stroke="#3a3f47" stroke-width="1" stroke-linejoin="round"><rect x="72" y="75" width="13" height="2.6" rx="1" fill="#4a4f57"/><path d="M81.5 75c3-4 3-10-1-13.5" fill="none" stroke-width="2.4"/><rect x="72.5" y="69.5" width="9" height="1.8" fill="#9aa6a0"/><path d="M74 56l3.6-1.4 3.6 9-3.6 1.4z" fill="#2f6fd1"/><rect x="76" y="65.5" width="2.8" height="3.6" fill="#c9ced6"/></g>`;
    case 'cracha': return `<path d="M43 77l8 4.5M57 77l-2 4.5" stroke="#2f6fd1" stroke-width="1.4" fill="none"/><rect x="48" y="81" width="10" height="10.5" rx="1.5" fill="#fff" stroke="#9aa6a0" stroke-width=".8"/><rect x="49.5" y="83" width="3.2" height="3.8" rx=".6" fill="#cfe8ff"/><path d="M53.8 84h3M53.8 86h2.4M49.5 88.8h7" stroke="#1a9a52" stroke-width=".9"/>`;
    case 'neuronio': return `<g stroke="#178a49" stroke-width="2" stroke-linecap="round" fill="none"><path d="M77 69l-5-5M77 69l6-4M77 69l-1 7M77 69l7 3"/><path d="M72 64l-3 1M72 64l-1-3M83 65l1-3M83 65l3 1"/></g><circle cx="77" cy="69" r="5" fill="#2bb36b" stroke="#178a49" stroke-width="1.2"/><circle cx="75.4" cy="68.3" r=".9" fill="#1d1a17"/><circle cx="78.6" cy="68.3" r=".9" fill="#1d1a17"/><path d="M75.6 70.6q1.4 1.2 2.8 0" stroke="#1d1a17" stroke-width=".8" fill="none" stroke-linecap="round"/>`;
  }
  return '';
}

function acessorio(c) {
  switch (c.acessorio) {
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
    ${rosto(c)}
    <circle cx="38" cy="54" r="3.4" fill="#ef7f8f" opacity=".3"/><circle cx="62" cy="54" r="3.4" fill="#ef7f8f" opacity=".3"/>
    ${cabeloFrente(c)}
    ${barba(c)}${sobrancelha(c)}${olhos(c)}${boca(c)}${oculos(c)}${acessorio(c)}${ciencia(c)}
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
