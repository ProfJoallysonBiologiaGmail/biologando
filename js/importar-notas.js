// Importar notas de uma planilha: escolhe as colunas, confere os nomes e só então grava.
import { lerPlanilha } from './planilha.js';
import { sb, $, $$, esc, q, toast, erroMsg, num, modal } from './util.js';

export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// '7,5' ou '7.5' -> 7.5; vazio, '-' ou texto -> null
export function lerNota(s) {
  const t = String(s ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?(e-?\d+)?$/i.test(t) ? Math.round(Number(t) * 100) / 100 : null;
}

// Acha a linha de títulos, a coluna dos nomes e as colunas com notas
export function analisar(linhas, bimPadrao) {
  const ehNome = (c) => /^(alunos?( a)?|alunas?|nomes?|nome (completo|do aluno|da aluna|dos alunos)|estudantes?|nome do estudante)$/.test(normalizar(c));
  const lin = linhas.findIndex(l => l.some(ehNome));
  if (lin < 0) return null;
  const cab = linhas[lin], colNome = cab.findIndex(ehNome);
  const colTurma = cab.findIndex(c => normalizar(c) === 'turma');
  const dados = linhas.slice(lin + 1).filter(l => (l[colNome] || '').trim());
  const colunas = [];
  const largura = Math.max(cab.length, ...dados.map(l => l.length));
  for (let k = 0; k < largura; k++) {
    const titulo = (cab[k] || '').trim(), n = normalizar(titulo);
    if (k === colNome || k === colTurma || !titulo || /^(n|no|num|numero|matricula|ra|id|chamada|sinapses|vistos?|faltas?)$/.test(n)) continue;
    const vals = dados.map(l => lerNota(l[k])).filter(v => v != null);
    if (!vals.length) continue;
    const b = n.match(/\b([1-4]) ?[oa]? ?(b|bim|bimestre)\b/);
    // só "1º bim" (ou "média do 1º bim"): é a média pronta do bimestre
    const soBim = b && !n.replace(b[0], '').replace(/\b(media|nota|do|final)\b/g, '').trim();
    const calculada = /^(media|soma|total|resultado|media (final|anual|geral|do ano)|nota final)$/.test(n);
    // um valor errado (12 em vez de 1,2) não muda a escala da coluna inteira
    const maior = Math.max(...vals), acimaDe10 = vals.filter(v => v > 10).length > vals.length / 2;
    colunas.push({ k, titulo, nome: (soBim ? 'Média do bimestre' : titulo).slice(0, 60), bim: b ? +b[1] : bimPadrao,
      max: !acimaDe10 ? 10 : maior <= 100 ? 100 : Math.ceil(maior), usar: !calculada, vals: vals.length });
  }
  return { colNome, colTurma, dados, colunas };
}

// Nome igual (sem acento nem maiúscula) ou, se só um aluno servir, nome parecido (faltando sobrenome)
export function acharAluno(nome, turma, alunos) {
  const n = normalizar(nome), t = normalizar(turma);
  const daTurma = t ? alunos.filter(a => { const x = normalizar(a.turma); return x === t || x.endsWith(' ' + t); }) : [];
  const base = daTurma.length ? daTurma : alunos;
  const iguais = base.filter(a => normalizar(a.nome) === n);
  if (iguais.length) return iguais.length === 1 ? { id: iguais[0].id, igual: true } : { id: '', repetido: true };
  const p = n.split(' ');
  const parecidos = base.filter(a => {
    const o = normalizar(a.nome).split(' '), [menor, maior] = p.length <= o.length ? [p, o] : [o, p];
    return menor.length >= 2 && menor[0] === maior[0] && menor.every(x => maior.includes(x));
  });
  return { id: parecidos.length === 1 ? parecidos[0].id : '' };
}

export function abrirImportarNotas({ alunos, turmas, turma, bimestre }, aoTerminar) {
  modal(`<h3>⬆ Importar notas de uma planilha</h3>
    <p class="sub">Aceita Excel (.xlsx) e .csv. Precisa ter uma coluna <b>Aluno</b> (ou Nome) e uma coluna para cada nota. Você confere tudo antes de gravar.</p>
    <label>Planilha</label><input type="file" id="im-arq" accept=".xlsx,.csv,.txt">
    <div class="linha"><div><label>Turma</label><select id="im-turma"><option value="">Todas (procurar pelo nome)</option>${turmas.map(t => `<option ${t === turma ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      <div id="im-aba-box" class="hidden"><label>Aba da planilha</label><select id="im-aba"></select></div></div>
    <div id="im-corpo"></div>
    <div class="acoes"><button class="btn" id="im-ok" disabled>Importar</button><button class="btn sec" data-fechar>Cancelar</button></div>`,
  (m, fechar) => {
    let abas = [], an = null, pares = [], existentes = new Set(), vez = 0;
    const corpo = $('#im-corpo', m), ok = $('#im-ok', m);
    const candidatos = () => { const t = $('#im-turma', m).value; return alunos.filter(a => !t || a.turma === t); };
    const falha = (msg) => { an = null; ok.disabled = true; corpo.innerHTML = `<div class="msg erro">${esc(msg)}</div>`; };

    $('#im-arq', m).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      falha('Lendo…');
      try { abas = (await lerPlanilha(f)).filter(a => a.linhas.length); } catch (err) { return falha(erroMsg(err)); }
      if (!abas.length) return falha('A planilha está vazia.');
      $('#im-aba-box', m).classList.toggle('hidden', abas.length < 2);
      const t = normalizar($('#im-turma', m).value);
      const daTurma = abas.findIndex(a => t && normalizar(a.nome) && t.endsWith(normalizar(a.nome)));
      const comAlunos = abas.findIndex(a => analisar(a.linhas, bimestre));
      $('#im-aba', m).innerHTML = abas.map((a, k) => `<option value="${k}" ${k === Math.max(0, daTurma >= 0 ? daTurma : comAlunos) ? 'selected' : ''}>${esc(a.nome)}</option>`).join('');
      montar();
    };
    $('#im-aba', m).onchange = $('#im-turma', m).onchange = () => { if (abas.length) montar(); };

    async function montar() {
      const minha = ++vez, cand = candidatos();
      an = analisar(abas[+$('#im-aba', m).value || 0].linhas, bimestre);
      if (!an) return falha('Não achei a coluna dos nomes. Escreva "Aluno" ou "Nome" no topo dessa coluna.');
      if (!an.dados.length) return falha('Não há nomes embaixo do título da coluna.');
      if (!an.colunas.length) return falha('Não achei colunas com notas. Cada nota precisa de um título no topo da coluna.');
      if (!cand.length) return falha('Nenhum aluno aprovado nesta turma ainda. Os alunos precisam entrar no site antes de receber notas.');
      ok.disabled = true; corpo.innerHTML = '<div class="msg ok">Conferindo os nomes…</div>';
      pares = an.dados.map(l => ({ l, nome: l[an.colNome], ...acharAluno(l[an.colNome], an.colTurma >= 0 ? l[an.colTurma] : '', cand) }));
      let ns;
      try { ns = await q(sb.from('notas').select('aluno_id,bimestre,descricao').in('aluno_id', cand.map(a => a.id))); }
      catch (e) { if (minha === vez) falha(erroMsg(e)); return; }
      if (minha !== vez) return;
      existentes = new Set(ns.map(n => `${n.aluno_id}|${n.bimestre}|${n.descricao}`));
      const conferir = pares.map((p, i) => ({ p, i })).filter(({ p }) => !p.igual);
      corpo.innerHTML = `<h3 style="margin-top:16px">Notas encontradas</h3>
        ${an.colunas.map((c, i) => `<div class="card im-col"><label class="opcao" style="margin:0"><input type="checkbox" data-usar="${i}" ${c.usar ? 'checked' : ''}> ${esc(c.titulo)} <span class="meta">${c.vals} nota(s)</span></label>
          <div class="linha"><div style="flex:2"><label>Nome no site</label><input data-nome="${i}" maxlength="60" value="${esc(c.nome)}"></div>
          <div><label>Bimestre</label><select data-bim="${i}">${[1, 2, 3, 4].map(b => `<option value="${b}" ${b === c.bim ? 'selected' : ''}>${b}º</option>`).join('')}</select></div>
          <div><label>Vale</label><input data-max="${i}" type="number" min="0.5" step="0.5" value="${c.max}"></div></div></div>`).join('')}
        <h3 style="margin-top:16px">Alunos</h3>
        <p class="meta">${pares.length - conferir.length} de ${pares.length} nome(s) iguais aos do site.${conferir.length ? ' Confira os outros:' : ''}</p>
        ${conferir.length ? `<div class="rolagem"><table class="tabela"><tr><th>Na planilha</th><th>No site</th></tr>${conferir.map(({ p, i }) => `<tr><td>${esc(p.nome)}</td><td>
          <select data-par="${i}"><option value="">Não importar</option>${cand.map(a => `<option value="${a.id}" ${a.id === p.id ? 'selected' : ''}>${esc(a.nome)}${$('#im-turma', m).value ? '' : ` (${esc(a.turma || '')})`}</option>`).join('')}</select></td></tr>`).join('')}</table></div>
          <p class="nota-rodape">Quem ainda não entrou no site não aparece na lista. Depois que o aluno entrar, importe a mesma planilha de novo.</p>` : ''}
        <div id="im-resumo"></div>`;
      $$('input,select', corpo).forEach(x => x.oninput = resumir);
      resumir();
    }

    // Lê a tela e devolve o que seria gravado
    function calcular() {
      $$('[data-par]', corpo).forEach(s => { pares[+s.dataset.par].id = s.value; });
      const cols = an.colunas.map((c, i) => ({ k: c.k, usar: $(`[data-usar="${i}"]`, corpo).checked, nome: $(`[data-nome="${i}"]`, corpo).value.trim(),
        bim: +$(`[data-bim="${i}"]`, corpo).value, max: +$(`[data-max="${i}"]`, corpo).value })).filter(c => c.usar);
      const erros = [], linhas = new Map(); let fora = 0, invalidas = 0;
      if (cols.some(c => !c.nome)) erros.push('Dê um nome a cada nota marcada.');
      if (cols.some(c => !(c.max > 0 && c.max < 1000))) erros.push('Confira o valor máximo ("Vale") de cada nota.');
      if (new Set(cols.map(c => c.bim + '|' + c.nome)).size < cols.length) erros.push('Duas notas do mesmo bimestre estão com o mesmo nome.');
      const ids = pares.map(p => p.id).filter(Boolean);
      const rep = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
      if (rep.length) erros.push(`Mais de uma linha da planilha está ligada a: ${rep.map(id => alunos.find(a => a.id === id)?.nome).join(', ')}.`);
      pares.filter(p => p.id).forEach(p => cols.forEach(c => {
        const bruto = (p.l[c.k] || '').trim(), v = lerNota(bruto);
        if (v == null) { if (/\d/.test(bruto)) invalidas++; return; }
        if (v > c.max) { fora++; return; }
        linhas.set(`${p.id}|${c.bim}|${c.nome}`, { aluno_id: p.id, bimestre: c.bim, descricao: c.nome, valor: v, valor_max: c.max });
      }));
      return { erros, linhas, fora, invalidas, trocas: [...linhas.keys()].filter(k => existentes.has(k)).length };
    }
    function resumir() {
      const r = calcular(), n = r.linhas.size;
      const avisos = [r.trocas && `${r.trocas} nota(s) que já estão no site serão trocadas pelas da planilha.`,
        r.fora && `${r.fora} nota(s) acima do valor máximo ficarão de fora.`, r.invalidas && `${r.invalidas} célula(s) que não consegui ler como nota ficarão de fora.`].filter(Boolean);
      $('#im-resumo', corpo).innerHTML = r.erros.map(e => `<div class="msg erro">${esc(e)}</div>`).join('') + (avisos.length ? `<div class="msg aviso">${avisos.join('<br>')}</div>` : '');
      ok.disabled = !n || !!r.erros.length; ok.textContent = n ? `Importar ${num(n)} nota(s)` : 'Importar';
    }
    ok.onclick = async () => {
      const r = calcular(); if (r.erros.length || !r.linhas.size) return resumir();
      ok.disabled = true;
      try {
        await q(sb.from('notas').upsert([...r.linhas.values()], { onConflict: 'aluno_id,bimestre,descricao' }));
        toast(`${r.linhas.size} nota(s) importada(s)!`); fechar(); aoTerminar([...r.linhas.values()][0].bimestre);
      } catch (e) { toast(erroMsg(e)); ok.disabled = false; }
    };
  });
}
