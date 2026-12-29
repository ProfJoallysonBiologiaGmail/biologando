// Modo prova (aluno): uma questão por vez, com tempo, sem voltar. O servidor sorteia a ordem,
// guarda cada resposta e conta as saídas da tela.
import { montarQuestao } from './questoes.js';
import { sb, $, esc, q, toast, erroMsg, num, MOEDA, modal, linkSeguro } from './util.js';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
export const tempoTexto = (s) => s < 60 ? `${s} segundos` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : plural(s / 60, 'minuto', 'minutos');

export function abrirProva(a, entrega, vencida, apoioHTML, ligarApoio, aoSair) {
  const fechar = '<button class="btn sec" data-fechar>Fechar</button>';
  if (entrega?.status === 'corrigida') {
    modal(`<h3>📝 ${esc(a.titulo)}</h3><div class="msg ok">Prova entregue · nota ${num(entrega.nota)} (${num(entrega.acertos)} de ${a.total_questoes} acertos) · +${entrega.moedas} sinapses</div>
      ${entrega.saidas ? `<p class="meta">Saídas da tela registradas: ${entrega.saidas}</p>` : ''}
      ${entrega.comentario ? `<p>💬 ${esc(entrega.comentario)}</p>` : ''}<div class="acoes">${fechar}</div>`);
    return;
  }
  if (vencida && !entrega) { modal(`<h3>📝 ${esc(a.titulo)}</h3><p>O prazo desta prova terminou.</p><div class="acoes">${fechar}</div>`); return; }
  const link = linkSeguro(a.link);
  modal(`<h3>📝 Prova</h3><p class="sub">${esc(a.titulo)}</p>
    ${a.descricao ? `<p style="white-space:pre-wrap">${esc(a.descricao)}</p>` : ''}
    ${link ? `<p><a href="${esc(link)}" target="_blank" rel="noopener">📎 Abrir material de apoio</a></p>` : ''}
    <div class="card" style="background:var(--ouro-claro);border-color:var(--ouro)"><b>Antes de começar:</b>
      <ol style="margin:6px 0 0;padding-left:20px">
        <li>São <b>${a.total_questoes} questões</b>, uma por vez, em ordem sorteada para você.</li>
        <li>Você tem <b>${tempoTexto(a.tempo_resposta)}</b> em cada questão. Quando o tempo acaba, a prova passa para a próxima.</li>
        <li>Não dá para voltar para uma questão anterior.</li>
        <li>É <b>uma só tentativa</b>. O tempo continua correndo mesmo se você fechar o site.</li>
        <li>Se você sair da tela, o professor vê quantas vezes isso aconteceu.</li>
      </ol></div>
    ${entrega ? '<div class="msg erro">Você já começou esta prova. Voltar para ela conta como uma saída da tela.</div>' : ''}
    <div class="acoes"><button class="btn" id="pv-ir">${entrega ? 'Continuar a prova' : 'Começar a prova'}</button><button class="btn sec" data-fechar>Agora não</button></div>`,
    (m, fecharJanela) => $('#pv-ir', m).onclick = () => { fecharJanela(); fazerProva(a, apoioHTML, ligarApoio, aoSair); });
}

function fazerProva(a, apoioHTML, ligarApoio, aoSair) {
  const tela = document.createElement('div');
  tela.className = 'prova';
  tela.innerHTML = `<div class="pv-topo"><div class="pv-cab"><span id="pv-cont">📝 Prova</span><b id="pv-tempo" role="timer"></b></div>
      <div class="barra"><div id="pv-barra"></div></div></div>
    <div class="pv-corpo"><div class="msg erro hidden" id="pv-saida"></div>
      ${a.texto ? `<details class="pv-apoio"><summary>📖 Ver o texto de apoio</summary>${apoioHTML({ ...a, vocabulario: [] })}</details>` : ''}
      <div id="pv-palco"><div class="vazio">Carregando…</div></div></div>`;
  if (a.texto) ligarApoio(tela, a);
  document.body.appendChild(tela); document.body.style.overflow = 'hidden';
  const palco = $('#pv-palco', tela), relogio = $('#pv-tempo', tela), barra = $('#pv-barra', tela);
  let andamento = false, tique = null, ultimaSaida = 0;

  // ---- saídas da tela ----
  const mostrarSaidas = (n) => {
    if (!n) return;
    const av = $('#pv-saida', tela); av.classList.remove('hidden');
    av.textContent = `Saída da tela registrada (${n}). O professor vê esse número junto com a sua nota.`;
  };
  async function saiu() {
    if (!andamento || Date.now() - ultimaSaida < 1500) return; // trocar de aba dispara dois eventos
    ultimaSaida = Date.now();
    try { mostrarSaidas(await q(sb.rpc('prova_saiu', { p_atividade: a.id }))); } catch { /* sem internet */ }
  }
  const aoEsconder = () => { if (document.hidden) saiu(); };
  // abrir a lista de opções do "ligar colunas" não é sair da tela
  const aoPerderFoco = () => { if (document.activeElement?.tagName !== 'SELECT') saiu(); };
  document.addEventListener('visibilitychange', aoEsconder);
  window.addEventListener('blur', aoPerderFoco);
  const sair = () => {
    clearInterval(tique); andamento = false;
    document.removeEventListener('visibilitychange', aoEsconder); window.removeEventListener('blur', aoPerderFoco);
    tela.remove(); document.body.style.overflow = ''; aoSair();
  };

  function mostrar(r) {
    clearInterval(tique);
    if (r.fim) return fim(r);
    andamento = true; mostrarSaidas(r.saidas);
    $('#pv-cont', tela).textContent = `Questão ${r.indice + 1} de ${r.total}`;
    const questao = montarQuestao(r.questao, r.indice);
    palco.innerHTML = ''; palco.appendChild(questao.el);
    palco.insertAdjacentHTML('beforeend', `<div class="acoes"><button class="btn" id="pv-prox">${r.indice + 1 === r.total ? 'Entregar a prova' : 'Próxima questão'}</button></div><div id="pv-msg"></div>`);
    tela.scrollTop = 0;
    const botao = $('#pv-prox', palco), ate = Date.now() + r.restante * 1000;
    let enviando = false, avisou = false;
    const enviar = async () => {
      if (enviando) return;
      enviando = true; clearInterval(tique); botao.disabled = true; botao.textContent = 'Enviando…';
      const resposta = questao.valor();
      for (let t = 0; ; t++) {
        try { return mostrar(await q(sb.rpc('prova_responder', { p_atividade: a.id, p_indice: r.indice, p_resposta: resposta }))); }
        catch (e) {
          if (t < 2) { await new Promise(ok => setTimeout(ok, 1200)); continue; }
          $('#pv-msg', palco).innerHTML = `<div class="msg erro">${esc(erroMsg(e))}</div>`;
          enviando = false; botao.disabled = false; botao.textContent = 'Tentar de novo'; avisou = true; return;
        }
      }
    };
    botao.onclick = () => {
      if (!questao.respondida() && !avisou) { avisou = true; toast('Questão incompleta. Toque de novo para seguir assim mesmo.'); return; }
      enviar();
    };
    const marcar = () => {
      const s = Math.max(0, (ate - Date.now()) / 1000), t = Math.ceil(s);
      relogio.textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      relogio.classList.toggle('acabando', t <= 10);
      barra.style.width = `${Math.min(100, 100 * s / r.tempo)}%`;
      if (s <= 0) { toast('Tempo esgotado nesta questão.'); enviar(); }
    };
    tique = setInterval(marcar, 250); marcar();
  }

  function fim(r) {
    andamento = false; $('#pv-cont', tela).textContent = 'Prova entregue'; relogio.textContent = ''; barra.style.width = '100%';
    $('#pv-saida', tela).classList.add('hidden'); $('.pv-apoio', tela)?.remove();
    palco.innerHTML = `<div class="pv-fim"><div style="font-size:3.4rem">${r.nota >= 7 ? '🎉' : r.nota >= 5 ? '👍' : '📚'}</div>
      <h2>Prova entregue!</h2><p class="pv-nota">Nota ${num(r.nota)}</p>
      <p>${num(r.acertos)} de ${r.total} acertos · ${MOEDA} +${r.moedas} sinapses</p>
      ${r.saidas ? `<p class="meta">Saídas da tela registradas: ${r.saidas}</p>` : ''}
      <button class="btn" id="pv-sair">Voltar ao painel</button></div>`;
    $('#pv-sair', palco).onclick = sair;
  }

  q(sb.rpc('prova_abrir', { p_atividade: a.id })).then(mostrar).catch(e => { toast(erroMsg(e)); sair(); });
}
