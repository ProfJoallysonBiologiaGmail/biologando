import { sb, $, erroMsg, q, toast, LOGO, modal, esc } from './util.js';
import { iniciarAluno } from './aluno.js';
import { avatarHTML, abrirCriadorAvatar, salvarMeuAvatar, sortearAvatar, limparAvatar } from './avatar.js';
import { iniciarProfessor } from './professor.js';
import { desligarPush } from './push.js';

$$logo();
function $$logo() { document.querySelectorAll('.logo').forEach(el => el.innerHTML = LOGO); }

const estado = { perfil: null, config: null };

async function carregarConfig() {
  estado.config = await q(sb.from('config').select('*').eq('id', 1).single());
  return estado.config;
}

function mostrarLogin() {
  $('#carregando').classList.add('hidden');
  $('#app').classList.add('hidden');
  $('#tela-login').classList.remove('hidden');
}

async function abrirApp(user, novo = false) {
  let perfil = null;
  const tentativas = user.app_metadata?.provider === 'google' ? 1 : 3;
  for (let i = 0; i < tentativas && !perfil; i++) {
    perfil = (await sb.from('perfis').select('*').eq('id', user.id).maybeSingle()).data;
    if (!perfil) await new Promise(r => setTimeout(r, 600));
  }
  if (!perfil && user.app_metadata?.provider === 'google') { await pedirCadastroGoogle(user); return; }
  if (!perfil) { await sb.auth.signOut(); mostrarLogin(); return; }
  estado.perfil = perfil;
  if (!perfil.avatar_cfg) {
    // Toda conta nasce com um avatar sorteado; o aluno personaliza depois.
    const cfg = limparAvatar(sortearAvatar());
    const { error } = await sb.from('perfis').update({ avatar_cfg: cfg }).eq('id', perfil.id);
    if (!error) perfil.avatar_cfg = cfg;
  }
  await carregarConfig();
  $('#carregando').classList.add('hidden');
  $('#tela-login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  mostrarAvatarTopo();
  $('#topo-sub').textContent = perfil.papel === 'professor'
    ? 'Painel do professor'
    : `${perfil.nome.split(' ')[0]} · ${perfil.turma || ''}`;
  const main = $('#conteudo');
  if (perfil.papel === 'professor') iniciarProfessor(main, estado);
  else if (!perfil.aprovado) {
    main.innerHTML = `<div class="card vazio"><div class="emoji">⏳</div>
      <h3>Cadastro enviado!</h3>
      Olá, ${esc(perfil.nome.split(' ')[0])}. Agora é só aguardar o professor aprovar sua conta.<br>
      <button class="btn sec" style="margin-top:14px" onclick="location.reload()">Verificar de novo</button></div>`;
  } else iniciarAluno(main, estado);
  // Logo depois do cadastro, a próxima etapa é criar o avatar (partindo do sorteado).
  if (novo && perfil.papel !== 'professor') {
    abrirCriadorAvatar(perfil.avatar_cfg, async cfg => {
      await salvarMeuAvatar(perfil, cfg);
      if (perfil.aprovado) iniciarAluno(main, estado);
    });
  }
}

function mostrarAvatarTopo() { $('#btn-avatar').innerHTML = avatarHTML(estado.perfil); }
document.addEventListener('avatar-mudou', mostrarAvatarTopo);

// Entrar com o Google (professor e alunos)
$('#btn-google').addEventListener('click', async () => {
  const b = $('#btn-google'); b.disabled = true;
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) { b.disabled = false; $('#ent-msg').innerHTML = `<div class="msg erro">${esc(erroMsg(error))}</div>`; }
});

// Primeira vez com o Google: escola → turma → nome → confirmar → avatar
async function pedirCadastroGoogle(user) {
  mostrarLogin();
  $('#caixa-entrar').classList.add('hidden');
  const caixa = $('#caixa-escolha'); caixa.classList.remove('hidden');
  const escolha = { escola: null, turma: null, nome: null };
  const passos = ['escola', 'turma', 'nome', 'confirmar'];
  const passoHTML = (i) => `<div class="passos">${passos.map((p, k) => `<span class="${k < i ? 'feito' : k === i ? 'atual' : ''}"></span>`).join('')}</div>`;
  const voltar = (fn) => `<div class="troca"><button type="button" id="esc-voltar">← Voltar</button></div>`;
  const opcoes = (itens, attr) => itens.length
    ? `<div class="opcoes-escolha">${itens.map((t, k) => `<button type="button" class="opcao-escolha" data-${attr}="${k}">${esc(t)}</button>`).join('')}</div>`
    : '';
  const erro = (m) => `<div class="msg erro">${esc(m)}</div>`;
  const rodapeSair = `<div class="troca"><button type="button" id="esc-sair">Entrar com outra conta do Google</button></div>`;

  async function telaEscola() {
    caixa.innerHTML = `${passoHTML(0)}<h3>Qual é a sua escola?</h3><p class="meta">Carregando…</p>`;
    let escolas = [];
    try { escolas = await q(sb.rpc('lista_escolas')); } catch (e) { caixa.innerHTML += erro(erroMsg(e)); return; }
    caixa.innerHTML = `${passoHTML(0)}<h3>Qual é a sua escola?</h3>
      <p class="meta">Olá! Antes de começar, mostre para o Biologando quem você é.</p>
      ${opcoes(escolas, 'escola') || '<div class="msg erro">Ainda não há nomes cadastrados. Fale com o professor.</div>'}${rodapeSair}`;
    caixa.querySelectorAll('[data-escola]').forEach(b => b.onclick = () => { escolha.escola = escolas[+b.dataset.escola]; telaTurma(); });
    ligarSair();
  }
  async function telaTurma() {
    let turmas = [];
    try { turmas = await q(sb.rpc('lista_turmas', { p_escola: escolha.escola })); } catch (e) { toast(erroMsg(e)); return; }
    caixa.innerHTML = `${passoHTML(1)}<h3>Qual é a sua turma?</h3><p class="meta">${esc(escolha.escola)}</p>
      ${opcoes(turmas, 'turma') || erro('Nenhuma turma com nomes livres nesta escola.')}${voltar()}`;
    caixa.querySelectorAll('[data-turma]').forEach(b => b.onclick = () => { escolha.turma = turmas[+b.dataset.turma]; telaNome(); });
    $('#esc-voltar', caixa).onclick = telaEscola;
  }
  async function telaNome() {
    let nomes = [];
    try { nomes = await q(sb.rpc('lista_nomes', { p_escola: escolha.escola, p_turma: escolha.turma })); } catch (e) { toast(erroMsg(e)); return; }
    caixa.innerHTML = `${passoHTML(2)}<h3>Qual é o seu nome?</h3><p class="meta">${esc(escolha.escola)} · ${esc(escolha.turma)}</p>
      ${nomes.length > 8 ? '<input id="esc-busca" placeholder="Procure o seu nome" autocomplete="off">' : ''}
      ${opcoes(nomes.map(n => n.nome), 'nome') || erro('Não há nomes livres nesta turma. Fale com o professor.')}
      <p class="meta" style="margin-top:10px">Não achou o seu nome? Fale com o professor.</p>${voltar()}`;
    caixa.querySelectorAll('[data-nome]').forEach(b => b.onclick = () => { escolha.nome = nomes[+b.dataset.nome]; telaConfirmar(); });
    $('#esc-busca', caixa)?.addEventListener('input', (e) => {
      const t = e.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      caixa.querySelectorAll('[data-nome]').forEach(b => {
        b.classList.toggle('hidden', !b.textContent.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(t));
      });
    });
    $('#esc-voltar', caixa).onclick = telaTurma;
  }
  function telaConfirmar() {
    caixa.innerHTML = `${passoHTML(3)}<h3>Confira os seus dados</h3>
      <div class="confirmar-dados">
        <div><span class="meta">Nome</span><b>${esc(escolha.nome.nome)}</b></div>
        <div><span class="meta">Escola</span><b>${esc(escolha.escola)}</b></div>
        <div><span class="meta">Turma</span><b>${esc(escolha.turma)}</b></div>
      </div>
      <div class="msg aviso">⚠️ Essa escolha é permanente. Depois de confirmar, só o professor pode mudar.</div>
      <div class="acoes"><button class="btn" id="esc-ok" style="width:100%">Sou eu, confirmar</button></div>
      <div id="esc-msg"></div>${voltar()}`;
    $('#esc-voltar', caixa).onclick = telaNome;
    $('#esc-ok', caixa).onclick = async (e) => {
      e.target.disabled = true;
      try {
        await q(sb.rpc('escolher_meu_nome', { p_id: escolha.nome.id }));
        caixa.classList.add('hidden');
        await abrirApp(user, true);
      } catch (err) { $('#esc-msg', caixa).innerHTML = erro(erroMsg(err)); e.target.disabled = false; }
    };
  }
  function ligarSair() {
    $('#esc-sair', caixa)?.addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });
  }
  await telaEscola();
}

$('#btn-sair').addEventListener('click', async () => { await desligarPush(); await sb.auth.signOut(); location.reload(); });

// Perfil: avatar, nome e senha
$('#btn-avatar').addEventListener('click', () => {
  const p = estado.perfil;
  modal(`<h3>Meu perfil</h3>
    <p class="sub"><b>${esc(p.nome)}</b>${p.turma ? ` · ${esc(p.turma)}` : ''}</p>
    <div class="perfil-av"><span id="pf-prev">${avatarHTML(p, 'av-medio')}</span>
      <div><button type="button" class="btn ouro peq" id="pf-criar">🎨 Editar meu avatar</button></div></div>
    ${p.papel === 'professor' ? `<label for="pf-nome">Nome</label><input id="pf-nome" value="${esc(p.nome)}" maxlength="80">
    <div class="acoes"><button class="btn" id="pf-salvar">Salvar</button><button class="btn sec" data-fechar>Fechar</button></div>`
      : `<p class="meta">Para corrigir o nome ou a turma, fale com o professor.</p><div class="acoes"><button class="btn sec" data-fechar>Fechar</button></div>`}
    <div class="card" style="margin-top:14px"><b>📲 Biologando no celular</b>
      <p class="meta" style="margin:4px 0 8px">Instale o site como aplicativo para abrir direto da tela inicial.</p>
      <button class="btn ouro peq" id="pf-instalar">Instalar aplicativo</button><p class="meta hidden" id="pf-inst-dica" style="margin-top:8px">
      No Android (Chrome): menu ⋮ → "Adicionar à tela inicial". No iPhone (Safari): botão Compartilhar → "Adicionar à Tela de Início".</p></div>`,
    (el, fechar) => {
      $('#pf-instalar', el).onclick = async () => {
        if (pedidoInstalar) { pedidoInstalar.prompt(); await pedidoInstalar.userChoice; pedidoInstalar = null; }
        else $('#pf-inst-dica', el).classList.remove('hidden');
      };
      $('#pf-criar', el).onclick = () => { fechar(); abrirCriadorAvatar(p.avatar_cfg, cfg => salvarMeuAvatar(p, cfg)); };
      $('#pf-salvar', el)?.addEventListener('click', async () => {
        try {
          const nome = $('#pf-nome', el).value.trim() || p.nome;
          const mud = { nome };
          await q(sb.from('perfis').update(mud).eq('id', p.id));
          Object.assign(p, mud);
          mostrarAvatarTopo();
          toast('Perfil atualizado!'); fechar();
        } catch (err) { toast(erroMsg(err)); }
      });
    });
});

// Instalar como aplicativo
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Início
(async () => {
  const { data } = await sb.auth.getSession();
  if (data.session) {
    try { await abrirApp(data.session.user); } catch (e) { console.error(e); mostrarLogin(); }
  } else {
    carregarConfig().catch(() => {});
    mostrarLogin();
    const erroUrl = new URLSearchParams(location.hash.slice(1) || location.search).get('error_description');
    if (erroUrl) {
      $('#ent-msg').innerHTML = `<div class="msg erro">${esc(erroUrl)}</div>`;
      history.replaceState(null, '', location.pathname);
    }
  }
})();
