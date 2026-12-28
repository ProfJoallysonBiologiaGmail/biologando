// "Pedir atividades ao Claude": monta um pedido para colar no Claude e
// transforma a resposta (JSON) em atividades prontas para revisar no editor.
import { TIPOS, novaQuestao } from './questoes.js';
import { $, $$, esc, modal, toast } from './util.js';

const NIVEIS = { facil: 'fácil', medio: 'médio', dificil: 'difícil', misto: 'misturado (fácil, médio e difícil)' };

export function montarPedido(o) {
  const tiposQuiz = o.tipo === 'relampago' ? ['escolha'] : o.tiposQuestao;
  const exemplos = {
    escolha: '{ "tipo": "escolha", "pergunta": "…", "alternativas": ["…", "…", "…", "…"], "correta": 2 }',
    vf: '{ "tipo": "vf", "afirmacao": "…", "resposta": false }',
    curta: '{ "tipo": "curta", "pergunta": "…", "aceitas": ["…", "…"] }',
    ordenar: '{ "tipo": "ordenar", "instrucao": "…", "partes": ["primeiro bloco", "segundo bloco", "terceiro bloco"] }',
    ligar: '{ "tipo": "ligar", "instrucao": "…", "pares": [["termo", "definição"], ["termo", "definição"], ["termo", "definição"]] }',
    falar: '{ "tipo": "falar", "pergunta": "…", "aceitas": ["…", "…"] }',
  };
  const regrasTipo = {
    escolha: '"escolha": 4 alternativas plausíveis; "correta" é o índice da certa (0 = primeira). Varie a posição da certa entre as questões.',
    vf: '"vf": uma afirmação; "resposta" é true (verdadeira) ou false (falsa). Equilibre verdadeiras e falsas.',
    curta: '"curta": resposta de 1 a 3 palavras; em "aceitas" ponha todas as formas certas (singular e plural, com e sem artigo, sinônimos).',
    ordenar: '"ordenar": uma frase de Biologia dividida em 3 a 6 blocos, já na ordem certa (o site embaralha).',
    ligar: '"ligar": 3 a 5 pares (termo → definição curta).',
    falar: '"falar": pergunta que o aluno responde em voz alta com 1 ou 2 palavras; em "aceitas" ponha as formas certas (o site confere se a fala contém uma delas).',
  };
  const formato = o.tipo === 'aberta' ? '"questoes": []' : `"questoes": [\n        ${tiposQuiz.map(t => exemplos[t]).join(',\n        ')}\n      ]`;
  return `Você é um professor de Biologia do Ensino Médio brasileiro. Crie ${o.quantas} atividade${o.quantas > 1 ? 's' : ''} para a semana, para a turma ${o.turma || 'do Ensino Médio'} (${o.bimestre}º bimestre), sobre:

${o.tema}
${o.material ? `\nUse como base este material:\n"""\n${o.material}\n"""\n` : ''}
Regras:
- Português do Brasil, linguagem clara para adolescentes, conteúdo correto e alinhado à BNCC.
- Nível: ${NIVEIS[o.nivel]}.
${o.tipo === 'aberta'
    ? `- Cada atividade é de resposta escrita: em "instrucoes" escreva a proposta (uma ou duas perguntas para o aluno responder com as próprias palavras, em 5 a 10 linhas).`
    : `- Cada atividade tem ${o.numQuestoes} questões${o.tipo === 'relampago' ? '' : `, misturando estes tipos: ${tiposQuiz.map(t => TIPOS[t].replace('🎤 ', '')).join(', ')}`}.`}
${o.tipo === 'relampago' ? `- É um QUIZ RELÂMPAGO: o aluno vê a pergunta por 3 segundos e tem só 5 segundos para escolher. Use só múltipla escolha, perguntas diretas de no máximo 15 palavras e alternativas de no máximo 4 palavras.\n` : ''}${o.tipo === 'aberta' ? '' : tiposQuiz.map(t => `- ${regrasTipo[t]}\n`).join('')}${o.comTexto ? '- Inclua um "texto_apoio" de 100 a 180 palavras sobre o tema (ele pode ser ouvido em voz alta pelo aluno).\n' : '- Deixe "texto_apoio" vazio.\n'}${o.comVocab ? '- Inclua um "vocabulario" com 4 a 8 termos importantes e um significado curto.\n' : '- Deixe "vocabulario" vazio.\n'}
Responda SOMENTE com o JSON abaixo, dentro de um bloco de código, sem nenhum texto antes ou depois:

\`\`\`json
{
  "atividades": [
    {
      "titulo": "Semana X · …",
      "instrucoes": "…",
      "tipo": "${o.tipo}",
      "texto_apoio": "…",
      "vocabulario": [{ "termo": "…", "significado": "…" }],
      ${formato}
    }
  ]
}
\`\`\``;
}

// Lê o texto colado (com ou sem bloco de código) e devolve as atividades no formato do editor.
export function lerResposta(texto, padrao) {
  let t = String(texto || '').trim();
  const bloco = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (bloco) t = bloco[1];
  const ini = t.indexOf('{'), fim = t.lastIndexOf('}');
  if (ini < 0 || fim < ini) throw new Error('Não encontrei o JSON na resposta. Copie a resposta inteira do Claude.');
  let dados;
  try { dados = JSON.parse(t.slice(ini, fim + 1)); }
  catch { throw new Error('A resposta não é um JSON válido. Peça ao Claude: "Mande de novo só o JSON".'); }
  const lista = Array.isArray(dados) ? dados : Array.isArray(dados.atividades) ? dados.atividades : [dados];
  const avisos = [];
  const ativs = lista.map((a, k) => {
    const tipo = ['quiz', 'relampago', 'aberta'].includes(a.tipo) ? a.tipo : padrao.tipo;
    const questoes = (Array.isArray(a.questoes) ? a.questoes : []).map((x, i) => {
      const qq = converterQuestao(x, tipo);
      if (!qq) avisos.push(`Atividade ${k + 1}, questão ${i + 1}: tipo "${esc(x?.tipo)}" não reconhecido (ignorada).`);
      return qq;
    }).filter(Boolean);
    return {
      titulo: String(a.titulo || `Atividade ${k + 1}`).slice(0, 200),
      descricao: String(a.instrucoes || a.descricao || ''),
      texto: String(a.texto_apoio || a.texto || ''),
      vocabulario: (Array.isArray(a.vocabulario) ? a.vocabulario : []).filter(v => v && v.termo)
        .map(v => ({ termo: String(v.termo), significado: String(v.significado || '') })),
      tipo, questoes, bimestre: padrao.bimestre, turma: padrao.turma || null, moedas: padrao.moedas,
    };
  });
  if (!ativs.length) throw new Error('A resposta não tem nenhuma atividade.');
  return { ativs, avisos };
}

function converterQuestao(x, tipoAtiv) {
  if (!x || typeof x !== 'object') return null;
  const tipo = tipoAtiv === 'relampago' ? 'escolha' : x.tipo;
  const enun = String(x.pergunta || x.afirmacao || x.enunciado || x.instrucao || '');
  const lista = (v) => (Array.isArray(v) ? v : v != null ? [v] : []).map(String).filter(Boolean);
  const qq = { ...novaQuestao(tipo), enunciado: enun };
  switch (tipo) {
    case 'escolha': {
      const ops = lista(x.alternativas || x.opcoes).slice(0, 6);
      qq.opcoes = ops.length >= 2 ? ops : ['', '', '', ''];
      const c = Number.isInteger(x.correta) ? x.correta : ops.indexOf(String(x.correta));
      qq.correta = c >= 0 && c < qq.opcoes.length ? c : 0;
      return qq;
    }
    case 'vf': qq.vf = x.resposta === true || /^(v|verdadeir|true)/i.test(String(x.resposta)); return qq;
    case 'curta': case 'falar': qq.aceitas = lista(x.aceitas || x.resposta).join('\n'); return qq;
    case 'ordenar': qq.frase = lista(x.partes || x.blocos).join(' / ') || String(x.frase || ''); return qq;
    case 'ligar': {
      const pares = (Array.isArray(x.pares) ? x.pares : []).map(p => Array.isArray(p) ? { a: String(p[0] ?? ''), b: String(p[1] ?? '') }
        : { a: String(p?.a ?? p?.termo ?? ''), b: String(p?.b ?? p?.definicao ?? '') });
      if (pares.length >= 2) qq.pares = pares;
      return qq;
    }
  }
  return null;
}

// Janela do gerador. aoImportar(atividade) abre o editor com a atividade preenchida.
export function abrirPedidoIA({ turmas, bimestre, turma }, aoImportar) {
  modal(`<h3>✨ Pedir atividades ao Claude</h3>
    <p class="sub">Preencha, copie o pedido, cole no Claude e traga a resposta de volta. Você revisa tudo antes de publicar.</p>
    <div class="card" style="margin-bottom:12px"><b>1. O que você quer</b>
      <label>Tema da semana</label><textarea id="ia-tema" style="min-height:56px" placeholder="Ex.: Organelas citoplasmáticas: mitocôndria, ribossomo, complexo golgiense e retículo endoplasmático"></textarea>
      <div class="linha"><div><label>Turma</label><select id="ia-turma"><option value="">Ensino Médio (geral)</option>${turmas.map(t => `<option ${t === turma ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
        <div><label>Bimestre</label><select id="ia-bim">${[1, 2, 3, 4].map(b => `<option value="${b}" ${b == bimestre ? 'selected' : ''}>${b}º bimestre</option>`).join('')}</select></div></div>
      <div class="linha"><div><label>Tipo de atividade</label><select id="ia-tipo"><option value="quiz">Questões (correção automática)</option>
          <option value="relampago">⚡ Quiz relâmpago</option><option value="aberta">Resposta escrita</option></select></div>
        <div><label>Quantas atividades</label><select id="ia-quantas"><option>1</option><option>2</option><option>3</option></select></div></div>
      <div class="linha" id="ia-linha-q"><div><label>Questões por atividade</label><input id="ia-num" type="number" min="3" max="20" value="8"></div>
        <div><label>Nível</label><select id="ia-nivel">${Object.entries(NIVEIS).map(([k, v]) => `<option value="${k}" ${k === 'misto' ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
      <div id="ia-tipos"><label>Tipos de questão</label><div class="cr-itens">${Object.entries(TIPOS).map(([k, v]) =>
        `<label class="chip sel" style="cursor:pointer"><input type="checkbox" value="${k}" checked style="width:auto;margin-right:4px">${v}</label>`).join('')}</div></div>
      <div class="linha" style="margin-top:8px"><label class="opcao"><input type="checkbox" id="ia-texto" checked> Texto de apoio</label>
        <label class="opcao"><input type="checkbox" id="ia-vocab" checked> Vocabulário</label></div>
      <label>Material de base (opcional)</label><textarea id="ia-mat" style="min-height:56px" placeholder="Cole aqui um trecho do livro ou da sua aula, se quiser."></textarea>
      <div class="acoes"><button class="btn" id="ia-gerar">Gerar pedido</button></div>
    </div>
    <div class="card hidden" id="ia-passo2" style="margin-bottom:12px"><b>2. Copie e cole no Claude</b>
      <div class="pedido" id="ia-pedido"></div>
      <div class="acoes"><button class="btn" id="ia-copiar">📋 Copiar pedido</button>
        <a class="btn sec" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir o Claude ↗</a></div></div>
    <div class="card"><b>3. Cole aqui a resposta do Claude</b>
      <textarea id="ia-resp" style="min-height:90px" placeholder='Cole a resposta inteira (o bloco que começa com { "atividades": … }).'></textarea>
      <div id="ia-msg"></div>
      <div class="acoes"><button class="btn ouro" id="ia-importar">Importar para o editor</button><button class="btn sec" data-fechar>Fechar</button></div></div>`,
    (m, fechar) => {
      const opcoes = () => ({
        tema: $('#ia-tema', m).value.trim(), turma: $('#ia-turma', m).value, bimestre: +$('#ia-bim', m).value,
        tipo: $('#ia-tipo', m).value, quantas: +$('#ia-quantas', m).value,
        numQuestoes: Math.min(20, Math.max(3, +$('#ia-num', m).value || 8)), nivel: $('#ia-nivel', m).value,
        tiposQuestao: $$('#ia-tipos input:checked', m).map(i => i.value),
        comTexto: $('#ia-texto', m).checked, comVocab: $('#ia-vocab', m).checked, material: $('#ia-mat', m).value.trim(),
      });
      const ajustar = () => {
        const tp = $('#ia-tipo', m).value;
        $('#ia-tipos', m).classList.toggle('hidden', tp !== 'quiz');
        $('#ia-linha-q', m).classList.toggle('hidden', tp === 'aberta');
      };
      $('#ia-tipo', m).onchange = ajustar; ajustar();
      $$('#ia-tipos input', m).forEach(i => i.onchange = () => i.closest('.chip').classList.toggle('sel', i.checked));
      $('#ia-gerar', m).onclick = () => {
        const o = opcoes();
        if (!o.tema) return toast('Escreva o tema da semana.');
        if (o.tipo === 'quiz' && !o.tiposQuestao.length) return toast('Marque pelo menos um tipo de questão.');
        $('#ia-pedido', m).textContent = montarPedido(o);
        $('#ia-passo2', m).classList.remove('hidden');
        $('#ia-passo2', m).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };
      $('#ia-copiar', m).onclick = async () => {
        const t = $('#ia-pedido', m).textContent;
        try { await navigator.clipboard.writeText(t); toast('Pedido copiado! Agora cole no Claude.'); }
        catch {
          const r = document.createRange(); r.selectNodeContents($('#ia-pedido', m));
          const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
          toast('Selecionei o texto. Use Ctrl+C (ou Copiar) para copiar.');
        }
      };
      $('#ia-importar', m).onclick = () => {
        const o = opcoes();
        let r;
        try { r = lerResposta($('#ia-resp', m).value, { tipo: o.tipo, bimestre: o.bimestre, turma: o.turma, moedas: 20 }); }
        catch (e) { $('#ia-msg', m).innerHTML = `<div class="msg erro">${esc(e.message)}</div>`; return; }
        const aviso = r.avisos.length ? `<div class="msg erro">${r.avisos.join('<br>')}</div>` : '';
        if (r.ativs.length === 1) { fechar(); aoImportar(r.ativs[0]); if (r.avisos.length) toast(r.avisos[0]); return; }
        $('#ia-msg', m).innerHTML = `${aviso}<div class="msg ok">${r.ativs.length} atividades encontradas. Abra cada uma para revisar e salvar:</div>
          <div class="lista">${r.ativs.map((a, k) => `<div class="card item"><div class="corpo"><b>${esc(a.titulo)}</b>
            <div class="meta">${a.tipo === 'aberta' ? 'resposta escrita' : `${a.questoes.length} questões`}</div></div>
            <button class="btn peq" data-imp="${k}">Revisar</button></div>`).join('')}</div>`;
        $$('[data-imp]', m).forEach(b => b.onclick = () => { b.textContent = '✔ Aberta'; b.classList.add('sec'); aoImportar(r.ativs[+b.dataset.imp]); });
      };
    });
}
