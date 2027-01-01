import { montarQuestao, ouvir, pararVoz } from './questoes.js';
import { avatarHTML, abrirCriadorAvatar, salvarMeuAvatar } from './avatar.js';
import { abrirProva } from './prova.js';
import { estadoPush, ligarPush, renovarPush } from './push.js';
import { sb, $, $$, MOEDA, esc, q, toast, erroMsg, num, dataBR, diaBR, dataHora, abas, vazio, modal, linkSeguro, TIPO_AVISO, ICONE_AVISO, notificarAvisos } from './util.js';

const ABAS = [
  ['atividades', 'Atividades', 'atividades'],
  ['vistos', 'Vistos', 'vistos'],
  ['extras', 'Pontos extras', 'extras'],
  ['notas', 'Notas', 'notas'],
  ['pergunte', 'Pergunte', 'pergunte'],
  ['notificacoes', 'Avisos', 'notificacoes'],
];

export async function iniciarAluno(main, estado) {
  const eu = estado.perfil;
  // toque na notificação: ?aba=… (site fechado) ou mensagem do service worker (site aberto)
  const pedida = new URLSearchParams(location.search).get('aba');
  if (pedida) { if (ABAS.some(a => a[0] === pedida)) sessionStorage.setItem('aba-aluno', pedida); history.replaceState(null, '', location.pathname); }
  let aba = sessionStorage.getItem('aba-aluno') || 'atividades';
  const comPush = await renovarPush();
  if (navigator.serviceWorker) navigator.serviceWorker.onmessage = async (e) => {
    // no meio de uma prova, do quiz ou de uma janela aberta, não troca de tela
    if (!ABAS.some(a => a[0] === e.data?.abrirAba) || document.querySelector('.prova,.relampago,.modal-fundo')) return;
    aba = e.data.abrirAba; sessionStorage.setItem('aba-aluno', aba); await recarregar();
  };
  let d = {};

  async function carregar() {
    const [atividades, entregas, moedas, vistos, extras, notas, perguntas, notifs, lidas] = await Promise.all([
      q(sb.from('atividades').select('id,titulo,descricao,texto,vocabulario,link,bimestre,turma,prazo,moedas,tipo,questoes,total_questoes,tempo_leitura,tempo_resposta,refazer,criado_em').order('criado_em', { ascending: false })),
      q(sb.from('entregas').select('*').eq('aluno_id', eu.id)),
      q(sb.from('moedas').select('valor,motivo,criado_em').eq('aluno_id', eu.id).order('criado_em', { ascending: false })),
      q(sb.from('vistos').select('*').eq('aluno_id', eu.id).eq('ano', estado.config.ano_letivo)),
      q(sb.from('pontos_extras').select('*').eq('aluno_id', eu.id).order('criado_em', { ascending: false })),
      q(sb.from('notas').select('*').eq('aluno_id', eu.id).order('bimestre').order('criado_em')),
      q(sb.from('perguntas').select('*').eq('aluno_id', eu.id).order('criado_em', { ascending: false })),
      q(sb.from('notificacoes').select('*').order('criado_em', { ascending: false }).limit(60)),
      q(sb.from('notificacoes_lidas').select('notificacao_id').eq('aluno_id', eu.id)),
    ]);
    // monitores da turma (para o "Para quem?") e dúvidas que chegaram para mim, se eu for monitor
    const [monitores, paraMim] = await Promise.all([
      q(sb.from('perfis').select('id,nome,avatar,avatar_cfg').eq('monitor', true).eq('turma', eu.turma || '').neq('id', eu.id).order('nome')),
      eu.monitor ? q(sb.from('perguntas').select('*').eq('destino', eu.id).order('criado_em', { ascending: false })) : [],
    ]);
    const colegas = eu.monitor ? await q(sb.from('perfis').select('id,nome,avatar,avatar_cfg').eq('turma', eu.turma || '')) : [];
    const lidasSet = new Set(lidas.map(l => l.notificacao_id));
    const jaAvisados = new Set(JSON.parse(localStorage.getItem('avisos-notificados') || '[]'));
    const paraNotificar = notifs.filter(n => !lidasSet.has(n.id) && !jaAvisados.has(n.id));
    if (paraNotificar.length) {
      if (!comPush) notificarAvisos(paraNotificar); // com o push ligado, eles já chegaram no aparelho
      localStorage.setItem('avisos-notificados', JSON.stringify([...jaAvisados, ...paraNotificar.map(n => n.id)].slice(-200)));
    }
    const push = await estadoPush().catch(() => 'sem-suporte');
    d = { push, atividades, entregas, moedas, vistos, extras, notas, perguntas, notifs, lidasSet, monitores, paraMim, colegas,
      entregaPor: Object.fromEntries(entregas.map(e => [e.atividade_id, e])),
      saldo: moedas.reduce((s, m) => s + m.valor, 0) };
  }

  // Convite para ativar as notificações: aparece ao entrar (aba Atividades) e na aba Avisos. "Agora não" esconde por 7 dias (menos na aba Avisos).
  const chaveConvite = 'convite-avisos-' + eu.id;
  const conviteAdiado = () => Date.now() - Number(localStorage.getItem(chaveConvite) || 0) < 7 * 864e5;
  function conviteAvisos(push, comAdiar = false) {
    const adiar = comAdiar ? '<button class="btn sec peq" id="btn-notif-depois">Agora não</button>' : '';
    if (push === 'desligado') return `<div class="convite-avatar convite-avisos">${ICONE_AVISO(48)}<div class="corpo"><b>Receba os avisos neste aparelho</b>
        <div class="meta">Avisos e atividades novas chegam como notificação, mesmo com o Biologando fechado.</div>
        <div class="acoes"><button class="btn ouro peq" id="btn-notif">Ativar</button>${adiar}</div></div></div>`;
    if (push === 'instalar') return `<div class="convite-avatar convite-avisos">${ICONE_AVISO(48)}<div class="corpo"><b>Receba os avisos no iPhone</b>
        <div class="meta">1. No Safari, toque em Compartilhar e em "Adicionar à Tela de Início". 2. Abra o Biologando pelo ícone novo. 3. Toque em Ativar.</div>
        ${adiar ? `<div class="acoes">${adiar}</div>` : ''}</div></div>`;
    return '';
  }
  async function ativarAvisos(ev) {
    ev.target.disabled = true;
    try { await ligarPush(); toast('Notificações ativadas!'); } catch (e) { toast(erroMsg(e)); }
    d.push = await estadoPush(); render();
  }

  function painel() {
    const cfg = estado.config;
    const corrigidas = d.entregas.filter(e => e.nota != null);
    const media = corrigidas.length ? corrigidas.reduce((s, e) => s + Number(e.nota), 0) / corrigidas.length : null;
    const meta = cfg.moedas_por_conversao;
    const resto = d.saldo % meta;
    const pct = d.saldo >= meta ? 100 : Math.round(100 * resto / meta);
    const pode = d.saldo >= meta;
    const naoLidas = d.notifs.filter(n => !d.lidasSet.has(n.id)).length;
    return `
      <section class="stats">
        <div class="card stat moeda"><div class="valor">${MOEDA}${d.saldo}</div><div class="rotulo">sinapses no banco</div></div>
        <div class="card stat"><div class="valor">${d.entregas.length}</div><div class="rotulo">atividades feitas</div></div>
        <div class="card stat"><div class="valor">${media == null ? '–' : num(media)}</div><div class="rotulo">sua média</div></div>
      </section>
      <div class="barra-moedas">
        <span>${MOEDA} ${d.saldo} Sinapses</span>
        <div class="barra"><div style="width:${pct}%"></div></div>
        ${pode
          ? `<button class="btn ouro peq" id="btn-converter">Trocar por ${num(Math.floor(d.saldo / meta) * cfg.pontos_por_conversao)} ponto(s)</button>`
          : `<span>faltam ${meta - resto} para ${num(cfg.pontos_por_conversao)} ponto${cfg.pontos_por_conversao == 1 ? '' : 's'}</span>`}
      </div>
      ${aba === 'atividades' && !conviteAdiado() ? conviteAvisos(d.push, true) : ''}
      ${localStorage.getItem('avatar-editado-' + eu.id) ? '' : `<div class="convite-avatar">${avatarHTML(eu, 'av-medio')}<div class="corpo"><b>Esse avatar foi sorteado para você!</b>
        <div class="meta">Deixe ele com a sua cara: escolha pele, cabelo, roupa e acessórios.</div></div>
        <button class="btn ouro peq" id="btn-criar-av">Personalizar →</button></div>`}
      ${abas(ABAS, aba, { notificacoes: naoLidas || '', pergunte: d.paraMim.filter(p => !p.resposta).length || '' })}
      <section id="aba-conteudo"></section>`;
  }

  function render() {
    main.innerHTML = painel();
    $$('.aba', main).forEach(b => b.onclick = () => { aba = b.dataset.aba; sessionStorage.setItem('aba-aluno', aba); render(); });
    $('#btn-notif', main)?.addEventListener('click', ativarAvisos);
    $('#btn-notif-depois', main)?.addEventListener('click', () => { localStorage.setItem(chaveConvite, Date.now()); render(); toast('Tudo bem! Dá para ativar depois na aba Avisos.'); });
    $('#btn-converter', main)?.addEventListener('click', converter);
    $('#btn-criar-av', main)?.addEventListener('click', () => abrirCriadorAvatar(eu.avatar_cfg, async cfg => { await salvarMeuAvatar(eu, cfg); render(); }));
    const alvo = $('#aba-conteudo', main);
    ({ atividades: tAtividades, vistos: tVistos, extras: tExtras, notas: tNotas, pergunte: tPergunte, notificacoes: tNotificacoes })[aba](alvo);
  }

  async function converter() {
    const cfg = estado.config;
    const pts = Math.floor(d.saldo / cfg.moedas_por_conversao) * cfg.pontos_por_conversao;
    modal(`<h3>Trocar Sinapses</h3><p>Você vai trocar <b>${Math.floor(d.saldo / cfg.moedas_por_conversao) * cfg.moedas_por_conversao} sinapses</b> por <b>${num(pts)} ponto(s) extra(s)</b> no ${cfg.bimestre_atual}º bimestre.</p>
      <div class="acoes"><button class="btn ouro" id="ok">Confirmar troca</button><button class="btn sec" data-fechar>Cancelar</button></div>`,
      (el, fechar) => $('#ok', el).onclick = async () => {
        try { const r = await q(sb.rpc('converter_moedas')); fechar(); toast(`🎉 Você ganhou ${num(r)} ponto(s) extra(s)!`); await recarregar(); }
        catch (e) { toast(erroMsg(e)); }
      });
  }

  // ---- Abas ----
  // Segunda-feira da semana de uma data (para agrupar as atividades por semana)
  function inicioSemana(iso) {
    const dt = new Date(iso); dt.setHours(12, 0, 0, 0);
    dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
    return dt.toISOString().slice(0, 10);
  }

  function cartaoAtividade(a, hoje) {
    const e = d.entregaPor[a.id];
    const vencida = a.prazo && a.prazo < hoje;
    const status = e
      ? (e.status === 'corrigida' ? `<span class="etiqueta">✔ Nota ${num(e.nota)} · +${e.moedas} sinapses</span>${e.tentativas > 1 ? `<span class="etiqueta cinza">${e.tentativas} tentativas</span>` : ''}`
        : e.status === 'em_andamento' ? '<span class="etiqueta ouro">Em andamento</span>' : '<span class="etiqueta ouro">Enviada · aguardando correção</span>')
      : vencida ? '<span class="etiqueta cinza">Prazo encerrado</span>' : '<span class="etiqueta coral">Pendente</span>';
    return `<div class="card item">
      <div class="corpo">
        <h3>${esc(a.titulo)}</h3>
        <div class="meta">${a.bimestre}º bimestre${a.prazo ? ` · prazo ${dataBR(a.prazo)}` : ''} · vale até ${a.moedas} sinapses · ${a.tipo === 'quiz' ? `${a.total_questoes} questões` : a.tipo === 'relampago' ? `⚡ quiz relâmpago · ${a.total_questoes} questões` : a.tipo === 'prova' ? `📝 prova · ${a.total_questoes} questões` : 'resposta escrita'}</div>
        <div style="margin-top:6px">${status}</div>
      </div>
      <button class="btn ${(e && e.status !== 'em_andamento') || vencida ? 'sec' : ''} peq" data-abrir="${a.id}">${e?.status === 'em_andamento' ? 'Continuar' : e || vencida ? 'Ver' : 'Fazer'}</button>
    </div>`;
  }

  function tAtividades(el) {
    const hoje = diaBR();
    if (!d.atividades.length) { el.innerHTML = `<h2>Atividades</h2><p class="sub">Atividades semanais de Biologia</p>` + vazio('🌱', 'Nenhuma atividade publicada ainda.'); return; }
    // semana atual = semana da atividade mais recente; as outras vão para "Semanas anteriores"
    const semanas = new Map();
    d.atividades.forEach(a => { const k = inicioSemana(a.criado_em); if (!semanas.has(k)) semanas.set(k, []); semanas.get(k).push(a); });
    const chaves = [...semanas.keys()].sort().reverse();
    const atual = chaves[0], anteriores = chaves.slice(1);
    const fimSemana = (k) => { const x = new Date(k + 'T12:00:00'); x.setDate(x.getDate() + 6); return x.toISOString().slice(0, 10); };
    // atividades antigas ainda pendentes e no prazo sobem para a semana atual
    const pendentesAntigas = anteriores.flatMap(k => semanas.get(k)).filter(a => !d.entregaPor[a.id] && !(a.prazo && a.prazo < hoje));
    el.innerHTML = `<h2>Atividades da semana</h2><p class="sub">Semana de ${dataBR(atual)} a ${dataBR(fimSemana(atual))} · responda dentro do prazo e ganhe sinapses</p>
      <div class="lista">${[...semanas.get(atual), ...pendentesAntigas].map(a => cartaoAtividade(a, hoje)).join('')}</div>
      ${anteriores.length ? `<h2 style="margin-top:24px">Semanas anteriores</h2>
        ${anteriores.map(k => {
          const as = semanas.get(k), feitas = as.filter(a => d.entregaPor[a.id]).length;
          return `<details class="semana"><summary><b>Semana de ${dataBR(k)}</b><span class="meta"> · ${feitas} de ${as.length} feita(s)</span></summary>
            <div class="lista">${as.map(a => cartaoAtividade(a, hoje)).join('')}</div></details>`;
        }).join('')}` : ''}`;
    $$('[data-abrir]', el).forEach(b => b.onclick = () => abrirAtividade(d.atividades.find(a => a.id == b.dataset.abrir)));
  }

  function apoioHTML(a) {
    const vocab = Array.isArray(a.vocabulario) ? a.vocabulario : [];
    return `${a.texto ? `<div class="apoio"><div class="linha" style="align-items:center"><b style="flex:1">📖 Texto de apoio</b>
        <span style="flex:none" class="acoes" style="margin:0"><button type="button" class="btn sec peq" data-ler="1">🔊 Ouvir</button>
        <button type="button" class="btn sec peq" data-ler="0.75">🐢 Devagar</button><button type="button" class="btn sec peq" data-parar>⏹</button></span></div>
        <p style="white-space:pre-wrap;margin:8px 0 0">${esc(a.texto)}</p></div>` : ''}
      ${vocab.length ? `<details class="vocab"><summary>🔤 Vocabulário da semana (${vocab.length})</summary>
        <table class="tabela">${vocab.map(v => `<tr><td><b>${esc(v.termo)}</b></td><td>${esc(v.significado)}</td></tr>`).join('')}</table></details>` : ''}`;
  }
  function ligarApoio(el, a) {
    $$('[data-ler]', el).forEach(b => b.onclick = () => { if (!ouvir(a.texto, +b.dataset.ler)) toast('Seu navegador não tem leitura em voz alta.'); });
    $('[data-parar]', el)?.addEventListener('click', pararVoz);
  }

  function abrirAtividade(a, refazendo = false) {
    if (a.tipo === 'relampago') return abrirRelampago(a);
    if (a.tipo === 'prova') return abrirProva(a, d.entregaPor[a.id], a.prazo && a.prazo < diaBR(), apoioHTML, ligarApoio, recarregar);
    const e0 = d.entregaPor[a.id];
    const hoje = diaBR();
    const noPrazo = !(a.prazo && a.prazo < hoje);
    const podeRefazer = !!e0 && a.tipo === 'quiz' && a.refazer && (e0.tentativas || 1) < 3 && noPrazo;
    const e = refazendo ? null : e0;
    const podeResponder = !e && noPrazo;
    const link = linkSeguro(a.link);
    modal(`<h3>${esc(a.titulo)}</h3>
      <p class="sub">${a.bimestre}º bimestre${a.prazo ? ` · prazo ${dataBR(a.prazo)}` : ''} · até ${a.moedas} sinapses</p>
      ${a.descricao ? `<p style="white-space:pre-wrap">${esc(a.descricao)}</p>` : ''}
      ${link ? `<p><a href="${esc(link)}" target="_blank" rel="noopener">📎 Abrir material de apoio</a></p>` : ''}
      ${apoioHTML(a)}
      <div id="questoes">${a.tipo === 'aberta' ? `<label for="resp">Sua resposta</label><textarea id="resp" ${!podeResponder ? 'disabled' : ''} maxlength="5000">${esc(e?.texto || '')}</textarea>` : ''}</div>
      ${refazendo ? `<div class="msg">🔁 Tentativa ${(e0.tentativas || 1) + 1} de 3. Sua melhor nota até agora é ${num(e0.nota)}. Se a nota subir, você ganha as sinapses que faltaram.</div>` : ''}
      ${e ? `<div class="msg ok">${e.status === 'corrigida' ? `${e.tentativas > 1 ? 'Melhor nota' : 'Nota'} ${num(e.nota)}${a.tipo === 'quiz' && e.acertos != null ? ` (${num(e.acertos)} de ${a.total_questoes} acertos)` : ''} · +${e.moedas} sinapses` : 'Resposta enviada. Aguarde a correção do professor.'}
        ${e.comentario ? `<br>💬 ${esc(e.comentario)}` : ''}</div>` : ''}
      <div class="acoes">${podeResponder ? '<button class="btn" id="enviar">Enviar respostas</button>' : ''}
        ${!refazendo && podeRefazer ? `<button class="btn ouro" id="refazer">🔁 Refazer (${3 - (e0.tentativas || 1)} tentativa${3 - (e0.tentativas || 1) > 1 ? 's' : ''} restante${3 - (e0.tentativas || 1) > 1 ? 's' : ''})</button>` : ''}
        <button class="btn sec" data-fechar>Fechar</button></div>`,
      (el, fechar) => {
        ligarApoio(el, a);
        const montadas = a.tipo === 'quiz' ? a.questoes.map((qq, i) => montarQuestao(qq, i, {
          travado: !podeResponder, salva: e?.respostas?.[i] ?? undefined, pontos: e?.detalhe ? e.detalhe[i] : undefined })) : [];
        montadas.forEach(m => $('#questoes', el).appendChild(m.el));
        $('#refazer', el)?.addEventListener('click', () => { pararVoz(); fechar(); abrirAtividade(a, true); });
        $('#enviar', el)?.addEventListener('click', async (ev) => {
          let respostas = [], texto = null;
          if (a.tipo === 'quiz') {
            respostas = montadas.map(m => m.valor());
            if (montadas.some(m => !m.respondida()) && !confirm('Há questões sem resposta. Enviar mesmo assim?')) return;
          } else texto = $('#resp', el).value;
          ev.target.disabled = true;
          try {
            const r = await q(sb.rpc('responder_atividade', { p_atividade: a.id, p_respostas: respostas, p_texto: texto }));
            pararVoz(); fechar();
            toast(r.status !== 'corrigida' ? 'Resposta enviada!'
              : !refazendo ? `✔ Nota ${num(r.nota)} · +${r.ganhou} sinapses!`
              : r.subiu ? `🎉 Nota subiu para ${num(r.nota)} · +${r.ganhou} sinapses!` : `Nota ${num(r.nota)}. Sua melhor nota continua ${num(r.melhor)}.`);
            await recarregar();
            if (r.status === 'corrigida') abrirAtividade(a);
          } catch (err) { toast(erroMsg(err)); ev.target.disabled = false; }
        });
      });
  }

  // ---- Quiz relâmpago ----
  function abrirRelampago(a) {
    const e = d.entregaPor[a.id];
    const hoje = diaBR();
    const vencida = a.prazo && a.prazo < hoje;
    if (e?.status === 'corrigida') {
      modal(`<h3>⚡ ${esc(a.titulo)}</h3><div class="msg ok">Você acertou ${e.acertos} de ${a.total_questoes} · nota ${num(e.nota)} · +${e.moedas} sinapses</div>
        <div class="acoes"><button class="btn sec" data-fechar>Fechar</button></div>`);
      return;
    }
    if (vencida && !e) { modal(`<h3>⚡ ${esc(a.titulo)}</h3><p>O prazo desta atividade terminou.</p><div class="acoes"><button class="btn sec" data-fechar>Fechar</button></div>`); return; }
    modal(`<h3>⚡ Quiz relâmpago</h3><p class="sub">${esc(a.titulo)}</p>
      ${a.descricao ? `<p style="white-space:pre-wrap">${esc(a.descricao)}</p>` : ''}
      <div class="card" style="background:var(--ouro-claro);border-color:var(--ouro)">
        <b>Como funciona:</b>
        <ol style="margin:6px 0 0;padding-left:20px">
          <li>São <b>${a.total_questoes} questões</b>, uma por vez.</li>
          <li>Primeiro aparece só a pergunta, por <b>${a.tempo_leitura}&nbsp;s</b>.</li>
          <li>Depois as alternativas aparecem por apenas <b>${a.tempo_resposta}&nbsp;s</b>. Toque na resposta certa!</li>
          <li>Se o tempo acabar ou você sair da tela, a questão conta como erro.</li>
          <li>Não dá para recomeçar. Vale até <b>${a.moedas} sinapses</b>.</li>
        </ol></div>
      ${e?.status === 'em_andamento' ? '<div class="msg erro">Você já começou este quiz. A questão em que parou contou como erro.</div>' : ''}
      <div class="acoes"><button class="btn" id="rl-ir">${e ? 'Continuar' : 'Estou pronto, começar!'}</button><button class="btn sec" data-fechar>Agora não</button></div>`,
      (m, fechar) => $('#rl-ir', m).onclick = () => { fechar(); jogarRelampago(a); });
  }

  function jogarRelampago(a) {
    const tela = document.createElement('div');
    tela.className = 'relampago';
    tela.innerHTML = `<div class="rl-cab"><span id="rl-cont"></span><span>⚡ Quiz relâmpago</span></div>
      <div class="rl-palco"><div class="rl-pergunta" id="rl-perg"></div>
        <div class="rl-leitura" id="rl-leit"></div>
        <div class="rl-barra hidden" id="rl-barra"><div></div></div>
        <div class="rl-opcoes" id="rl-ops"></div></div>`;
    ['contextmenu', 'copy', 'cut', 'selectstart'].forEach(ev => tela.addEventListener(ev, x => x.preventDefault()));
    document.body.appendChild(tela); document.body.style.overflow = 'hidden';
    const perg = $('#rl-perg', tela), ops = $('#rl-ops', tela), barra = $('#rl-barra', tela), leit = $('#rl-leit', tela);
    const timers = [];
    const esperar = (ms) => new Promise(r => timers.push(setTimeout(r, ms)));
    const sair = async () => { timers.forEach(clearTimeout); tela.remove(); document.body.style.overflow = ''; await recarregar(); };

    async function proxima() {
      let r;
      try { r = await q(sb.rpc('relampago_proxima', { p_atividade: a.id })); }
      catch (err) { toast(erroMsg(err)); return sair(); }
      if (r.fim) return fim(r);
      $('#rl-cont', tela).textContent = `Questão ${r.indice + 1} de ${r.total}`;
      ops.innerHTML = ''; barra.classList.add('hidden'); perg.classList.add('centro'); perg.textContent = r.enunciado;
      for (let t = r.tempo_leitura; t > 0; t--) { leit.textContent = `Leia com atenção… ${t}`; await esperar(1000); }
      leit.textContent = '';
      perg.classList.remove('centro');
      await esperar(450);
      let respondeu = false;
      ops.innerHTML = r.opcoes.map((o, j) => `<button class="rl-op" data-j="${j}"><b>${String.fromCharCode(65 + j)}</b> ${esc(o)}</button>`).join('');
      barra.classList.remove('hidden');
      const fill = barra.firstElementChild;
      fill.style.transition = 'none'; fill.style.width = '100%'; fill.getBoundingClientRect();
      fill.style.transition = `width ${r.tempo_resposta}s linear`; fill.style.width = '0%';
      const acabou = new Promise(res => {
        const t = setTimeout(() => res(null), r.tempo_resposta * 1000); timers.push(t);
        $$('.rl-op', ops).forEach(b => b.onclick = () => { clearTimeout(t); res(+b.dataset.j); });
      });
      const escolha = await acabou;
      respondeu = escolha != null;
      $$('.rl-op', ops).forEach(b => b.disabled = true);
      fill.style.transition = 'none';
      if (!respondeu) {
        ops.innerHTML = '<div class="rl-aviso">⏰ Tempo esgotado!</div>';
        await esperar(1100);
      } else {
        const btn = $(`.rl-op[data-j="${escolha}"]`, ops); btn.classList.add('marcada');
        try {
          const res = await q(sb.rpc('relampago_responder', { p_atividade: a.id, p_indice: r.indice, p_resposta: escolha }));
          btn.classList.add(res.acertou ? 'certa' : 'errada');
          if (!res.aceita) toast('Resposta fora do tempo.');
        } catch (err) { toast(erroMsg(err)); }
        await esperar(900);
      }
      proxima();
    }

    function fim(r) {
      $('#rl-cont', tela).textContent = 'Fim!';
      const emoji = r.nota >= 9 ? '🏆' : r.nota >= 7 ? '🎉' : r.nota >= 5 ? '👍' : '📚';
      $('.rl-palco', tela).innerHTML = `<div class="rl-fim"><div style="font-size:4rem">${emoji}</div>
        <h2>Você acertou ${r.acertos} de ${r.total}</h2>
        <p class="rl-nota">Nota ${num(r.nota)}</p>
        <p>${MOEDA} +${r.moedas} sinapses</p>
        <button class="btn" id="rl-sair">Voltar ao painel</button></div>`;
      $('#rl-sair', tela).onclick = sair;
    }
    proxima();
  }

  function tVistos(el) {
    const ano = estado.config.ano_letivo;
    const por = [1, 2, 3, 4].map(b => d.vistos.filter(v => v.bimestre === b).reduce((s, v) => s + v.quantidade, 0));
    const total = por.reduce((a, b) => a + b, 0);
    el.innerHTML = `<h2>Vistos no caderno</h2><p class="sub">Ano letivo ${ano}</p>
      <div class="grade-2">${por.map((n, i) => `<div class="card bimestre"><div class="titulo">${i + 1}º bimestre</div>
        <div class="num ${n ? '' : 'zero'}">${n}</div><div class="rotulo">visto${n === 1 ? '' : 's'}</div></div>`).join('')}</div>
      <div class="total"><span>Total no ano</span><span>${total} visto${total === 1 ? '' : 's'}</span></div>
      <p class="nota-rodape">Cada visto que o professor dá no seu caderno aparece aqui. Mantenha o caderno de Biologia em dia! 📓</p>`;
  }

  function tExtras(el) {
    const total = d.extras.reduce((s, p) => s + Number(p.valor), 0);
    el.innerHTML = `<h2>Pontos extras</h2><p class="sub">Total: <b>${num(total, 2)}</b> ponto(s)</p>
      <div class="grade-2" style="margin-bottom:14px">${[1, 2, 3, 4].map(b => {
        const v = d.extras.filter(p => p.bimestre === b).reduce((s, p) => s + Number(p.valor), 0);
        return `<div class="card bimestre"><div class="titulo">${b}º bimestre</div><div class="num ${v ? '' : 'zero'}" style="font-size:2.2rem">${num(v, 2)}</div></div>`;
      }).join('')}</div>
      ${d.extras.length ? `<div class="lista">${d.extras.map(p => `<div class="card item"><div style="font-size:1.6rem">⭐</div>
        <div class="corpo"><b>+${num(p.valor, 2)} ponto(s)</b> · ${p.bimestre}º bimestre<div class="meta">${esc(p.motivo || '')} · ${dataBR(p.criado_em)}</div></div></div>`).join('')}</div>`
        : vazio('⭐', 'Você ainda não tem pontos extras. Junte sinapses para trocar!')}
      <h3 style="margin-top:20px">Extrato de sinapses</h3>
      ${d.moedas.length ? `<div class="card"><table class="tabela">${d.moedas.slice(0, 30).map(m => `<tr><td>${dataBR(m.criado_em)}</td><td>${esc(m.motivo || '')}</td>
        <td style="text-align:right;font-weight:800;color:${m.valor < 0 ? 'var(--perigo)' : 'var(--verde)'}">${m.valor > 0 ? '+' : ''}${m.valor}</td></tr>`).join('')}</table></div>`
        : '<p class="sub">Nenhuma movimentação ainda.</p>'}`;
  }

  function tNotas(el) {
    const ativPor = Object.fromEntries(d.atividades.map(a => [a.id, a]));
    el.innerHTML = `<h2>Notas</h2><p class="sub">Avaliações e atividades por bimestre</p>
      ${[1, 2, 3, 4].map(b => {
        const ns = d.notas.filter(n => n.bimestre === b);
        const es = d.entregas.filter(e => e.nota != null && ativPor[e.atividade_id]?.bimestre === b);
        const mediaAtiv = es.length ? es.reduce((s, e) => s + Number(e.nota), 0) / es.length : null;
        const ext = d.extras.filter(p => p.bimestre === b).reduce((s, p) => s + Number(p.valor), 0);
        if (!ns.length && !es.length && !ext) return '';
        const soma = ns.reduce((x, n) => x + Number(n.valor), 0);
        const mediaBim = !ns.length ? null : estado.config.notas_calculo === 'soma' ? soma : soma / ns.length;
        return `<div class="card" style="margin-bottom:12px"><h3>${b}º bimestre</h3>
          <table class="tabela">
            ${ns.map(n => `<tr><td>${esc(n.descricao)}</td><td style="text-align:right"><b>${num(n.valor, 2)}</b> / ${num(n.valor_max, 2)}</td></tr>`).join('')}
            ${mediaAtiv != null ? `<tr><td>Média das atividades do site (${es.length})</td><td style="text-align:right"><b>${num(mediaAtiv)}</b> / 10</td></tr>` : ''}
            ${ext ? `<tr><td>Pontos extras</td><td style="text-align:right"><b>+${num(ext, 2)}</b></td></tr>` : ''}
            ${mediaBim != null ? `<tr class="linha-total"><td>${estado.config.notas_calculo === 'soma' ? 'Nota do bimestre (soma)' : 'Média do bimestre'}</td><td style="text-align:right"><b>${num(mediaBim, 2)}</b></td></tr>` : ''}
          </table></div>`;
      }).join('') || vazio('📄', 'Nenhuma nota lançada ainda.')}`;
  }

  function tPergunte(el) {
    const nomeDe = (id) => d.monitores.find(m => m.id === id)?.nome || d.colegas.find(m => m.id === id)?.nome || 'monitor';
    const quemRespondeu = (p) => !p.respondida_por || p.respondida_por !== p.destino ? '👨‍🏫 Professor' : `⭐ ${esc(nomeDe(p.destino))} (monitor)`;
    el.innerHTML = `<h2>Pergunte</h2><p class="sub">Ficou com dúvida em Biologia? Pergunte ao professor${d.monitores.length ? ' ou a um monitor da sua turma' : ''}.</p>
      ${eu.monitor ? `<div class="card" style="border-color:var(--ouro);margin-bottom:16px"><h3>⭐ Você é monitor(a) da turma</h3>
        <p class="meta" style="margin:2px 0 10px">Dúvidas que os colegas mandaram para você. O professor também vê estas conversas.</p>
        ${d.paraMim.length ? `<div class="lista">${d.paraMim.map(p => {
          const c = d.colegas.find(x => x.id === p.aluno_id);
          return `<div class="card"><b>${avatarHTML(c)} ${esc(c?.nome || 'Colega')}</b><span class="meta"> · ${dataHora(p.criado_em)}</span>
            <p style="white-space:pre-wrap;margin:6px 0">${esc(p.texto)}</p>
            <textarea data-mr="${p.id}" placeholder="Escreva sua resposta…" style="min-height:60px">${esc(p.resposta || '')}</textarea>
            <div class="acoes"><button class="btn peq" data-mresp="${p.id}">${p.resposta ? 'Atualizar resposta' : 'Responder'}</button></div></div>`;
        }).join('')}</div>` : '<p class="sub">Nenhuma dúvida para você ainda.</p>'}</div>` : ''}
      <form class="card" id="f-perg">
        <label for="perg-para">Para quem?</label>
        <select id="perg-para"><option value="">👨‍🏫 Professor</option>${d.monitores.map(m => `<option value="${m.id}">⭐ ${esc(m.nome)} (monitor)</option>`).join('')}</select>
        <label for="perg">Sua pergunta</label>
        <textarea id="perg" required minlength="3" maxlength="2000" placeholder="Ex.: Qual a diferença entre mitose e meiose?"></textarea>
        <p class="nota-rodape">O professor pode ver todas as mensagens do site.</p>
        <div class="acoes"><button class="btn">Enviar pergunta</button></div></form>
      <h3 style="margin-top:16px">Suas perguntas</h3>
      <div class="lista">${d.perguntas.map(p => `<div class="card">
        <div class="meta">${dataHora(p.criado_em)} · para ${p.destino ? `⭐ ${esc(nomeDe(p.destino))}` : 'o professor'}</div>
        <p style="white-space:pre-wrap;margin:4px 0"><b>Você:</b> ${esc(p.texto)}</p>
        ${p.resposta ? `<div class="msg ok" style="white-space:pre-wrap"><b>${quemRespondeu(p)}:</b> <span style="font-weight:400">${esc(p.resposta)}</span></div>` : '<span class="etiqueta ouro">Aguardando resposta</span>'}
      </div>`).join('') || '<p class="sub">Você ainda não mandou perguntas.</p>'}</div>`;
    $('#f-perg', el).onsubmit = async (e) => {
      e.preventDefault(); e.submitter.disabled = true;
      try {
        await q(sb.from('perguntas').insert({ aluno_id: eu.id, texto: $('#perg', el).value.trim(), destino: $('#perg-para', el).value || null }));
        toast('Pergunta enviada!'); await recarregar();
      } catch (err) { toast(erroMsg(err)); e.submitter.disabled = false; }
    };
    $$('[data-mresp]', el).forEach(b => b.onclick = async () => {
      const r = $(`[data-mr="${b.dataset.mresp}"]`, el).value.trim(); if (!r) return toast('Escreva a resposta.');
      b.disabled = true;
      try { await q(sb.rpc('responder_pergunta', { p_pergunta: +b.dataset.mresp, p_resposta: r })); toast('Resposta enviada!'); await recarregar(); }
      catch (err) { toast(erroMsg(err)); b.disabled = false; }
    });
  }

  async function tNotificacoes(el) {
    const push = await estadoPush();
    if (aba !== 'notificacoes') return;
    const hoje = diaBR();
    const proximas = d.notifs.filter(n => n.data_evento && n.data_evento >= hoje).sort((x, y) => x.data_evento.localeCompare(y.data_evento));
    el.innerHTML = `<h2 class="titulo-ico">${ICONE_AVISO(44)} Avisos</h2><p class="sub">Recados do professor</p>
      ${conviteAvisos(push) ? conviteAvisos(push)
      : push === 'bloqueado' ? '<p class="meta">🔕 As notificações estão bloqueadas neste aparelho. Para receber, libere o Biologando nas configurações do navegador.</p>'
      : push === 'ligado' ? '<p class="meta">Notificações ativadas neste aparelho.</p>' : ''}
      ${proximas.length ? `<div class="card proximas"><b>📅 Próximas datas</b><table class="tabela">${proximas.map(n => `<tr><td style="width:90px"><b>${dataBR(n.data_evento)}</b></td>
        <td>${TIPO_AVISO[n.tipo]?.[0] || ''} ${esc(n.titulo)}</td></tr>`).join('')}</table></div>` : ''}
      ${d.notifs.length ? `<div class="lista">${d.notifs.map(n => `<div class="card item aviso-${esc(n.tipo || 'recado')}">
        <div style="font-size:1.5rem">${TIPO_AVISO[n.tipo]?.[0] || '💬'}</div>
        <div class="corpo"><div>${d.lidasSet.has(n.id) ? '' : '<span class="etiqueta coral">Novo</span>'}<span class="etiqueta cinza">${TIPO_AVISO[n.tipo]?.[1] || 'Recado'}</span>
          ${n.data_evento ? `<span class="etiqueta ouro">📅 ${dataBR(n.data_evento)}</span>` : ''}</div>
        <h3>${esc(n.titulo)}</h3>${n.mensagem ? `<p style="white-space:pre-wrap;margin:4px 0">${esc(n.mensagem)}</p>` : ''}
        <div class="meta">${dataHora(n.criado_em)}${n.aluno_id ? ' · só para você' : n.destino_turma ? ` · ${esc(n.destino_turma)}` : ''}</div></div></div>`).join('')}</div>`
        : vazio(ICONE_AVISO(72), 'Nenhum aviso por enquanto.')}`;
    $('#btn-notif', el)?.addEventListener('click', ativarAvisos);
    const novas = d.notifs.filter(n => !d.lidasSet.has(n.id));
    if (novas.length) {
      sb.from('notificacoes_lidas').upsert(novas.map(n => ({ notificacao_id: n.id, aluno_id: eu.id })), { ignoreDuplicates: true })
        .then(() => { novas.forEach(n => d.lidasSet.add(n.id)); const b = $('[data-aba=notificacoes] .badge', main); b?.remove(); });
    }
  }

  async function recarregar() {
    try { await carregar(); render(); } catch (e) { toast(erroMsg(e)); }
  }

  main.innerHTML = '<div class="vazio">Carregando…</div>';
  await recarregar();
}
