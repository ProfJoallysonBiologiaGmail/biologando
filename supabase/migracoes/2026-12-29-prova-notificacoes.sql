-- ===== Modo prova e notificações no celular (29/12/2026) =====
-- MODO PROVA: uma questão por vez, com tempo, ordem embaralhada para cada aluno,
-- uma só tentativa e contagem das saídas da tela. As questões ficam escondidas em
-- relampago_questoes e o servidor entrega uma a uma.
alter table public.atividades drop constraint if exists atividades_tipo_check;
alter table public.atividades add constraint atividades_tipo_check check (tipo in ('quiz','aberta','relampago','prova'));
alter table public.atividades drop constraint if exists atividades_tempo_resposta_check;
alter table public.atividades add constraint atividades_tempo_resposta_check check (tempo_resposta between 2 and 600);
alter table public.entregas add column if not exists sorteio jsonb;               -- {ordem:[questões], opcoes:{questão:[alternativas]}}
alter table public.entregas add column if not exists saidas int not null default 0; -- vezes que o aluno saiu da tela na prova

-- Questão atual da prova, na ordem e com as alternativas sorteadas para o aluno
create or replace function public.prova_questao(e public.entregas, a public.atividades) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  qs jsonb; v_orig int; v_q jsonb;
begin
  select questoes into qs from public.relampago_questoes where atividade_id = a.id;
  v_orig := (e.sorteio->'ordem'->>e.questao_atual)::int;
  v_q := qs->v_orig;
  if v_q ? 'opcoes' then
    v_q := jsonb_set(v_q, '{opcoes}', (select jsonb_agg(v_q->'opcoes'->(p.x::int) order by p.o)
      from jsonb_array_elements_text(e.sorteio->'opcoes'->(v_orig::text)) with ordinality p(x, o)));
  end if;
  return jsonb_build_object('fim', false, 'indice', e.questao_atual, 'total', jsonb_array_length(e.sorteio->'ordem'),
    'questao', v_q, 'tempo', a.tempo_resposta, 'saidas', e.saidas,
    'restante', greatest(0, round(extract(epoch from e.servida_em + make_interval(secs => a.tempo_resposta) - clock_timestamp())::numeric, 1)));
end $$;

create or replace function public.prova_finalizar(p_entrega bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e public.entregas; a public.atividades; g jsonb; qs jsonb; n int;
  v_soma numeric := 0; v_p numeric; v_det jsonb := '[]'; v_nota numeric; v_moedas int;
begin
  select * into e from public.entregas where id = p_entrega for update;
  select * into a from public.atividades where id = e.atividade_id;
  select respostas into g from public.gabaritos where atividade_id = a.id;
  select questoes into qs from public.relampago_questoes where atividade_id = a.id;
  n := jsonb_array_length(coalesce(qs, '[]'));
  for i in 0..n-1 loop
    v_p := coalesce(public.pontuar_questao(qs->i->>'tipo', g->i, e.respostas->i), 0);
    v_det := v_det || to_jsonb(v_p); v_soma := v_soma + v_p;
  end loop;
  v_nota := case when n > 0 then round(10.0 * v_soma / n, 1) else 0 end;
  v_moedas := case when n > 0 then round(a.moedas::numeric * v_soma / n) else 0 end;
  update public.entregas set acertos = round(v_soma, 2), detalhe = v_det, nota = v_nota, moedas = v_moedas,
    status = 'corrigida', corrigido_em = now(), servida_em = null where id = e.id;
  if v_moedas > 0 then
    insert into public.moedas (aluno_id, valor, motivo) values (e.aluno_id, v_moedas, 'Prova: ' || a.titulo);
  end if;
  return jsonb_build_object('fim', true, 'acertos', round(v_soma, 2), 'total', n, 'nota', v_nota, 'moedas', v_moedas, 'saidas', e.saidas);
end $$;

-- Começa a prova ou volta para ela. Voltar (página recarregada ou fechada) conta como saída.
create or replace function public.prova_abrir(p_atividade bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.atividades; e public.entregas; qs jsonb; n int; v_ops jsonb := '{}';
begin
  if not public.meu_perfil_aprovado() then raise exception 'Seu cadastro ainda não foi aprovado.'; end if;
  select * into a from public.atividades where id = p_atividade and publicada and tipo = 'prova'
    and (turma is null or turma = public.minha_turma());
  if not found then raise exception 'Prova não encontrada.'; end if;
  select * into e from public.entregas where atividade_id = a.id and aluno_id = auth.uid() for update;
  if found then
    if e.status = 'corrigida' then
      return jsonb_build_object('fim', true, 'acertos', e.acertos, 'total', a.total_questoes, 'nota', e.nota, 'moedas', e.moedas, 'saidas', e.saidas);
    end if;
    if a.prazo is not null and current_date > a.prazo then return public.prova_finalizar(e.id); end if;
    update public.entregas set saidas = saidas + 1 where id = e.id returning * into e;
    return public.prova_questao(e, a);
  end if;
  if a.prazo is not null and current_date > a.prazo then raise exception 'O prazo desta prova terminou.'; end if;
  select questoes into qs from public.relampago_questoes where atividade_id = a.id;
  n := jsonb_array_length(coalesce(qs, '[]'));
  if n = 0 then raise exception 'Esta prova ainda não tem questões.'; end if;
  for i in 0..n-1 loop
    if qs->i ? 'opcoes' then
      v_ops := v_ops || jsonb_build_object(i::text, (select jsonb_agg(k order by random())
        from generate_series(0, jsonb_array_length(qs->i->'opcoes') - 1) k));
    end if;
  end loop;
  insert into public.entregas (atividade_id, aluno_id, respostas, status, questao_atual, servida_em, sorteio)
    values (a.id, auth.uid(), (select jsonb_agg(null::text) from generate_series(1, n)), 'em_andamento', 0, clock_timestamp(),
      jsonb_build_object('ordem', (select jsonb_agg(k order by random()) from generate_series(0, n - 1) k), 'opcoes', v_ops))
    returning * into e;
  return public.prova_questao(e, a);
end $$;

-- Guarda a resposta e já devolve a próxima questão (ou o resultado).
-- Se a internet repetir o pedido, a questão antiga é ignorada e a atual volta de novo.
create or replace function public.prova_responder(p_atividade bigint, p_indice int, p_resposta jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.atividades; e public.entregas; v_orig int; v_resp jsonb := coalesce(p_resposta, 'null'::jsonb); v_perm jsonb;
begin
  select * into a from public.atividades where id = p_atividade and tipo = 'prova';
  if not found then raise exception 'Prova não encontrada.'; end if;
  select * into e from public.entregas where atividade_id = a.id and aluno_id = auth.uid() for update;
  if not found then raise exception 'Você ainda não começou esta prova.'; end if;
  if e.status = 'corrigida' then
    return jsonb_build_object('fim', true, 'acertos', e.acertos, 'total', a.total_questoes, 'nota', e.nota, 'moedas', e.moedas, 'saidas', e.saidas);
  end if;
  if e.questao_atual <> p_indice then return public.prova_questao(e, a); end if;
  if pg_column_size(v_resp) > 8000 then raise exception 'Resposta grande demais.'; end if;
  v_orig := (e.sorteio->'ordem'->>p_indice)::int;
  -- tolerância de 5 s para a internet
  if clock_timestamp() > e.servida_em + make_interval(secs => a.tempo_resposta + 5) then v_resp := 'null'; end if;
  -- a alternativa marcada volta para a posição original
  v_perm := e.sorteio->'opcoes'->(v_orig::text);
  if v_perm is not null then
    v_resp := case when jsonb_typeof(v_resp) = 'number' and v_resp::text ~ '^[0-9]{1,2}$'
      then coalesce(v_perm->(v_resp::text::int), 'null'::jsonb) else 'null'::jsonb end;
  end if;
  update public.entregas set respostas = jsonb_set(respostas, array[v_orig::text], v_resp),
    questao_atual = p_indice + 1, servida_em = clock_timestamp() where id = e.id returning * into e;
  if e.questao_atual >= jsonb_array_length(e.sorteio->'ordem') then return public.prova_finalizar(e.id); end if;
  return public.prova_questao(e, a);
end $$;

-- O aluno saiu da tela da prova (trocou de aba, de aplicativo ou de janela)
create or replace function public.prova_saiu(p_atividade bigint) returns int
language sql security definer set search_path = '' as $$
  update public.entregas set saidas = saidas + 1
    where atividade_id = p_atividade and aluno_id = auth.uid() and status = 'em_andamento'
      and exists (select 1 from public.atividades a where a.id = p_atividade and a.tipo = 'prova')
    returning saidas;
$$;

-- Professor: encerra uma prova que ficou parada, com o que foi respondido até ali
create or replace function public.prova_encerrar(p_entrega bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_professor() then raise exception 'Apenas o professor.'; end if;
  if not exists (select 1 from public.entregas e join public.atividades a on a.id = e.atividade_id
      where e.id = p_entrega and e.status = 'em_andamento' and a.tipo = 'prova') then
    raise exception 'Esta prova já foi encerrada.';
  end if;
  perform public.prova_finalizar(p_entrega);
end $$;

-- Professor: libera a prova de novo para um aluno (apaga a entrega e retira as sinapses que ela deu)
create or replace function public.prova_liberar(p_entrega bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.entregas; t text;
begin
  if not public.is_professor() then raise exception 'Apenas o professor.'; end if;
  select x.* into e from public.entregas x join public.atividades a on a.id = x.atividade_id
    where x.id = p_entrega and a.tipo = 'prova' for update of x;
  if not found then raise exception 'Prova não encontrada.'; end if;
  select titulo into t from public.atividades where id = e.atividade_id;
  if coalesce(e.moedas, 0) <> 0 then
    insert into public.moedas (aluno_id, valor, motivo) values (e.aluno_id, -e.moedas, 'Prova liberada de novo: ' || t);
  end if;
  delete from public.entregas where id = e.id;
end $$;

revoke execute on function public.prova_questao, public.prova_finalizar, public.prova_abrir, public.prova_responder,
  public.prova_saiu, public.prova_encerrar, public.prova_liberar from public, anon, authenticated;
grant execute on function public.prova_abrir, public.prova_responder, public.prova_saiu,
  public.prova_encerrar, public.prova_liberar to authenticated;

-- NOTIFICAÇÕES NO CELULAR (Web Push, sem serviço pago). A função supabase/functions/push
-- cria as chaves sozinha na primeira vez e guarda aqui, onde a API não alcança.
alter table public.config_privada add column if not exists push_publica text;
alter table public.config_privada add column if not exists push_privada jsonb;

create table if not exists public.push_inscricoes (
  endpoint text primary key,
  aluno_id uuid not null references public.perfis on delete cascade,
  p256dh text not null,
  auth text not null,
  criado_em timestamptz not null default now()
);
create index if not exists push_inscricoes_aluno_idx on public.push_inscricoes (aluno_id);
alter table public.push_inscricoes enable row level security; -- sem regra: só pelas funções abaixo
revoke all on public.push_inscricoes from anon, authenticated;

-- Liga este aparelho à conta de quem está usando (se era de outra conta, muda de dono)
create or replace function public.push_ligar(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.meu_perfil_aprovado() then raise exception 'Seu cadastro ainda não foi aprovado.'; end if;
  -- só os serviços de notificação dos navegadores (Chrome, Firefox, Safari e Edge)
  if length(p_endpoint) > 1000 or p_endpoint !~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then
    raise exception 'Este navegador não é aceito para notificações.';
  end if;
  if p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$' or p_auth !~ '^[A-Za-z0-9_-]{16,40}$' then raise exception 'Dados do navegador inválidos.'; end if;
  insert into public.push_inscricoes (endpoint, aluno_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set aluno_id = excluded.aluno_id, p256dh = excluded.p256dh, auth = excluded.auth, criado_em = now();
  -- no máximo 5 aparelhos por conta
  delete from public.push_inscricoes where aluno_id = auth.uid() and endpoint not in
    (select endpoint from public.push_inscricoes where aluno_id = auth.uid() order by criado_em desc limit 5);
end $$;

create or replace function public.push_desligar(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_inscricoes where endpoint = p_endpoint and aluno_id = auth.uid();
$$;

-- Usada pela função push para saber quem pediu o teste
create or replace function public.push_quem_sou() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.perfis where id = (select auth.uid()) and aprovado;
$$;

revoke execute on function public.push_ligar, public.push_desligar, public.push_quem_sou from public, anon;
grant execute on function public.push_ligar, public.push_desligar, public.push_quem_sou to authenticated;

grant usage on schema public to service_role;
grant select on public.perfis, public.atividades, public.notificacoes to service_role;
grant select, delete on public.push_inscricoes to service_role;
grant select, insert, update on public.config_privada to service_role;

-- A prova só é respondida pelas funções acima
create or replace function public.responder_atividade(p_atividade bigint, p_respostas jsonb default '[]', p_texto text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.atividades; g jsonb; n int; v_pts numeric; v_soma numeric := 0; v_valem int := 0; v_det jsonb := '[]';
  v_nota numeric; v_moedas int; e public.entregas; ant public.entregas; v_ganho int;
begin
  if not public.meu_perfil_aprovado() then raise exception 'Seu cadastro ainda não foi aprovado.'; end if;
  select * into a from public.atividades where id = p_atividade and publicada
    and (turma is null or turma = public.minha_turma());
  if not found then raise exception 'Atividade não encontrada.'; end if;
  if a.prazo is not null and current_date > a.prazo then raise exception 'O prazo desta atividade terminou.'; end if;
  if a.tipo in ('relampago','prova') then raise exception 'Esta atividade tem um modo próprio de responder.'; end if;
  select * into ant from public.entregas where atividade_id = a.id and aluno_id = auth.uid() for update;
  if found then
    if a.tipo <> 'quiz' or not a.refazer then raise exception 'Você já respondeu esta atividade.'; end if;
    if ant.tentativas >= 3 then raise exception 'Você já usou as 3 tentativas desta atividade.'; end if;
  end if;

  if a.tipo = 'quiz' then
    select respostas into g from public.gabaritos where atividade_id = a.id;
    n := jsonb_array_length(a.questoes);
    for i in 0..n-1 loop
      v_pts := public.pontuar_questao(a.questoes->i->>'tipo', g->i, p_respostas->i);
      v_det := v_det || coalesce(to_jsonb(v_pts), 'null'::jsonb);
      if v_pts is not null then v_soma := v_soma + v_pts; v_valem := v_valem + 1; end if;
    end loop;
    v_nota := case when v_valem > 0 then round(10.0 * v_soma / v_valem, 1) else 10 end;
    v_moedas := case when v_valem > 0 then round(a.moedas::numeric * v_soma / v_valem) else a.moedas end;
    if ant.id is null then
      insert into public.entregas (atividade_id, aluno_id, respostas, detalhe, acertos, nota, moedas, status, corrigido_em)
        values (a.id, auth.uid(), p_respostas, v_det, round(v_soma, 2), v_nota, v_moedas, 'corrigida', now())
        returning * into e;
      v_ganho := v_moedas;
    elsif v_nota > coalesce(ant.nota, 0) then
      update public.entregas set respostas = p_respostas, detalhe = v_det, acertos = round(v_soma, 2), nota = v_nota,
        moedas = greatest(ant.moedas, v_moedas), tentativas = ant.tentativas + 1, corrigido_em = now()
        where id = ant.id returning * into e;
      v_ganho := greatest(v_moedas - ant.moedas, 0);
    else
      update public.entregas set tentativas = ant.tentativas + 1 where id = ant.id returning * into e;
      v_ganho := 0;
    end if;
    if v_ganho > 0 then
      insert into public.moedas (aluno_id, valor, motivo)
        values (auth.uid(), v_ganho, case when ant.id is null then 'Atividade: ' else 'Refez a atividade: ' end || a.titulo);
    end if;
    return jsonb_build_object('status', 'corrigida', 'nota', v_nota, 'melhor', e.nota, 'ganhou', v_ganho,
      'tentativas', e.tentativas, 'subiu', ant.id is null or v_nota > coalesce(ant.nota, 0));
  else
    if coalesce(trim(p_texto),'') = '' then raise exception 'Escreva sua resposta.'; end if;
    insert into public.entregas (atividade_id, aluno_id, texto, status)
      values (a.id, auth.uid(), p_texto, 'enviada') returning * into e;
    return jsonb_build_object('status', 'enviada');
  end if;
end $$;
