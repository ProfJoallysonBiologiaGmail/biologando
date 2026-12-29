// Tipos de questão: como o aluno vê e responde, e como o professor monta.
import { $, $$, esc } from './util.js';

export const TIPOS = {
  escolha: 'Múltipla escolha',
  vf: 'Verdadeiro ou falso',
  curta: 'Resposta curta',
  ordenar: 'Ordenar palavras',
  ligar: 'Ligar colunas',
  falar: '🎤 Responda falando',
};

export function embaralhar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const LETRA = (j) => String.fromCharCode(65 + j);

// ---------- Voz ----------
let vozPt = null;
function escolherVoz() {
  const vs = window.speechSynthesis?.getVoices() || [];
  vozPt = vs.find(v => /pt-BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { escolherVoz(); speechSynthesis.onvoiceschanged = escolherVoz; }
export function ouvir(texto, velocidade = 1) {
  if (!('speechSynthesis' in window)) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'pt-BR'; u.rate = velocidade; if (vozPt) u.voice = vozPt;
  speechSynthesis.speak(u);
  return true;
}
export const pararVoz = () => window.speechSynthesis?.cancel();
const Reconhecedor = window.SpeechRecognition || window.webkitSpeechRecognition;
export const temMicrofone = !!Reconhecedor;

function gravar(aoOuvir, aoErro, aoFim) {
  const r = new Reconhecedor();
  r.lang = 'pt-BR'; r.interimResults = false; r.maxAlternatives = 3;
  r.onresult = (e) => aoOuvir([...e.results[0]].map(x => x.transcript));
  r.onerror = (e) => aoErro(e.error === 'not-allowed' ? 'Permita o uso do microfone para fazer esta questão.' : 'Não consegui ouvir. Tente de novo, perto do microfone.');
  r.onend = aoFim;
  try { r.start(); } catch { aoFim(); }
}

const ICO_MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const ICO_SOM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>';

// ---------- Aluno ----------
// Retorna { el, valor(), respondida() }. "salva" é a resposta já enviada (modo revisão).
export function montarQuestao(q, i, { travado = false, salva = undefined, pontos = undefined } = {}) {
  const tipo = q.tipo || 'escolha';
  const el = document.createElement('div');
  el.className = 'questao';
  const marca = pontos === undefined || pontos === null ? ''
    : pontos >= 0.999 ? '<span class="etiqueta">✔ certa</span>' : pontos > 0 ? `<span class="etiqueta ouro">${Math.round(pontos * 100)}%</span>` : '<span class="etiqueta coral">✘ errada</span>';
  const enun = q.enunciado ? `${i + 1}. ${esc(q.enunciado)}` : `${i + 1}.`;
  const dis = travado ? 'disabled' : '';
  let valor = () => null, respondida = () => true;

  if (tipo === 'escolha') {
    el.innerHTML = `<div class="enun">${enun} ${marca}</div>` + q.opcoes.map((o, j) =>
      `<label class="opcao"><input type="radio" name="q${i}" value="${j}" ${dis} ${salva === j ? 'checked' : ''}> ${LETRA(j)}) ${esc(o)}</label>`).join('');
    valor = () => { const r = $(`input[name=q${i}]:checked`, el); return r ? +r.value : null; };
    respondida = () => valor() !== null;
  } else if (tipo === 'vf') {
    el.innerHTML = `<div class="enun">${enun} ${marca}</div><div class="linha">
      <label class="opcao"><input type="radio" name="q${i}" value="v" ${dis} ${salva === true ? 'checked' : ''}> Verdadeiro</label>
      <label class="opcao"><input type="radio" name="q${i}" value="f" ${dis} ${salva === false ? 'checked' : ''}> Falso</label></div>`;
    valor = () => { const r = $(`input[name=q${i}]:checked`, el); return r ? r.value === 'v' : null; };
    respondida = () => valor() !== null;
  } else if (tipo === 'curta') {
    el.innerHTML = `<div class="enun">${enun} ${marca}</div><input maxlength="200" ${dis} value="${esc(salva ?? '')}" placeholder="Sua resposta">`;
    valor = () => $('input', el).value.trim() || null;
    respondida = () => !!valor();
  } else if (tipo === 'ordenar') {
    let escolhidas = Array.isArray(salva) ? [...salva] : [];
    el.innerHTML = `<div class="enun">${enun} ${marca}</div><p class="meta">Toque nas palavras na ordem certa. Toque de novo para devolver.</p>
      <div class="ord-resposta"></div><div class="ord-banco"></div>`;
    const desenhar = () => {
      const resto = [...q.partes]; escolhidas.forEach(p => { const k = resto.indexOf(p); if (k >= 0) resto.splice(k, 1); });
      $('.ord-resposta', el).innerHTML = escolhidas.map((p, k) => `<button type="button" class="chip sel" data-k="${k}" ${dis}>${esc(p)}</button>`).join('') || '<span class="meta">…</span>';
      $('.ord-banco', el).innerHTML = resto.map(p => `<button type="button" class="chip" data-p="${esc(p)}" ${dis}>${esc(p)}</button>`).join('');
      if (travado) return;
      $$('.ord-resposta .chip', el).forEach(b => b.onclick = () => { escolhidas.splice(+b.dataset.k, 1); desenhar(); });
      $$('.ord-banco .chip', el).forEach(b => b.onclick = () => { escolhidas.push(b.dataset.p); desenhar(); });
    };
    desenhar();
    valor = () => escolhidas.length ? escolhidas : null;
    respondida = () => escolhidas.length === q.partes.length;
  } else if (tipo === 'ligar') {
    el.innerHTML = `<div class="enun">${enun} ${marca}</div><table class="tabela ligar">${q.esquerda.map((e, k) => `<tr><td><b>${esc(e)}</b></td><td>
      <select data-k="${k}" ${dis}><option value="">Escolha…</option>${q.direita.map(d => `<option ${Array.isArray(salva) && salva[k] === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></td></tr>`).join('')}</table>`;
    valor = () => $$('select', el).map(s => s.value || null);
    respondida = () => valor().every(Boolean);
  } else if (tipo === 'falar') {
    let resp = salva && typeof salva === 'object' ? salva : null;
    let tentativas = 0;
    el.innerHTML = `<div class="enun">${enun} ${marca}</div>
      <div class="mic-linha">
        ${temMicrofone ? `<button type="button" class="mic" ${dis} aria-label="Responder falando">${ICO_MIC}</button>` : ''}
        <button type="button" class="btn sec peq" data-ouvir>${ICO_SOM} Ouvir a pergunta</button>
        <span class="meta tentativas">${travado ? '' : temMicrofone ? 'Toque no microfone e fale a resposta (até 3 tentativas)' : ''}</span>
      </div>
      ${!temMicrofone && !travado ? '<p class="meta">Seu navegador não reconhece voz. Digite a resposta:</p><input data-digitado maxlength="200">' : ''}
      <div class="ouvido">${resp?.ouvido ? `Você disse: “${esc(resp.ouvido)}”` : resp?.digitado ? `Você digitou: “${esc(resp.digitado)}”` : ''}</div>`;
    $('[data-ouvir]', el).onclick = () => ouvir(q.enunciado, 0.95);
    const mic = $('.mic', el);
    if (mic && !travado) mic.onclick = () => {
      if (tentativas >= 3) return;
      mic.classList.add('on'); $('.ouvido', el).textContent = 'Ouvindo…';
      gravar((alts) => {
        tentativas++;
        resp = { ouvido: alts[0], alternativas: alts.slice(0, 3) };
        $('.ouvido', el).innerHTML = `Você disse: “${esc(alts[0])}”`;
        $('.tentativas', el).textContent = tentativas >= 3 ? 'Fim das tentativas. Vale a última resposta.' : `Não ficou certo o que você disse? Grave de novo (${3 - tentativas} restante(s)).`;
        if (tentativas >= 3) mic.disabled = true;
      }, (msg) => { $('.ouvido', el).textContent = msg; }, () => mic.classList.remove('on'));
    };
    valor = () => {
      const dig = $('[data-digitado]', el)?.value.trim();
      return dig ? { digitado: dig } : resp;
    };
    respondida = () => valor() !== null;
  }
  return { el, valor: () => valor(), respondida: () => respondida() };
}

// ---------- Professor ----------
export function novaQuestao(tipo = 'escolha') {
  return { tipo, enunciado: '', opcoes: ['', '', '', ''], correta: 0, vf: true, aceitas: '', frase: '', pares: [{ a: '', b: '' }, { a: '', b: '' }, { a: '', b: '' }] };
}

// Junta a parte pública (aluno vê) com a chave (só o professor vê) para editar de novo.
export function paraEditor(pub, chave) {
  const q = { ...novaQuestao(pub.tipo || 'escolha'), enunciado: pub.enunciado || '' };
  switch (q.tipo) {
    case 'escolha': q.opcoes = pub.opcoes || ['', '']; q.correta = chave ?? 0; break;
    case 'vf': q.vf = chave !== false; break;
    case 'curta': q.aceitas = (chave || []).join('\n'); break;
    case 'ordenar': q.frase = (chave || []).some(p => p.includes(' ')) ? (chave || []).join(' / ') : (chave || []).join(' '); break;
    case 'ligar': q.pares = (pub.esquerda || []).map((a, k) => ({ a, b: (chave || [])[k] || '' })); break;
    case 'falar': q.aceitas = (chave || []).join('\n'); break;
  }
  return q;
}

// Separa a questão do editor em { pub, chave, erro }.
export function doEditor(q) {
  const enunciado = q.enunciado.trim();
  switch (q.tipo) {
    case 'escolha': {
      const opcoes = q.opcoes.map(o => o.trim());
      if (!enunciado || opcoes.some(o => !o)) return { erro: 'Preencha o enunciado e todas as alternativas.' };
      return { pub: { tipo: 'escolha', enunciado, opcoes }, chave: q.correta };
    }
    case 'vf':
      if (!enunciado) return { erro: 'Escreva a afirmação do verdadeiro ou falso.' };
      return { pub: { tipo: 'vf', enunciado }, chave: !!q.vf };
    case 'curta': {
      const aceitas = q.aceitas.split('\n').map(x => x.trim()).filter(Boolean);
      if (!enunciado || !aceitas.length) return { erro: 'Na resposta curta, escreva a pergunta e pelo menos uma resposta aceita.' };
      return { pub: { tipo: 'curta', enunciado }, chave: aceitas };
    }
    case 'ordenar': {
      const f = q.frase.trim();
      const partes = (f.includes('/') ? f.split('/') : f.split(/\s+/)).map(x => x.trim()).filter(Boolean);
      if (partes.length < 2) return { erro: 'No ordenar, escreva a frase correta (com pelo menos 2 partes).' };
      let mist = embaralhar(partes); for (let t = 0; t < 5 && mist.join('|') === partes.join('|'); t++) mist = embaralhar(partes);
      return { pub: { tipo: 'ordenar', enunciado: enunciado || 'Coloque na ordem certa:', partes: mist }, chave: partes };
    }
    case 'ligar': {
      const pares = q.pares.map(p => ({ a: p.a.trim(), b: p.b.trim() })).filter(p => p.a || p.b);
      if (pares.length < 2 || pares.some(p => !p.a || !p.b)) return { erro: 'No ligar colunas, preencha pelo menos 2 pares completos.' };
      return { pub: { tipo: 'ligar', enunciado: enunciado || 'Ligue as colunas:', esquerda: pares.map(p => p.a), direita: embaralhar(pares.map(p => p.b)) }, chave: pares.map(p => p.b) };
    }
    case 'falar': {
      const aceitas = q.aceitas.split('\n').map(x => x.trim()).filter(Boolean);
      if (!enunciado || !aceitas.length) return { erro: 'No "Responda falando", escreva a pergunta e pelo menos uma resposta aceita.' };
      return { pub: { tipo: 'falar', enunciado }, chave: aceitas };
    }
  }
  return { erro: 'Tipo de questão desconhecido.' };
}

// Formulário de uma questão no editor do professor.
export function editorQuestaoHTML(q, i, { soEscolha = false, semVoz = false } = {}) {
  const tipoSel = soEscolha ? '' : `<select data-campo="tipo" style="max-width:240px">${Object.entries(TIPOS).filter(([k]) => !semVoz || k !== 'falar').map(([k, v]) => `<option value="${k}" ${q.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
  let corpo = '';
  const enunLabel = { escolha: 'Pergunta', vf: 'Afirmação', curta: 'Pergunta', ordenar: 'Instrução (opcional)', ligar: 'Instrução (opcional)', falar: 'Pergunta (o aluno responde falando)' }[q.tipo];
  const enun = `<label>${enunLabel}</label><textarea data-campo="enunciado" style="min-height:56px">${esc(q.enunciado)}</textarea>`;
  if (q.tipo === 'escolha') {
    corpo = enun + q.opcoes.map((o, j) => `<div class="linha" style="align-items:center;margin-top:6px"><label class="opcao" style="margin:0" title="Marque a correta">
      <input type="radio" name="c${i}" value="${j}" ${q.correta === j ? 'checked' : ''}> ${LETRA(j)}</label>
      <input data-op="${j}" value="${esc(o)}" placeholder="Alternativa ${LETRA(j)}"></div>`).join('')
      + `<div class="acoes"><button type="button" class="btn sec peq" data-maisop>+ alternativa</button>
        ${q.opcoes.length > 2 ? '<button type="button" class="btn sec peq" data-menosop>− alternativa</button>' : ''}</div><p class="nota-rodape">Marque o círculo da alternativa correta.</p>`;
  } else if (q.tipo === 'vf') {
    corpo = enun + `<label>Resposta certa</label><select data-campo="vf"><option value="1" ${q.vf ? 'selected' : ''}>Verdadeiro</option><option value="0" ${!q.vf ? 'selected' : ''}>Falso</option></select>`;
  } else if (q.tipo === 'curta') {
    corpo = enun + `<label>Respostas aceitas (uma por linha)</label><textarea data-campo="aceitas" style="min-height:56px" placeholder="mitocôndria&#10;mitocondria">${esc(q.aceitas)}</textarea>
      <p class="nota-rodape">Acentos, maiúsculas e pontuação não fazem diferença.</p>`;
  } else if (q.tipo === 'ordenar') {
    corpo = enun + `<label>Frase na ordem certa</label><input data-campo="frase" value="${esc(q.frase)}" placeholder="A célula é a unidade básica da vida">
      <p class="nota-rodape">O site embaralha as palavras. Para juntar palavras num bloco, separe os blocos com / (ex.: O núcleo / guarda / o material genético).</p>`;
  } else if (q.tipo === 'ligar') {
    corpo = enun + `<label>Pares (coluna da esquerda ↔ coluna da direita)</label>` + q.pares.map((p, k) => `<div class="linha" style="margin-top:6px">
      <input data-par-a="${k}" value="${esc(p.a)}" placeholder="Ex.: Mitocôndria"><input data-par-b="${k}" value="${esc(p.b)}" placeholder="Ex.: Respiração celular"></div>`).join('')
      + `<div class="acoes"><button type="button" class="btn sec peq" data-maispar>+ par</button>${q.pares.length > 2 ? '<button type="button" class="btn sec peq" data-menospar>− par</button>' : ''}</div>`;
  } else if (q.tipo === 'falar') {
    corpo = enun + `<label>Respostas aceitas (uma por linha)</label><textarea data-campo="aceitas" style="min-height:56px" placeholder="mitocôndria&#10;mitocôndrias">${esc(q.aceitas)}</textarea>
      <p class="nota-rodape">O aluno fala a resposta e o site transcreve. Está certa se a fala tiver uma das respostas aceitas (acentos e maiúsculas não importam). Prefira respostas de uma ou duas palavras.</p>`;
  }
  return `<div class="questao-editor" data-i="${i}"><div class="linha" style="align-items:center"><b style="flex:none">Questão ${i + 1}</b>${tipoSel}
    <button type="button" class="btn sec peq" data-remq style="flex:none">Remover</button></div>${corpo}</div>`;
}

// Lê os campos de uma questão do editor de volta para o objeto.
export function lerEditorQuestao(box, q) {
  const v = (c) => $(`[data-campo="${c}"]`, box)?.value;
  if (v('tipo') && v('tipo') !== q.tipo) return { ...novaQuestao(v('tipo')), enunciado: v('enunciado') ?? q.enunciado };
  const n = { ...q, enunciado: v('enunciado') ?? '' };
  if (q.tipo === 'escolha') { n.opcoes = $$('[data-op]', box).map(x => x.value); n.correta = +($(`input[name=c${box.dataset.i}]:checked`, box)?.value ?? 0); }
  if (q.tipo === 'vf') n.vf = v('vf') === '1';
  if (q.tipo === 'curta' || q.tipo === 'falar') n.aceitas = v('aceitas');
  if (q.tipo === 'ordenar') n.frase = v('frase');
  if (q.tipo === 'ligar') n.pares = $$('[data-par-a]', box).map((x, k) => ({ a: x.value, b: $(`[data-par-b="${k}"]`, box).value }));
  return n;
}
