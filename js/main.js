import { sb, $, emailDe, erroMsg, q, toast, LOGO, modal, esc } from './util.js';
import { iniciarAluno } from './aluno.js';
import { avatarHTML, abrirCriadorAvatar, salvarMeuAvatar, sortearAvatar, limparAvatar } from './avatar.js';
import { iniciarProfessor } from './professor.js';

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
  for (let i = 0; i < 3 && !perfil; i++) {
    perfil = (await sb.from('perfis').select('*').eq('id', user.id).maybeSingle()).data;
    if (!perfil) await new Promise(r => setTimeout(r, 600));
  }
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

// Troca entre entrar / cadastrar
$('#btn-troca').addEventListener('click', async () => {
  const cad = $('#form-cadastro'), ent = $('#form-entrar');
  const indoCadastro = cad.classList.contains('hidden');
  cad.classList.toggle('hidden', !indoCadastro);
  ent.classList.toggle('hidden', indoCadastro);
  $('#btn-troca').textContent = indoCadastro ? 'Já tenho conta' : 'Ainda não tenho conta';
  if (indoCadastro) {
    const cfg = estado.config || await carregarConfig().catch(() => null);
    $('#cad-turma').innerHTML = '<option value="">Selecione…</option>' +
      (cfg?.turmas || []).map(t => `<option>${esc(t)}</option>`).join('');
  }
});

$('#form-entrar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; $('#ent-msg').innerHTML = '';
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email: emailDe($('#ent-login').value), password: $('#ent-senha').value });
    if (error) throw error;
    await abrirApp(data.user);
  } catch (err) {
    $('#ent-msg').innerHTML = `<div class="msg erro">${esc(erroMsg(err))}</div>`;
  } finally { btn.disabled = false; }
});

$('#form-cadastro').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; $('#cad-msg').innerHTML = '';
  const login = $('#cad-login').value.trim().toLowerCase();
  try {
    const { data, error } = await sb.auth.signUp({
      email: emailDe(login), password: $('#cad-senha').value,
      options: { data: { login, nome: $('#cad-nome').value.trim(), turma: $('#cad-turma').value } },
    });
    if (error) throw error;
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('already registered');
    if (!data.session) {
      $('#cad-msg').innerHTML = '<div class="msg ok">Conta criada! Agora entre com seu usuário e senha.</div>';
      return;
    }
    await abrirApp(data.user, true);
  } catch (err) {
    $('#cad-msg').innerHTML = `<div class="msg erro">${esc(erroMsg(err))}</div>`;
  } finally { btn.disabled = false; }
});

$('#btn-sair').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });

// Perfil: avatar, nome e senha
$('#btn-avatar').addEventListener('click', () => {
  const p = estado.perfil;
  modal(`<h3>Meu perfil</h3>
    <p class="sub">Usuário: <b>${esc(p.login)}</b>${p.turma ? ` · Turma ${esc(p.turma)}` : ''}</p>
    <div class="perfil-av"><span id="pf-prev">${avatarHTML(p, 'av-medio')}</span>
      <div><button type="button" class="btn ouro peq" id="pf-criar">🎨 Editar meu avatar</button></div></div>
    <label for="pf-nome">Nome</label><input id="pf-nome" value="${esc(p.nome)}" maxlength="80">
    <label for="pf-senha">Nova senha (deixe em branco para manter)</label><input id="pf-senha" type="password" minlength="6" autocomplete="new-password">
    <div class="acoes"><button class="btn" id="pf-salvar">Salvar</button><button class="btn sec" data-fechar>Cancelar</button></div>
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
      $('#pf-salvar', el).onclick = async () => {
        try {
          const nome = $('#pf-nome', el).value.trim() || p.nome;
          const mud = { nome };
          await q(sb.from('perfis').update(mud).eq('id', p.id));
          const senha = $('#pf-senha', el).value;
          if (senha) {
            if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
            const { error } = await sb.auth.updateUser({ password: senha }); if (error) throw error;
          }
          Object.assign(p, mud);
          mostrarAvatarTopo();
          toast('Perfil atualizado!'); fechar();
        } catch (err) { toast(erroMsg(err)); }
      };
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
  }
})();
