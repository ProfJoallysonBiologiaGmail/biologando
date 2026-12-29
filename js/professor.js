import { TIPOS, novaQuestao, paraEditor, doEditor, editorQuestaoHTML, lerEditorQuestao } from './questoes.js';
import { sb, $, $$, esc, q, toast, erroMsg, num, dataBR, dataHora, abas, vazio, modal, linkSeguro, baixarCSV, imprimirTabela, TIPO_AVISO, ICONE_AVISO } from './util.js';
import { abrirPedidoIA } from './pedido-ia.js';
import { avatarHTML } from './avatar.js';
import { abrirImportarNotas } from './importar-notas.js';
import { avisarCelulares, estadoPush, ligarPush, testarPush } from './push.js';
import { tempoTexto } from './prova.js';

const ABAS = [
  ['alunos', 'Alunos', 'alunos'],
  ['lista', 'Lista de alunos', 'alunos'],
  ['atividades', 'Atividades', 'atividades'],
  ['vistos', 'Vistos', 'vistos'],
  ['notas', 'Notas', 'notas'],
  ['bonus', 'Sinapses e extras', 'extras'],
  ['perguntas', 'Mensagens', 'pergunte'],
  ['desempenho', 'Desempenho', 'grafico'],
  ['avisos', 'Avisos', 'notificacoes'],
  ['config', 'Ajustes', 'config'],
];

const rotuloTipo = (a) => a.tipo === 'quiz' ? `${a.total_questoes} questões`
  : a.tipo === 'relampago' ? `⚡ relâmpago (${a.total_questoes}, ${a.tempo_resposta}s)`
  : a.tipo === 'prova' ? `📝 prova (${a.total_questoes} questões, ${tempoTexto(a.tempo_resposta)} cada)` : 'resposta escrita';

export async function iniciarProfessor(main, estado) {
  let aba = sessionStorage.getItem('aba-prof') || 'alunos';
  let alunos = [], saldos = {}, pendPerguntas = 0;
  let filtroTurma = sessionStorage.getItem('turma-prof') || '';
  const cfg = () => estado.config;

  async function carregarBase() {
    const [als, ms, pp] = await Promise.all([
      q(sb.from('perfis').select('*').eq('papel', 'aluno').order('nome')),
      q(sb.from('moedas').select('aluno_id,valor')),
      q(sb.from('perguntas').select('id').is('resposta', null).is('destino', null)),
    ]);
    alunos = als; saldos = {};
    ms.forEach(m => saldos[m.aluno_id] = (saldos[m.aluno_id] || 0) + m.valor);
    pendPerguntas = pp.length;
  }

  const aprovados = () => alunos.filter(a => a.aprovado && (!filtroTurma || a.turma === filtroTurma));
  const turmaSelect = (id = 'f-turma', todas = true) => `<select id="${id}">${todas ? '<option value="">Todas as turmas</option>' : ''}
    ${cfg().turmas.map(t => `<option ${t === filtroTurma ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const bimSelect = (id = 'f-bim', sel = cfg().bimestre_atual) => `<select id="${id}">${[1, 2, 3, 4].map(b => `<option value="${b}" ${b == sel ? 'selected' : ''}>${b}º bimestre</option>`).join('')}</select>`;
  function ligarFiltroTurma(el, depois) {
    const s = $('#f-turma', el); if (!s) return;
    s.onchange = () => { filtroTurma = s.value; sessionStorage.setItem('turma-prof', filtroTurma); depois(); };
  }

  function render() {
    const pendentes = alunos.filter(a => !a.aprovado).length;
    main.innerHTML = `
      <section class="stats">
        <div class="card stat"><div class="valor">${alunos.filter(a => a.aprovado).length}</div><div class="rotulo">alunos</div></div>
        <div class="card stat moeda"><div class="valor">${pendentes}</div><div class="rotulo">cadastros a aprovar</div></div>
        <div class="card stat"><div class="valor">${pendPerguntas}</div><div class="rotulo">mensagens sem resposta</div></div>
      </section>
      ${abas(ABAS, aba, { alunos: pendentes || '', perguntas: pendPerguntas || '' })}
      <section id="aba-conteudo"><div class="vazio">Carregando…</div></section>`;
    $$('.aba', main).forEach(b => b.onclick = () => { aba = b.dataset.aba; sessionStorage.setItem('aba-prof', aba); render(); });
    const el = $('#aba-conteudo', main);
    ({ alunos: tAlunos, lista: tLista, atividades: tAtividades, vistos: tVistos, notas: tNotas, bonus: tBonus, desempenho: tDesempenho, perguntas: tPerguntas, avisos: tAvisos, config: tConfig })[aba](el)
      .catch?.(e => toast(erroMsg(e)));
  }

  async function recarregar() { await carregarBase(); render(); }

  // ---------- Alunos ----------
  async function tAlunos(el) {
    const pend = alunos.filter(a => !a.aprovado);
    const lista = aprovados();
    el.innerHTML = `
      ${pend.length ? `<h2>Cadastros a aprovar</h2><p class="sub">Confira se o nome escolhido é mesmo desse aluno antes de aprovar. Se estiver errado, recuse: o nome volta para a lista.</p>
        <div class="lista" style="margin-bottom:22px">${pend.map(a => `<div class="card item"><div style="font-size:1.8rem">${avatarHTML(a)}</div>
          <div class="corpo"><b>${esc(a.nome)}</b><div class="meta">${esc(a.turma || 'sem turma')} · escolheu o nome em ${dataBR(a.criado_em)}</div></div>
          <button class="btn peq" data-aprovar="${a.id}">Aprovar</button><button class="btn perigo peq" data-recusar="${a.id}">Recusar</button></div>`).join('')}
          ${pend.length > 1 ? '<div><button class="btn sec peq" id="aprovar-todos">Aprovar todos</button></div>' : ''}</div>` : ''}
      <h2>Alunos</h2><p class="sub">${lista.length} aluno(s)</p>
      <div class="linha" style="margin-bottom:4px">${turmaSelect()}</div>
      <div class="barra-ferramentas"><button class="btn sec peq" id="al-csv">⬇ Baixar planilha (.csv)</button><button class="btn sec peq" id="al-imp">🖨 Imprimir lista</button></div>
      ${lista.length ? `<div class="card rolagem"><table class="tabela"><tr><th></th><th>Nome</th><th>Turma</th><th>Sinapses</th><th title="Monitores respondem dúvidas dos colegas da turma">Monitor</th><th></th></tr>
        ${lista.map(a => `<tr><td style="font-size:1.4rem">${avatarHTML(a)}</td><td><b>${esc(a.nome)}</b></td>
          <td><select data-turma="${a.id}" style="min-width:110px">${cfg().turmas.map(t => `<option ${t === a.turma ? 'selected' : ''}>${esc(t)}</option>`).join('')}
            ${a.turma && !cfg().turmas.includes(a.turma) ? `<option selected>${esc(a.turma)}</option>` : ''}</select></td>
          <td>${saldos[a.id] || 0}</td>
          <td><button class="btn ${a.monitor ? 'ouro' : 'sec'} peq" data-monitor="${a.id}" title="${a.monitor ? 'Tirar de monitor' : 'Tornar monitor'}">${a.monitor ? '⭐ Sim' : '☆ Não'}</button></td>
          <td style="white-space:nowrap"><button class="btn sec peq" data-excluir="${a.id}" title="Remover">🗑</button></td></tr>`).join('')}</table></div>`
        : vazio('👩‍🎓', 'Nenhum aluno aprovado nesta turma ainda. Cadastre os nomes em "Lista de alunos" e peça para entrarem com o Google.')}`;
    ligarFiltroTurma(el, render);
    const tabelaAlunos = () => [['Nome', 'Turma', 'Sinapses', 'Monitor'], ...lista.map(a => [a.nome, a.turma || '', saldos[a.id] || 0, a.monitor ? 'sim' : ''])];
    $('#al-csv', el).onclick = () => baixarCSV(`alunos ${filtroTurma || 'todas as turmas'}`, tabelaAlunos());
    $('#al-imp', el).onclick = () => imprimirTabela(`Alunos · ${filtroTurma || 'todas as turmas'}`, tabelaAlunos());
    $$('[data-monitor]', el).forEach(b => b.onclick = async () => {
      const a = alunos.find(x => x.id === b.dataset.monitor);
      try { await q(sb.from('perfis').update({ monitor: !a.monitor }).eq('id', a.id)); a.monitor = !a.monitor;
        toast(a.monitor ? `${a.nome} agora é monitor(a) da turma ${a.turma || ''}.` : `${a.nome} não é mais monitor(a).`); render(); }
      catch (e) { toast(erroMsg(e)); }
    });
    const aprovar = async (ids) => { try { await q(sb.from('perfis').update({ aprovado: true }).in('id', ids)); toast('Aprovado!'); await recarregar(); } catch (e) { toast(erroMsg(e)); } };
    $$('[data-aprovar]', el).forEach(b => b.onclick = () => aprovar([b.dataset.aprovar]));
    $('#aprovar-todos', el)?.addEventListener('click', () => aprovar(pend.map(a => a.id)));
    const remover = async (id) => {
      const a = alunos.find(x => x.id === id);
      if (!confirm(`Remover ${a.nome}? Todas as notas, vistos e sinapses dele serão apagados, e o nome volta a ficar livre na lista.`)) return;
      try { await q(sb.from('perfis').delete().eq('id', id)); toast('Removido.'); await recarregar(); } catch (e) { toast(erroMsg(e)); }
    };
    $$('[data-recusar]', el).forEach(b => b.onclick = () => remover(b.dataset.recusar));
    $$('[data-excluir]', el).forEach(b => b.onclick = () => remover(b.dataset.excluir));
    $$('[data-turma]', el).forEach(s => s.onchange = async () => {
      try { await q(sb.from('perfis').update({ turma: s.value }).eq('id', s.dataset.turma)); alunos.find(a => a.id === s.dataset.turma).turma = s.value; toast('Turma alterada.'); }
      catch (e) { toast(erroMsg(e)); }
    });
  }

  // ---------- Lista de alunos ----------
  async function tLista(el) {
    const linhas = await q(sb.from('alunos_lista').select('id, nome, escola, turma, perfil_id, vinculado_em').order('escola').order('turma').order('nome'));
    const escolas = [...new Set(linhas.map(l => l.escola))];
    const livres = linhas.filter(l => !l.perfil_id).length;
    el.innerHTML = `<h2>Lista de alunos</h2>
      <p class="sub">O aluno entra com o Google e escolhe a escola, a turma e o próprio nome nesta lista. Os nomes ficam só no banco, e cada aluno vê apenas os nomes ainda livres da turma que escolheu.</p>
      <div class="card">
        <b>Adicionar alunos</b>
        <p class="meta" style="margin:4px 0 8px">Cole uma linha por aluno: <b>nome; escola; turma</b>. Também dá para copiar as três colunas direto de uma planilha.</p>
        <textarea id="li-texto" rows="6" placeholder="Ana Beatriz Lima; OGB; 1º Ano A&#10;Bruno Reis; Dom Marcelo; 2º Ano B"></textarea>
        <div class="acoes"><button class="btn" id="li-importar">Adicionar à lista</button></div>
        <div id="li-msg"></div>
      </div>
      <p class="sub" style="margin-top:18px">${linhas.length} nome(s) · ${linhas.length - livres} já escolhido(s) · ${livres} livre(s)</p>
      ${linhas.length ? escolas.map(e => `<h3 style="margin-top:14px">${esc(e)}</h3><div class="card rolagem"><table class="tabela">
        <tr><th>Turma</th><th>Nome</th><th>Situação</th><th></th></tr>
        ${linhas.filter(l => l.escola === e).map(l => `<tr><td>${esc(l.turma)}</td><td><b>${esc(l.nome)}</b></td>
          <td>${l.perfil_id ? `✅ escolhido em ${dataBR(l.vinculado_em)}` : '<span class="meta">livre</span>'}</td>
          <td style="white-space:nowrap">${l.perfil_id
            ? `<button class="btn sec peq" data-desfazer="${l.id}" title="Soltar o nome e apagar a conta ligada a ele">Desfazer</button>`
            : `<button class="btn sec peq" data-tirar="${l.id}" title="Tirar da lista">🗑</button>`}</td></tr>`).join('')}
      </table></div>`).join('') : vazio('📋', 'A lista está vazia. Cole os nomes acima.')}`;
    $('#li-importar', el).onclick = async () => {
      const itens = $('#li-texto', el).value.split(/\r?\n/).map(t => t.trim()).filter(Boolean).map(t => {
        const p = t.split(/\t|;/).map(x => x.trim());
        return { nome: p[0], escola: p[1], turma: p[2] };
      });
      if (!itens.length) return toast('Cole pelo menos uma linha.');
      const ruins = itens.filter(i => !i.nome || !i.escola || !i.turma);
      if (ruins.length) {
        $('#li-msg', el).innerHTML = `<div class="msg erro">${ruins.length} linha(s) sem nome, escola ou turma. Use: nome; escola; turma</div>`;
        return;
      }
      try {
        const n = await q(sb.rpc('importar_alunos', { p_linhas: itens }));
        estado.config = await q(sb.from('config').select('*').eq('id', 1).single());
        toast(`${n} aluno(s) adicionado(s).${itens.length - n ? ` ${itens.length - n} já estava(m) na lista.` : ''}`);
        await recarregar();
      } catch (e) { toast(erroMsg(e)); }
    };
    $$('[data-desfazer]', el).forEach(b => b.onclick = async () => {
      const l = linhas.find(x => String(x.id) === b.dataset.desfazer);
      if (!confirm(`Soltar o nome ${l.nome}? A conta ligada a ele será apagada (notas, vistos e sinapses), e o nome volta a ficar livre.`)) return;
      try { await q(sb.rpc('desfazer_escolha', { p_id: l.id })); toast('Pronto. O nome está livre de novo.'); await recarregar(); }
      catch (e) { toast(erroMsg(e)); }
    });
    $$('[data-tirar]', el).forEach(b => b.onclick = async () => {
      const l = linhas.find(x => String(x.id) === b.dataset.tirar);
      if (!confirm(`Tirar ${l.nome} da lista?`)) return;
      try { await q(sb.from('alunos_lista').delete().eq('id', l.id)); await recarregar(); }
      catch (e) { toast(erroMsg(e)); }
    });
  }

  // ---------- Atividades ----------
  async function tAtividades(el) {
    const [ativs, ents] = await Promise.all([
      q(sb.from('atividades').select('*').order('criado_em', { ascending: false })),
      q(sb.from('entregas').select('atividade_id,status')),
    ]);
    const cont = {};
    ents.forEach(e => { const c = cont[e.atividade_id] ||= { total: 0, pend: 0 }; c.total++; if (e.status === 'enviada') c.pend++; });
    el.innerHTML = `<div class="linha" style="align-items:center"><div><h2>Atividades</h2><p class="sub">${ativs.length} atividade(s)</p></div>
        <div style="flex:none;max-width:100%;margin-bottom:12px" class="acoes"><button class="btn ouro" id="pedir-ia">✨ Pedir atividades ao Claude</button><button class="btn" id="nova">+ Nova atividade</button></div></div>
      ${ativs.length ? `<div class="lista">${ativs.map(a => {
        const c = cont[a.id] || { total: 0, pend: 0 };
        return `<div class="card item"><div class="corpo"><h3>${esc(a.titulo)}</h3>
          <div class="meta">${a.bimestre}º bim · ${esc(a.turma || 'todas as turmas')}${a.prazo ? ` · prazo ${dataBR(a.prazo)}` : ''} · ${a.moedas} sinapses · ${rotuloTipo(a)}</div>
          <div style="margin-top:6px">${a.publicada ? '<span class="etiqueta">Publicada</span>' : '<span class="etiqueta cinza">Rascunho</span>'}
            <span class="etiqueta ouro">${c.total} entrega(s)</span>${c.pend ? `<span class="etiqueta coral">${c.pend} para corrigir</span>` : ''}</div>
          <div class="acoes"><button class="btn peq" data-ent="${a.id}">Entregas</button><button class="btn sec peq" data-edit="${a.id}">Editar</button>
            <button class="btn sec peq" data-del="${a.id}">Excluir</button></div></div></div>`;
      }).join('')}</div>` : vazio('🧪', 'Crie a primeira atividade da semana!')}`;
    $('#nova', el).onclick = () => editorAtividade(null);
    $('#pedir-ia', el).onclick = () => abrirPedidoIA({ turmas: cfg().turmas, bimestre: cfg().bimestre_atual, turma: filtroTurma },
      (imp) => editorAtividade(null, [], imp));
    $$('[data-edit]', el).forEach(b => b.onclick = async () => {
      let a = ativs.find(x => x.id == b.dataset.edit);
      const g = await q(sb.from('gabaritos').select('respostas').eq('atividade_id', a.id).maybeSingle());
      if (a.tipo === 'relampago' || a.tipo === 'prova') {
        const rq = await q(sb.from('relampago_questoes').select('questoes').eq('atividade_id', a.id).maybeSingle());
        a = { ...a, questoes: rq?.questoes || [] };
      }
      editorAtividade(a, g?.respostas || []);
    });
    $$('[data-del]', el).forEach(b => b.onclick = async () => {
      if (!confirm('Excluir esta atividade e todas as respostas dos alunos? (As sinapses já ganhas continuam.)')) return;
      try { await q(sb.from('atividades').delete().eq('id', b.dataset.del)); toast('Atividade excluída.'); render(); } catch (e) { toast(erroMsg(e)); }
    });
    $$('[data-ent]', el).forEach(b => b.onclick = () => verEntregas(ativs.find(x => x.id == b.dataset.ent)));
  }

  // a = atividade existente; imp = atividade importada da resposta do Claude (vira uma nova)
  function editorAtividade(a, gabarito = [], imp = null) {
    let questoes = a ? a.questoes.map((qq, i) => paraEditor(a.tipo === 'relampago' ? { ...qq, tipo: 'escolha' } : qq, gabarito[i]))
      : imp?.questoes?.length ? imp.questoes : [novaQuestao()];
    const b0 = a || imp;
    let vocab = b0?.vocabulario?.length ? b0.vocabulario.map(v => ({ ...v })) : [];
    const hoje = new Date(); hoje.setDate(hoje.getDate() + 7);
    modal(`<h3>${a ? 'Editar atividade' : imp ? 'Revise a atividade criada pelo Claude' : 'Nova atividade'}</h3>
      ${imp ? '<div class="msg">Confira cada questão e a resposta marcada como certa antes de publicar.</div>' : ''}
      <label>Título</label><input id="a-tit" value="${esc(b0?.titulo || '')}" placeholder="Ex.: Semana 5 · Citologia">
      <label>Instruções para o aluno</label><textarea id="a-desc" style="min-height:60px">${esc(b0?.descricao || '')}</textarea>
      <label>Texto de apoio (opcional · o aluno pode ouvir em voz alta)</label><textarea id="a-texto" placeholder="Cole aqui um texto curto sobre o assunto da semana.">${esc(b0?.texto || '')}</textarea>
      <label>Vocabulário da semana (opcional)</label><div id="a-vocab"></div>
      <label>Link de material (opcional)</label><input id="a-link" type="url" value="${esc(b0?.link || '')}" placeholder="https://…">
      <div class="linha"><div><label>Bimestre</label>${bimSelect('a-bim', b0?.bimestre ?? cfg().bimestre_atual)}</div>
        <div><label>Turma</label><select id="a-turma"><option value="">Todas</option>${cfg().turmas.map(t => `<option ${t === b0?.turma ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div></div>
      <div class="linha"><div><label>Prazo</label><input id="a-prazo" type="date" value="${a ? (a.prazo || '') : hoje.toISOString().slice(0, 10)}"></div>
        <div><label>Sinapses (máximo)</label><input id="a-moedas" type="number" min="0" value="${b0?.moedas ?? 20}"></div></div>
      <div class="linha"><div><label>Tipo</label><select id="a-tipo"><option value="quiz">Questões (correção automática)</option>
        <option value="relampago" ${b0?.tipo === 'relampago' ? 'selected' : ''}>⚡ Quiz relâmpago (tempo limitado)</option>
        <option value="prova" ${b0?.tipo === 'prova' ? 'selected' : ''}>📝 Prova (uma tentativa, com tempo)</option>
        <option value="aberta" ${b0?.tipo === 'aberta' ? 'selected' : ''}>Resposta escrita (eu corrijo)</option></select></div>
        <div><label>Situação</label><select id="a-pub"><option value="1">Publicada</option><option value="0" ${a && !a.publicada ? 'selected' : ''}>Rascunho (oculta)</option></select></div></div>
      <label class="opcao" id="a-refazer-box" style="margin-top:10px"><input type="checkbox" id="a-refazer" ${b0?.refazer === false ? '' : 'checked'}>
        Deixar o aluno refazer (até 3 tentativas, vale a melhor nota e só ganha sinapses se a nota subir)</label>
      <div class="linha" id="a-tempos"><div><label>Segundos para ler a pergunta</label><input id="a-tleit" type="number" min="1" max="30" value="${b0?.tempo_leitura ?? 3}"></div>
        <div><label>Segundos para responder</label><input id="a-tresp" type="number" min="2" max="60" value="${b0?.tipo === 'prova' ? 5 : b0?.tempo_resposta ?? 5}"></div></div>
      <div id="a-prova-box"><label>Segundos para cada questão</label><input id="a-tprova" type="number" min="10" max="600" value="${b0?.tipo === 'prova' ? b0.tempo_resposta : 90}">
        <p class="nota-rodape">Na prova o aluno vê uma questão por vez, sem voltar. A ordem das questões e das alternativas é sorteada para cada aluno. É uma só tentativa, e você vê em Entregas quantas vezes ele saiu da tela.</p></div>
      <label class="opcao" id="a-avisar-box" style="margin-top:10px"><input type="checkbox" id="a-avisar" checked> 🔔 Avisar os alunos no celular quando publicar</label>
      <p class="nota-rodape" id="a-tempos-dica">No quiz relâmpago o aluno vê uma questão por vez: primeiro só a pergunta, depois as alternativas aparecem pelo tempo definido. Sem resposta no tempo, conta como erro. Use perguntas curtas e diretas (só múltipla escolha).</p>
      <div id="a-questoes"></div>
      <div class="acoes"><button class="btn" id="a-salvar">Salvar</button><button class="btn sec" data-fechar>Cancelar</button></div>`,
      (m, fechar) => {
        const caixa = $('#a-questoes', m), cv = $('#a-vocab', m);
        const lerVocab = () => { vocab = $$('[data-vt]', cv).map((x, k) => ({ termo: x.value, significado: $(`[data-vs="${k}"]`, cv).value })); };
        const desenharVocab = () => {
          cv.innerHTML = vocab.map((v, k) => `<div class="linha" style="margin-top:6px"><input data-vt="${k}" value="${esc(v.termo)}" placeholder="Termo (ex.: Mitocôndria)">
            <input data-vs="${k}" value="${esc(v.significado)}" placeholder="Significado"></div>`).join('')
            + `<div class="acoes" style="margin-top:6px"><button type="button" class="btn sec peq" id="v-mais">+ termo</button>${vocab.length ? '<button type="button" class="btn sec peq" id="v-menos">− termo</button>' : ''}</div>`;
          $('#v-mais', cv).onclick = () => { lerVocab(); vocab.push({ termo: '', significado: '' }); desenharVocab(); };
          $('#v-menos', cv)?.addEventListener('click', () => { lerVocab(); vocab.pop(); desenharVocab(); });
        };
        desenharVocab();
        const ler = () => { $$('[data-i]', caixa).forEach(box => { questoes[+box.dataset.i] = lerEditorQuestao(box, questoes[+box.dataset.i]); }); };
        const desenhar = () => {
          const tp = $('#a-tipo', m).value;
          $('#a-tempos', m).classList.toggle('hidden', tp !== 'relampago'); $('#a-refazer-box', m).classList.toggle('hidden', tp !== 'quiz'); $('#a-tempos-dica', m).classList.toggle('hidden', tp !== 'relampago');
          $('#a-prova-box', m).classList.toggle('hidden', tp !== 'prova');
          if (tp === 'aberta') { caixa.innerHTML = ''; return; }
          if (tp === 'relampago') questoes = questoes.map(qq => qq.tipo === 'escolha' ? qq : { ...novaQuestao('escolha'), enunciado: qq.enunciado });
          if (tp === 'prova') questoes = questoes.map(qq => qq.tipo === 'falar' ? { ...qq, tipo: 'curta' } : qq); // na prova não há microfone
          caixa.innerHTML = questoes.map((qq, i) => editorQuestaoHTML(qq, i, { soEscolha: tp === 'relampago', semVoz: tp === 'prova' })).join('')
            + '<button type="button" class="btn ouro" id="maisq">+ Adicionar questão</button>';
          $('#maisq', m).onclick = () => { ler(); questoes.push(novaQuestao(questoes.at(-1)?.tipo || 'escolha')); desenhar(); };
          $$('[data-campo="tipo"]', caixa).forEach(sel => sel.onchange = () => { ler(); desenhar(); });
          $$('[data-remq]', m).forEach(b => b.onclick = () => { ler(); questoes.splice(+b.closest('[data-i]').dataset.i, 1); desenhar(); });
          $$('[data-maisop]', m).forEach(b => b.onclick = () => { ler(); const qq = questoes[+b.closest('[data-i]').dataset.i]; if (qq.opcoes.length < 6) qq.opcoes.push(''); desenhar(); });
          $$('[data-menosop]', m).forEach(b => b.onclick = () => { ler(); const qq = questoes[+b.closest('[data-i]').dataset.i]; qq.opcoes.pop(); if (qq.correta >= qq.opcoes.length) qq.correta = 0; desenhar(); });
          $$('[data-maispar]', m).forEach(b => b.onclick = () => { ler(); questoes[+b.closest('[data-i]').dataset.i].pares.push({ a: '', b: '' }); desenhar(); });
          $$('[data-menospar]', m).forEach(b => b.onclick = () => { ler(); questoes[+b.closest('[data-i]').dataset.i].pares.pop(); desenhar(); });
        };
        $('#a-tipo', m).onchange = () => { ler(); desenhar(); };
        // só avisa quando a atividade passa a ficar visível para os alunos
        const vaiPublicar = () => $('#a-pub', m).value === '1' && !(a && a.publicada);
        const ajustarAviso = () => $('#a-avisar-box', m).classList.toggle('hidden', !vaiPublicar());
        $('#a-pub', m).onchange = ajustarAviso; ajustarAviso();
        desenhar();
        $('#a-salvar', m).onclick = async (ev) => {
          ler(); lerVocab();
          const tipo = $('#a-tipo', m).value;
          const partes = tipo === 'aberta' ? [] : questoes.map(doEditor);
          const erro = partes.findIndex(p => p.erro);
          if (erro >= 0) return toast(`Questão ${erro + 1}: ${partes[erro].erro}`);
          if (tipo !== 'aberta' && !partes.length) return toast('Adicione pelo menos uma questão.');
          const dados = {
            titulo: $('#a-tit', m).value.trim(), descricao: $('#a-desc', m).value.trim() || null,
            texto: $('#a-texto', m).value.trim() || null,
            vocabulario: vocab.map(v => ({ termo: v.termo.trim(), significado: v.significado.trim() })).filter(v => v.termo),
            link: $('#a-link', m).value.trim() || null, bimestre: +$('#a-bim', m).value,
            turma: $('#a-turma', m).value || null, prazo: $('#a-prazo', m).value || null,
            moedas: Math.max(0, +$('#a-moedas', m).value || 0), tipo, publicada: $('#a-pub', m).value === '1',
            refazer: $('#a-refazer', m).checked,
            questoes: tipo === 'quiz' ? partes.map(p => p.pub) : [],
            total_questoes: partes.length,
            tempo_leitura: Math.min(30, Math.max(1, +$('#a-tleit', m).value || 3)),
            tempo_resposta: tipo === 'prova' ? Math.min(600, Math.max(10, Math.round(+$('#a-tprova', m).value) || 90)) : Math.min(60, Math.max(2, +$('#a-tresp', m).value || 5)),
          };
          if (!dados.titulo) return toast('Dê um título à atividade.');
          if (dados.link && !linkSeguro(dados.link)) return toast('O link precisa começar com http:// ou https://');
          ev.target.disabled = true;
          const avisar = vaiPublicar() && $('#a-avisar', m).checked;
          try {
            if (a?.tipo === 'prova' && (await q(sb.from('entregas').select('id').eq('atividade_id', a.id).eq('status', 'em_andamento').limit(1))).length) {
              throw new Error('Há aluno fazendo esta prova agora. Espere terminar ou encerre em Entregas antes de editar.');
            }
            // fica como rascunho até as questões e o gabarito estarem gravados
            const publicar = vaiPublicar(); if (publicar) dados.publicada = false;
            const salvo = a ? await q(sb.from('atividades').update(dados).eq('id', a.id).select().single())
              : await q(sb.from('atividades').insert(dados).select().single());
            await q(sb.from('gabaritos').upsert({ atividade_id: salvo.id, respostas: partes.map(p => p.chave ?? null) }));
            await q(sb.from('relampago_questoes').upsert({ atividade_id: salvo.id,
              questoes: tipo === 'relampago' ? partes.map(p => ({ enunciado: p.pub.enunciado, opcoes: p.pub.opcoes })) : tipo === 'prova' ? partes.map(p => p.pub) : [] }));
            if (publicar) await q(sb.from('atividades').update({ publicada: true }).eq('id', salvo.id));
            fechar(); render();
            toast((publicar ? 'Atividade publicada!' : a ? 'Atividade atualizada!' : 'Rascunho salvo!') + (avisar ? await avisarCelulares('atividade', salvo.id) : ''));
          } catch (e) { toast(erroMsg(e)); ev.target.disabled = false; }
        };
      });
  }

  function respostasDitas(a, e) {
    if (a.tipo !== 'quiz') return '';
    const linhas = a.questoes.map((qq, i) => {
      const r = e.respostas?.[i], ok = e.detalhe?.[i] >= 1 ? '✔' : '✘';
      if (qq.tipo === 'falar' && r) return `<li>${ok} Q${i + 1} ${r.digitado ? 'digitou' : 'falou'}: “${esc(r.digitado || r.ouvido || '')}”</li>`;
      if (qq.tipo === 'curta' && r) return `<li>${ok} Q${i + 1} escreveu: “${esc(r)}”</li>`;
      return '';
    }).join('');
    return linhas ? `<ul class="meta" style="margin:6px 0 0;padding-left:18px">${linhas}</ul>` : '';
  }

  async function verEntregas(a) {
    const ents = await q(sb.from('entregas').select('*').eq('atividade_id', a.id).order('criado_em'));
    const porAluno = Object.fromEntries(ents.map(e => [e.aluno_id, e]));
    const alvo = alunos.filter(x => x.aprovado && (!a.turma || x.turma === a.turma));
    const nome = id => alunos.find(x => x.id === id)?.nome || '(aluno removido)';
    modal(`<h3>Entregas · ${esc(a.titulo)}</h3><p class="sub">${ents.length} de ${alvo.length} aluno(s) responderam</p>
      <div class="lista">${ents.map(e => `<div class="card" style="padding:12px"><b>${esc(nome(e.aluno_id))}</b>
        <span class="meta"> · ${dataHora(e.criado_em)}</span>
        ${e.status === 'em_andamento' ? `<div><span class="etiqueta ouro">Em andamento</span>${a.tipo === 'prova' ? ` questão ${Math.min(e.questao_atual + 1, a.total_questoes)} de ${a.total_questoes}` : ''}</div>`
          : a.tipo !== 'aberta' ? `<div>Acertos: <b>${num(e.acertos)}/${a.total_questoes}</b> · nota ${num(e.nota)} · +${e.moedas} sinapses${e.tentativas > 1 ? ` · melhor de ${e.tentativas} tentativas` : ''}</div>${respostasDitas(a, e)}`
          : `<p style="white-space:pre-wrap;background:var(--fundo);padding:8px;border-radius:10px">${esc(e.texto)}</p>
            <div class="linha"><div><label>Nota (0–10)</label><input type="number" min="0" max="10" step="0.1" data-nota="${e.id}" value="${e.nota ?? ''}"></div>
              <div><label>Sinapses</label><input type="number" min="0" data-moe="${e.id}" value="${e.status === 'corrigida' ? e.moedas : a.moedas}"></div></div>
            <label>Comentário (opcional)</label><input data-com="${e.id}" value="${esc(e.comentario || '')}">
            <div class="acoes"><button class="btn peq" data-corr="${e.id}">${e.status === 'corrigida' ? 'Atualizar correção' : 'Corrigir'}</button></div>`}
        ${a.tipo === 'prova' ? `<div style="margin-top:6px"><span class="etiqueta ${e.saidas ? 'coral' : 'cinza'}">${e.saidas ? `Saiu da tela ${e.saidas} vez(es)` : 'Não saiu da tela'}</span></div>
          <div class="acoes">${e.status === 'em_andamento' ? `<button class="btn peq" data-encerrar="${e.id}">Encerrar a prova</button>` : ''}
            <button class="btn sec peq" data-liberar="${e.id}">Liberar de novo</button></div>` : ''}
      </div>`).join('') || '<p class="sub">Ninguém respondeu ainda.</p>'}</div>
      ${a.tipo === 'prova' && ents.length ? '<p class="nota-rodape">Conta como saída trocar de aba, de aplicativo ou de janela, e recarregar a página. Uma ligação ou a tela apagada também contam, então use o número como sinal, não como prova de cola.</p>' : ''}
      ${alvo.filter(x => !porAluno[x.id]).length ? `<h3 style="margin-top:14px">Ainda não fizeram</h3><p class="meta">${alvo.filter(x => !porAluno[x.id]).map(x => esc(x.nome)).join(', ')}</p>` : ''}
      <div class="acoes"><button class="btn sec" data-fechar>Fechar</button></div>`,
      (m, fechar) => {
       const acaoProva = (attr, funcao, pergunta, pronto) => $$(`[data-${attr}]`, m).forEach(b => b.onclick = async () => {
        if (!confirm(pergunta)) return;
        try { await q(sb.rpc(funcao, { p_entrega: +b.dataset[attr] })); toast(pronto); fechar(); await carregarBase(); verEntregas(a); }
        catch (e) { toast(erroMsg(e)); }
       });
       acaoProva('encerrar', 'prova_encerrar', 'Encerrar a prova deste aluno agora? As questões sem resposta contam como erro.', 'Prova encerrada.');
       acaoProva('liberar', 'prova_liberar', 'Apagar a prova deste aluno para ele fazer de novo? A nota e as sinapses desta tentativa serão retiradas.', 'Prova liberada de novo.');
       $$('[data-corr]', m).forEach(b => b.onclick = async () => {
        const id = b.dataset.corr; const nota = $(`[data-nota="${id}"]`, m).value;
        if (nota === '' || nota < 0 || nota > 10) return toast('Informe uma nota de 0 a 10.');
        try {
          await q(sb.rpc('corrigir_entrega', { p_entrega: +id, p_nota: +nota, p_moedas: +$(`[data-moe="${id}"]`, m).value || 0, p_comentario: $(`[data-com="${id}"]`, m).value || null }));
          toast('Correção salva!'); fechar(); await carregarBase(); verEntregas(a);
        } catch (e) { toast(erroMsg(e)); }
       });
      });
  }

  // ---------- Vistos ----------
  async function tVistos(el) {
    const ano = cfg().ano_letivo;
    el.innerHTML = `<h2>Vistos no caderno</h2><p class="sub">Ano letivo ${ano} · use + e − para dar ou tirar vistos no bimestre escolhido</p>
      <div class="linha" style="margin-bottom:4px">${turmaSelect()}${bimSelect('v-bim', +(sessionStorage.getItem('v-bim') || cfg().bimestre_atual))}</div>
      <div class="barra-ferramentas"><button class="btn ouro peq" id="v-todos">+ Visto para todos</button>
        <button class="btn sec peq" id="v-csv">⬇ Baixar planilha (.csv)</button><button class="btn sec peq" id="v-imp">🖨 Imprimir</button></div>
      <div id="v-tab"></div>`;
    ligarFiltroTurma(el, render);
    let por = {};
    const lista = aprovados();
    const tabela = () => [['Aluno', 'Turma', '1º bim', '2º bim', '3º bim', '4º bim', 'Total no ano'],
      ...lista.map(a => { const p = por[a.id] || [0, 0, 0, 0]; return [a.nome, a.turma || '', ...p, p.reduce((x, y) => x + y, 0)]; })];
    const desenhar = async () => {
      const bim = +$('#v-bim', el).value; sessionStorage.setItem('v-bim', bim);
      const vs = await q(sb.from('vistos').select('aluno_id,bimestre,quantidade').eq('ano', ano));
      por = {};
      vs.forEach(v => { (por[v.aluno_id] ||= [0, 0, 0, 0])[v.bimestre - 1] += v.quantidade; });
      $('#v-tab', el).innerHTML = lista.length ? `<div class="card rolagem"><table class="tabela"><tr><th>Aluno</th><th>Turma</th>
          ${[1, 2, 3, 4].map(b => `<th style="${b === bim ? 'color:var(--verde-escuro)' : ''}">${b}º bim</th>`).join('')}<th>Ano</th></tr>
        ${lista.map(a => { const p = por[a.id] || [0, 0, 0, 0]; return `<tr><td>${avatarHTML(a)} <b>${esc(a.nome)}</b></td><td>${esc(a.turma || '')}</td>
          ${p.map((n, k) => k + 1 === bim ? `<td><span class="contador"><button data-menos="${a.id}">−</button><b>${n}</b><button data-mais="${a.id}">+</button></span></td>` : `<td class="meta">${n}</td>`).join('')}
          <td><b>${p.reduce((x, y) => x + y, 0)}</b></td></tr>`; }).join('')}</table></div>` : vazio('📓', 'Nenhum aluno nesta turma.');
      const mudar = async (id, qtd) => {
        if (qtd < 0 && !((por[id] || [])[bim - 1] > 0)) return;
        try { await q(sb.from('vistos').insert({ aluno_id: id, ano, bimestre: bim, quantidade: qtd })); await desenhar(); } catch (e) { toast(erroMsg(e)); }
      };
      $$('[data-mais]', el).forEach(b => b.onclick = () => { b.disabled = true; mudar(b.dataset.mais, 1); });
      $$('[data-menos]', el).forEach(b => b.onclick = () => { b.disabled = true; mudar(b.dataset.menos, -1); });
    };
    $('#v-bim', el).onchange = desenhar;
    $('#v-todos', el).onclick = async (ev) => {
      if (!lista.length) return;
      const bim = +$('#v-bim', el).value;
      if (!confirm(`Dar 1 visto do ${bim}º bimestre para os ${lista.length} aluno(s) ${filtroTurma ? `da turma ${filtroTurma}` : 'de todas as turmas'}?`)) return;
      ev.target.disabled = true;
      try { await q(sb.from('vistos').insert(lista.map(a => ({ aluno_id: a.id, ano, bimestre: bim, quantidade: 1 })))); toast('Visto dado para todos!'); await desenhar(); }
      catch (e) { toast(erroMsg(e)); }
      ev.target.disabled = false;
    };
    $('#v-csv', el).onclick = () => baixarCSV(`vistos ${ano} ${filtroTurma || 'todas as turmas'}`, tabela());
    $('#v-imp', el).onclick = () => imprimirTabela(`Vistos no caderno · ${filtroTurma || 'todas as turmas'} · ${ano}`, tabela());
    await desenhar();
  }

  // ---------- Notas ----------
  async function tNotas(el) {
    const bimSalvo = +(sessionStorage.getItem('n-bim') || cfg().bimestre_atual);
    const soma = cfg().notas_calculo === 'soma';
    el.innerHTML = `<h2>Notas bimestrais</h2><p class="sub">Digite as notas na tabela: tudo salva sozinho e o aluno vê na aba Notas.
        A última coluna é a ${soma ? 'soma' : 'média'} das notas do bimestre (mude em Ajustes).</p>
      <div class="linha" style="margin-bottom:4px">${turmaSelect()}${bimSelect('n-bim', bimSalvo)}</div>
      <div class="barra-ferramentas"><button class="btn ouro peq" id="n-col">+ Nova avaliação</button>
        <button class="btn sec peq" id="n-importar">⬆ Importar planilha</button>
        <button class="btn sec peq" id="n-csv">⬇ Baixar planilha (.csv)</button><button class="btn sec peq" id="n-imp">🖨 Imprimir</button></div>
      <div id="n-tab"></div>`;
    ligarFiltroTurma(el, render);
    const lista = aprovados(), ids = lista.map(a => a.id);
    let notas = [], colunas = [];
    const calc = (vals) => !vals.length ? null : soma ? vals.reduce((x, y) => x + y, 0) : vals.reduce((x, y) => x + y, 0) / vals.length;
    const valoresDe = (id) => colunas.map(c => notas.find(n => n.aluno_id === id && n.descricao === c.nome)).filter(Boolean).map(n => Number(n.valor));
    const tabela = () => [['Aluno', 'Turma', ...colunas.map(c => c.nome), soma ? 'Soma' : 'Média'],
      ...lista.map(a => [a.nome, a.turma || '', ...colunas.map(c => { const n = notas.find(x => x.aluno_id === a.id && x.descricao === c.nome); return n ? num(n.valor, 2) : ''; }),
        (m => m == null ? '' : num(m, 2))(calc(valoresDe(a.id)))])];
    const desenhar = async () => {
      const bim = +$('#n-bim', el).value; sessionStorage.setItem('n-bim', bim);
      notas = ids.length ? await q(sb.from('notas').select('*').in('aluno_id', ids).eq('bimestre', bim).order('criado_em')) : [];
      const vistas = new Map();
      notas.forEach(n => { if (!vistas.has(n.descricao)) vistas.set(n.descricao, Number(n.valor_max)); });
      colunas = [...vistas].map(([nome, max]) => ({ nome, max }));
      if (!colunas.length) colunas = ['Nota 1', 'Nota 2', 'Nota 3'].map(nome => ({ nome, max: 10 }));
      $('#n-tab', el).innerHTML = lista.length ? `<div class="card rolagem"><table class="tabela grade-notas"><tr><th>Aluno</th>
          ${colunas.map((c, k) => `<th>${esc(c.nome)}<div class="meta">vale ${num(c.max, 2)} <button class="btn sec peq" data-delcol="${k}" title="Apagar esta avaliação" style="padding:0 6px">✕</button></div></th>`).join('')}
          <th>${soma ? 'Soma' : 'Média'}</th></tr>
        ${lista.map(a => `<tr><td>${avatarHTML(a)} ${esc(a.nome)}</td>
          ${colunas.map((c, k) => { const n = notas.find(x => x.aluno_id === a.id && x.descricao === c.nome);
            return `<td><input type="number" min="0" max="${c.max}" step="0.1" data-al="${a.id}" data-col="${k}" value="${n ? Number(n.valor) : ''}" placeholder="—"></td>`; }).join('')}
          <td><b data-media="${a.id}">${(m => m == null ? '–' : num(m, 2))(calc(valoresDe(a.id)))}</b></td></tr>`).join('')}</table></div>`
        : vazio('📄', 'Nenhum aluno nesta turma.');
      $$('[data-al]', el).forEach(inp => inp.onchange = async () => {
        const c = colunas[+inp.dataset.col], al = inp.dataset.al, v = inp.value.trim();
        try {
          if (v === '') {
            await q(sb.from('notas').delete().eq('aluno_id', al).eq('bimestre', bim).eq('descricao', c.nome));
            notas = notas.filter(n => !(n.aluno_id === al && n.descricao === c.nome));
          } else {
            const valor = +v;
            if (valor < 0 || valor > c.max) { toast(`A nota precisa ficar entre 0 e ${num(c.max, 2)}.`); inp.value = ''; return; }
            const salvo = await q(sb.from('notas').upsert({ aluno_id: al, bimestre: bim, descricao: c.nome, valor, valor_max: c.max },
              { onConflict: 'aluno_id,bimestre,descricao' }).select().single());
            notas = notas.filter(n => !(n.aluno_id === al && n.descricao === c.nome)).concat(salvo);
          }
          inp.style.background = 'var(--verde-claro)'; setTimeout(() => inp.style.background = '', 700);
          const m = calc(valoresDe(al)); $(`[data-media="${al}"]`, el).textContent = m == null ? '–' : num(m, 2);
        } catch (e) { toast(erroMsg(e)); }
      });
      $$('[data-delcol]', el).forEach(b => b.onclick = async () => {
        const c = colunas[+b.dataset.delcol];
        if (!confirm(`Apagar a avaliação "${c.nome}" do ${bim}º bimestre e todas as notas dela?`)) return;
        try { await q(sb.from('notas').delete().in('aluno_id', ids).eq('bimestre', bim).eq('descricao', c.nome)); await desenhar(); }
        catch (e) { toast(erroMsg(e)); }
      });
    };
    $('#n-bim', el).onchange = desenhar;
    $('#n-col', el).onclick = () => modal(`<h3>Nova avaliação</h3>
      <label>Nome</label><input id="nc-nome" maxlength="60" placeholder="Ex.: Prova mensal, Seminário, Nota 4">
      <label>Vale (nota máxima)</label><input id="nc-max" type="number" min="0.5" step="0.5" value="10">
      <div class="acoes"><button class="btn" id="nc-ok">Adicionar coluna</button><button class="btn sec" data-fechar>Cancelar</button></div>`,
      (m, fechar) => $('#nc-ok', m).onclick = () => {
        const nome = $('#nc-nome', m).value.trim(), max = +$('#nc-max', m).value || 10;
        if (!nome) return toast('Dê um nome à avaliação.');
        if (colunas.some(c => c.nome.toLowerCase() === nome.toLowerCase())) return toast('Já existe uma avaliação com esse nome.');
        colunas.push({ nome, max }); fechar();
        // a coluna só fica salva quando receber a primeira nota
        const bimAtual = +$('#n-bim', el).value;
        const th = `<th>${esc(nome)}<div class="meta">vale ${num(max, 2)}</div></th>`;
        const tab = $('.grade-notas', el); if (!tab) return;
        tab.rows[0].cells[tab.rows[0].cells.length - 1].insertAdjacentHTML('beforebegin', th);
        [...tab.rows].slice(1).forEach((tr, r) => tr.cells[tr.cells.length - 1].insertAdjacentHTML('beforebegin',
          `<td><input type="number" min="0" max="${max}" step="0.1" data-al="${lista[r].id}" data-col="${colunas.length - 1}" placeholder="—"></td>`));
        // religa os campos novos
        $$(`[data-col="${colunas.length - 1}"]`, el).forEach(inp => inp.onchange = async () => {
          const v = inp.value.trim(); if (v === '') return;
          if (+v < 0 || +v > max) { toast(`A nota precisa ficar entre 0 e ${num(max, 2)}.`); inp.value = ''; return; }
          try { await q(sb.from('notas').upsert({ aluno_id: inp.dataset.al, bimestre: bimAtual, descricao: nome, valor: +v, valor_max: max },
              { onConflict: 'aluno_id,bimestre,descricao' })); await desenhar(); }
          catch (e) { toast(erroMsg(e)); }
        });
      });
    $('#n-importar', el).onclick = () => abrirImportarNotas({ alunos: alunos.filter(a => a.aprovado), turmas: cfg().turmas, turma: filtroTurma, bimestre: +$('#n-bim', el).value },
      (bim) => { $('#n-bim', el).value = bim; return desenhar(); });
    $('#n-csv', el).onclick = () => baixarCSV(`notas ${$('#n-bim', el).value}º bimestre ${filtroTurma || 'todas as turmas'}`, tabela());
    $('#n-imp', el).onclick = () => imprimirTabela(`Notas · ${$('#n-bim', el).value}º bimestre · ${filtroTurma || 'todas as turmas'}`, tabela());
    await desenhar();
  }

  // ---------- Sinapses e pontos extras ----------
  async function tBonus(el) {
    const lista = aprovados();
    el.innerHTML = `<h2>Sinapses e pontos extras</h2><p class="sub">Premie participação, desafios e bom comportamento</p>
      <div class="card"><div class="linha">${turmaSelect()}<select id="b-tipo"><option value="moedas">Dar sinapses</option><option value="extras">Dar pontos extras</option></select></div>
        <div class="linha"><div><label>Quantidade (use negativo para retirar)</label><input id="b-val" type="number" step="0.25" value="10"></div>
          <div id="b-bim-box" class="hidden"><label>Bimestre</label>${bimSelect('b-bim')}</div></div>
        <label>Motivo</label><input id="b-mot" placeholder="Ex.: Participação na aula de genética">
        <label style="margin-top:14px"><input type="checkbox" id="b-todos" style="width:auto"> Selecionar todos</label>
        <div class="rolagem"><table class="tabela">${lista.map(a => `<tr><td style="width:30px"><input type="checkbox" data-b="${a.id}" style="width:auto"></td>
          <td>${avatarHTML(a)} ${esc(a.nome)}</td><td>${esc(a.turma || '')}</td><td>${saldos[a.id] || 0}</td></tr>`).join('')}</table></div>
        <div class="acoes"><button class="btn" id="b-ok">Aplicar</button></div></div>
      <p class="nota-rodape">Regra de troca atual: ${cfg().moedas_por_conversao} sinapses = ${num(cfg().pontos_por_conversao)} ponto(s) extra(s). Os alunos fazem a troca pelo próprio painel.</p>
      <h3 style="margin-top:22px">Total de pontos extras por bimestre</h3>
      <div class="barra-ferramentas"><button class="btn sec peq" id="x-csv">⬇ Baixar planilha (.csv)</button><button class="btn sec peq" id="x-imp">🖨 Imprimir</button></div>
      <div id="x-tot"><div class="vazio">Carregando…</div></div>
      <h3 style="margin-top:22px">Trocas feitas</h3><p class="sub">Sinapses que os alunos trocaram por pontos extras</p>
      <div id="x-trocas"></div>`;
    ligarFiltroTurma(el, render);
    $('#b-tipo', el).onchange = () => $('#b-bim-box', el).classList.toggle('hidden', $('#b-tipo', el).value !== 'extras');
    $('#b-todos', el).onchange = (e) => $$('[data-b]', el).forEach(c => c.checked = e.target.checked);
    $('#b-ok', el).onclick = async (ev) => {
      const ids = $$('[data-b]:checked', el).map(c => c.dataset.b);
      const val = +$('#b-val', el).value; const mot = $('#b-mot', el).value.trim() || null;
      if (!ids.length) return toast('Selecione pelo menos um aluno.');
      if (!val) return toast('Informe a quantidade.');
      const tipo = $('#b-tipo', el).value;
      ev.target.disabled = true;
      try {
        if (tipo === 'moedas') await q(sb.from('moedas').insert(ids.map(id => ({ aluno_id: id, valor: Math.round(val), motivo: mot || 'Bônus do professor' }))));
        else await q(sb.from('pontos_extras').insert(ids.map(id => ({ aluno_id: id, valor: val, bimestre: +$('#b-bim', el).value, motivo: mot || 'Bônus do professor' }))));
        toast(`Aplicado para ${ids.length} aluno(s)!`); await recarregar();
      } catch (e) { toast(erroMsg(e)); ev.target.disabled = false; }
    };
    const ids = lista.map(a => a.id);
    const pe = ids.length ? await q(sb.from('pontos_extras').select('*').in('aluno_id', ids).order('criado_em', { ascending: false })) : [];
    const por = {};
    pe.forEach(p => { (por[p.aluno_id] ||= [0, 0, 0, 0])[p.bimestre - 1] += Number(p.valor); });
    const tabela = () => [['Aluno', 'Turma', '1º bim', '2º bim', '3º bim', '4º bim', 'Total'],
      ...lista.map(a => { const p = por[a.id] || [0, 0, 0, 0]; return [a.nome, a.turma || '', ...p.map(v => num(v, 2)), num(p.reduce((x, y) => x + y, 0), 2)]; })];
    $('#x-tot', el).innerHTML = lista.length ? `<div class="card rolagem"><table class="tabela"><tr>${tabela()[0].map(h => `<th>${h}</th>`).join('')}</tr>
      ${tabela().slice(1).map(l => `<tr>${l.map((c, k) => `<td>${k === 6 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>` : '';
    $('#x-csv', el).onclick = () => baixarCSV(`pontos extras ${filtroTurma || 'todas as turmas'}`, tabela());
    $('#x-imp', el).onclick = () => imprimirTabela(`Pontos extras · ${filtroTurma || 'todas as turmas'}`, tabela());
    const trocas = pe.filter(p => p.troca);
    const nome = id => alunos.find(x => x.id === id)?.nome || '';
    $('#x-trocas', el).innerHTML = trocas.length ? `<div class="card rolagem"><table class="tabela"><tr><th>Data</th><th>Aluno</th><th>Troca</th><th>Pontos</th><th>Bim</th></tr>
      ${trocas.map(t => `<tr><td>${dataBR(t.criado_em)}</td><td>${esc(nome(t.aluno_id))}</td><td>${esc(t.motivo || '')}</td><td><b>+${num(t.valor, 2)}</b></td><td>${t.bimestre}º</td></tr>`).join('')}</table></div>`
      : '<p class="sub">Nenhuma troca ainda.</p>';
  }

  // ---------- Perguntas ----------
  async function tPerguntas(el) {
    const ver = sessionStorage.getItem('perg-ver') || 'prof';
    let ps = await q(sb.from('perguntas').select('*').order('criado_em', { ascending: false }).limit(300));
    const deMonitor = ps.filter(p => p.destino).length;
    if (ver === 'prof') ps = ps.filter(p => !p.destino);
    ps.sort((a, b) => (a.resposta ? 1 : 0) - (b.resposta ? 1 : 0));
    const al = id => alunos.find(x => x.id === id);
    const monitores = alunos.filter(a => a.monitor && a.aprovado);
    el.innerHTML = `<h2>Mensagens</h2><p class="sub">${ps.filter(p => !p.resposta).length} sem resposta</p>
      <div class="barra-ferramentas"><button class="btn ${ver === 'prof' ? '' : 'sec'} peq" data-ver="prof">Para você</button>
        <button class="btn ${ver === 'todas' ? '' : 'sec'} peq" data-ver="todas">Todas as conversas (com monitores · ${deMonitor})</button></div>
      ${monitores.length ? `<p class="meta">Monitores: ${monitores.map(m => `⭐ ${esc(m.nome)} (${esc(m.turma || '')})`).join(' · ')}</p>`
        : '<p class="meta">Nenhum monitor ainda. Marque monitores na aba Alunos.</p>'}
      ${ps.length ? `<div class="lista">${ps.map(p => `<div class="card"><b>${avatarHTML(al(p.aluno_id))} ${esc(al(p.aluno_id)?.nome || '')}</b>
        <span class="meta"> · ${esc(al(p.aluno_id)?.turma || '')} · ${dataHora(p.criado_em)} · para ${p.destino ? `⭐ ${esc(al(p.destino)?.nome || 'monitor')}` : 'você'}</span>
        <p style="white-space:pre-wrap;margin:6px 0">${esc(p.texto)}</p>
        ${p.resposta && p.respondida_por && p.respondida_por === p.destino ? `<div class="msg ok" style="white-space:pre-wrap"><b>⭐ ${esc(al(p.destino)?.nome || 'Monitor')}:</b> ${esc(p.resposta)}</div>` : ''}
        <textarea data-r="${p.id}" placeholder="${p.destino ? 'Responder no lugar do monitor ou corrigir a resposta…' : 'Escreva sua resposta…'}" style="min-height:70px">${p.respondida_por && p.respondida_por === p.destino ? '' : esc(p.resposta || '')}</textarea>
        <div class="acoes"><button class="btn peq" data-resp="${p.id}">${p.resposta ? 'Atualizar resposta' : 'Responder'}</button>
          <button class="btn sec peq" data-delp="${p.id}">Apagar</button></div></div>`).join('')}</div>` : vazio('💬', 'Nenhuma mensagem aqui.')}`;
    $$('[data-ver]', el).forEach(b => b.onclick = () => { sessionStorage.setItem('perg-ver', b.dataset.ver); render(); });
    $$('[data-resp]', el).forEach(b => b.onclick = async () => {
      const r = $(`[data-r="${b.dataset.resp}"]`, el).value.trim(); if (!r) return toast('Escreva a resposta.');
      try { await q(sb.rpc('responder_pergunta', { p_pergunta: +b.dataset.resp, p_resposta: r })); toast('Resposta enviada!'); await recarregar(); }
      catch (e) { toast(erroMsg(e)); }
    });
    $$('[data-delp]', el).forEach(b => b.onclick = async () => {
      if (!confirm('Apagar esta mensagem?')) return;
      try { await q(sb.from('perguntas').delete().eq('id', b.dataset.delp)); await recarregar(); } catch (e) { toast(erroMsg(e)); }
    });
  }

  // ---------- Desempenho ----------
  async function tDesempenho(el) {
    const [ativs, ents, rq] = await Promise.all([
      q(sb.from('atividades').select('id,titulo,tipo,questoes,turma,bimestre,criado_em').neq('tipo', 'aberta').order('criado_em', { ascending: false })),
      q(sb.from('entregas').select('atividade_id,aluno_id,detalhe,nota').eq('status', 'corrigida')),
      q(sb.from('relampago_questoes').select('atividade_id,questoes')),
    ]);
    const rqPor = Object.fromEntries(rq.map(x => [x.atividade_id, x.questoes]));
    const turmaDe = Object.fromEntries(alunos.map(a => [a.id, a.turma]));
    const doFiltro = ents.filter(e => !filtroTurma || turmaDe[e.aluno_id] === filtroTurma);
    // estatística por questão
    const stats = [];
    ativs.forEach(a => {
      const qs = a.tipo === 'relampago' ? (rqPor[a.id] || []).map(x => ({ ...x, tipo: 'relampago' })) : a.tipo === 'prova' ? rqPor[a.id] || [] : a.questoes;
      const es = doFiltro.filter(e => e.atividade_id === a.id && Array.isArray(e.detalhe));
      qs.forEach((qq, i) => {
        const vals = es.map(e => e.detalhe[i]).filter(v => v !== null && v !== undefined);
        if (vals.length) stats.push({ a, i, qq, n: vals.length, pct: vals.reduce((x, y) => x + Number(y), 0) / vals.length });
      });
    });
    const porTipo = {};
    stats.forEach(st => { const t = st.qq.tipo || 'escolha'; (porTipo[t] ||= { soma: 0, n: 0 }); porTipo[t].soma += st.pct * st.n; porTipo[t].n += st.n; });
    const nomeTipo = (t) => t === 'relampago' ? '⚡ Quiz relâmpago' : TIPOS[t] || t;
    const barra = (pct) => `<div class="barra" style="border-color:var(--borda);min-width:80px"><div style="width:${Math.round(pct * 100)}%"></div></div>`;
    const piores = [...stats].filter(st => st.n >= 1).sort((x, y) => x.pct - y.pct).slice(0, 10);
    const medias = doFiltro.length ? doFiltro.reduce((s2, e) => s2 + Number(e.nota || 0), 0) / doFiltro.length : null;
    el.innerHTML = `<h2>Desempenho</h2><p class="sub">${doFiltro.length} atividade(s) corrigida(s)${medias != null ? ` · média geral ${num(medias)}` : ''}</p>
      <div class="linha" style="margin-bottom:12px">${turmaSelect()}</div>
      <h3>Acerto por tipo de questão</h3>
      ${Object.keys(porTipo).length ? `<div class="card"><table class="tabela">${Object.entries(porTipo).sort((x, y) => x[1].soma / x[1].n - y[1].soma / y[1].n).map(([t, v]) =>
        `<tr><td>${esc(nomeTipo(t))}</td><td style="width:45%">${barra(v.soma / v.n)}</td><td style="text-align:right"><b>${Math.round(100 * v.soma / v.n)}%</b></td></tr>`).join('')}</table></div>`
        : vazio('📊', 'Ainda não há respostas corrigidas.')}
      <h3 style="margin-top:20px">Onde a turma mais errou</h3>
      ${piores.length ? `<div class="card rolagem"><table class="tabela"><tr><th>Questão</th><th>Atividade</th><th>Acerto</th></tr>${piores.map(st =>
        `<tr><td>${esc((st.qq.enunciado || st.qq.frase || '').slice(0, 90)) || `Questão ${st.i + 1}`}<div class="meta">${esc(nomeTipo(st.qq.tipo || 'escolha'))} · ${st.n} resposta(s)</div></td>
          <td class="meta">${esc(st.a.titulo)}</td><td style="white-space:nowrap"><b style="color:${st.pct < 0.5 ? 'var(--perigo)' : 'inherit'}">${Math.round(st.pct * 100)}%</b></td></tr>`).join('')}</table></div>`
        : '<p class="sub">Sem dados ainda.</p>'}`;
    ligarFiltroTurma(el, render);
  }

  // ---------- Avisos ----------
  async function tAvisos(el) {
    const ns = await q(sb.from('notificacoes').select('*').order('criado_em', { ascending: false }).limit(100));
    el.innerHTML = `<h2 class="titulo-ico">${ICONE_AVISO(44)} Enviar aviso</h2><p class="sub">Aparece na aba Avisos dos alunos e, em quem ativou, como notificação no celular, mesmo com o site fechado</p>
      <div id="av-push"></div>
      <form class="card" id="f-av">
        <div class="linha"><div><label>Tipo</label><select id="av-tipo">${Object.entries(TIPO_AVISO).map(([k, v]) => `<option value="${k}" ${k === 'recado' ? 'selected' : ''}>${v[0]} ${v[1]}</option>`).join('')}</select></div>
          <div><label>Data (prova, entrega…) · opcional</label><input id="av-data" type="date"></div></div>
        <label>Título</label><input id="av-tit" required maxlength="120" placeholder="Ex.: Prova de Ecologia na sexta!">
        <label>Mensagem</label><textarea id="av-msg"></textarea>
        <div class="linha"><div><label>Para</label><select id="av-dest"><option value="">Todas as turmas</option>
          ${cfg().turmas.map(t => `<option value="t:${esc(t)}">${esc(t)}</option>`).join('')}
          <optgroup label="Um aluno">${alunos.filter(a => a.aprovado).map(a => `<option value="a:${a.id}">${esc(a.nome)} (${esc(a.turma || '')})</option>`).join('')}</optgroup></select></div></div>
        <div class="acoes"><button class="btn">Enviar aviso</button></div></form>
      <h3 style="margin-top:20px">Avisos enviados</h3>
      <div class="lista">${ns.map(n => `<div class="card item aviso-${esc(n.tipo || 'recado')}"><div class="corpo"><b>${TIPO_AVISO[n.tipo]?.[0] || ''} ${esc(n.titulo)}</b>
        ${n.data_evento ? `<span class="etiqueta ouro">📅 ${dataBR(n.data_evento)}</span>` : ''}
        <div class="meta">${TIPO_AVISO[n.tipo]?.[1] || 'Recado'} · enviado ${dataHora(n.criado_em)} · ${n.aluno_id ? esc(alunos.find(a => a.id === n.aluno_id)?.nome || 'aluno') : esc(n.destino_turma || 'todas as turmas')}</div>
        ${n.mensagem ? `<p style="white-space:pre-wrap;margin:4px 0">${esc(n.mensagem)}</p>` : ''}</div>
        <button class="btn sec peq" data-dela="${n.id}">🗑</button></div>`).join('') || '<p class="sub">Nenhum aviso enviado.</p>'}</div>`;
    $('#f-av', el).onsubmit = async (e) => {
      e.preventDefault();
      const dest = $('#av-dest', el).value;
      const linha = { titulo: $('#av-tit', el).value.trim(), mensagem: $('#av-msg', el).value.trim() || null,
        tipo: $('#av-tipo', el).value, data_evento: $('#av-data', el).value || null,
        destino_turma: dest.startsWith('t:') ? dest.slice(2) : null, aluno_id: dest.startsWith('a:') ? dest.slice(2) : null };
      e.submitter.disabled = true;
      try { const n = await q(sb.from('notificacoes').insert(linha).select('id').single()); render(); toast('Aviso enviado!' + await avisarCelulares('aviso', n.id)); } catch (err) { toast(erroMsg(err)); e.submitter.disabled = false; }
    };
    $$('[data-dela]', el).forEach(b => b.onclick = async () => {
      if (!confirm('Apagar este aviso?')) return;
      try { await q(sb.from('notificacoes').delete().eq('id', b.dataset.dela)); render(); } catch (e) { toast(erroMsg(e)); }
    });
    const push = await estadoPush();
    if (push === 'ligado' || push === 'desligado') {
      $('#av-push', el).innerHTML = '<div class="barra-ferramentas"><button class="btn sec peq" id="av-teste">🔔 Testar a notificação neste aparelho</button></div>';
      $('#av-teste', el).onclick = async (ev) => {
        ev.target.disabled = true;
        try { await ligarPush(); const r = await testarPush(); toast(r.enviadas ? 'Teste enviado! Ele chega em alguns segundos.' : 'O teste não saiu. Tente de novo.'); }
        catch (e) { toast(erroMsg(e)); }
        ev.target.disabled = false;
      };
    }
  }

  // ---------- Ajustes ----------
  async function tConfig(el) {
    const c = cfg();
    el.innerHTML = `<h2>Ajustes</h2><p class="sub">Regras gerais do site</p>
      <form class="card" id="f-cfg">
        <label>Escola</label><input id="c-esc" value="${esc(c.escola || '')}">
        <div class="linha"><div><label>Ano letivo</label><input id="c-ano" type="number" value="${c.ano_letivo}"></div>
          <div><label>Bimestre atual</label>${bimSelect('c-bim', c.bimestre_atual)}</div></div>
        <div class="linha"><div><label>Sinapses por troca</label><input id="c-moe" type="number" min="1" value="${c.moedas_por_conversao}"></div>
          <div><label>Pontos extras por troca</label><input id="c-pts" type="number" min="0" step="0.25" value="${c.pontos_por_conversao}"></div></div>
        <label>Nota do bimestre (aba Notas)</label><select id="c-calc"><option value="media">Média das notas</option>
          <option value="soma" ${c.notas_calculo === 'soma' ? 'selected' : ''}>Soma das notas</option></select>
        <label>Turmas (uma por linha)</label><textarea id="c-tur">${esc((c.turmas || []).join('\n'))}</textarea>
        <div class="acoes"><button class="btn">Salvar ajustes</button></div></form>`;
    $('#f-cfg', el).onsubmit = async (e) => {
      e.preventDefault();
      const novo = { escola: $('#c-esc', el).value.trim(), ano_letivo: +$('#c-ano', el).value, bimestre_atual: +$('#c-bim', el).value,
        moedas_por_conversao: Math.max(1, +$('#c-moe', el).value), pontos_por_conversao: +$('#c-pts', el).value,
        turmas: $('#c-tur', el).value.split('\n').map(t => t.trim()).filter(Boolean), notas_calculo: $('#c-calc', el).value };
      try { estado.config = await q(sb.from('config').update(novo).eq('id', 1).select().single()); toast('Ajustes salvos!'); }
      catch (err) { toast(erroMsg(err)); }
    };
  }

  main.innerHTML = '<div class="vazio">Carregando…</div>';
  try { await carregarBase(); render(); } catch (e) { toast(erroMsg(e)); }
}
