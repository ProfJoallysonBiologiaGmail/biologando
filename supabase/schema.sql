-- Biologando: esquema do banco (Supabase / Postgres)
create extension if not exists pgcrypto with schema extensions;

-- Configurações gerais (linha única)
create table public.config (
  id int primary key default 1 check (id = 1),
  escola text default 'Joallyson Biologia',
  ano_letivo int default 2026,
  bimestre_atual int default 1 check (bimestre_atual between 1 and 4),
  moedas_por_conversao int default 100,
  pontos_por_conversao numeric(5,2) default 2,
  turmas text[] default array['1º Ano A','2º Ano A','3º Ano A'],
  login_professor text default 'prof.joallyson',
  notas_calculo text not null default 'media' check (notas_calculo in ('media','soma')) -- média do bimestre: média ou soma das notas
);
insert into public.config (id) values (1);

create table public.perfis (
  id uuid primary key references auth.users on delete cascade,
  login text unique not null,
  nome text not null,
  turma text,
  avatar text default '🧬',
  avatar_cfg jsonb check (avatar_cfg is null or (jsonb_typeof(avatar_cfg) = 'object' and pg_column_size(avatar_cfg) < 1500)), -- avatar desenhado
  monitor boolean not null default false,
  papel text not null default 'aluno' check (papel in ('aluno','professor')),
  aprovado boolean not null default false,
  criado_em timestamptz default now()
);

create table public.atividades (
  id bigint generated always as identity primary key,
  titulo text not null,
  descricao text,
  texto text,                       -- texto de apoio (pode ser ouvido pela voz do navegador)
  vocabulario jsonb not null default '[]', -- [{termo, significado}]
  link text,
  bimestre int not null check (bimestre between 1 and 4),
  turma text,                       -- null = todas as turmas
  prazo date,
  moedas int not null default 10,
  tipo text not null default 'quiz' check (tipo in ('quiz','aberta','relampago')),
  questoes jsonb not null default '[]', -- [{enunciado, opcoes:[...]}] (vazio no quiz relâmpago)
  total_questoes int not null default 0,
  tempo_leitura int not null default 3 check (tempo_leitura between 1 and 30),
  tempo_resposta int not null default 5 check (tempo_resposta between 2 and 60),
  publicada boolean not null default true,
  refazer boolean not null default true,  -- aluno pode refazer (até 3 tentativas, vale a melhor nota)
  criado_em timestamptz default now()
);

create table public.gabaritos (
  atividade_id bigint primary key references public.atividades on delete cascade,
  respostas jsonb not null default '[]'  -- uma chave por questão (índice, true/false, textos aceitos, ordem, pares)
);

-- Questões do quiz relâmpago ficam escondidas dos alunos (servidas uma a uma)
create table public.relampago_questoes (
  atividade_id bigint primary key references public.atividades on delete cascade,
  questoes jsonb not null default '[]'
);

create table public.entregas (
  id bigint generated always as identity primary key,
  atividade_id bigint not null references public.atividades on delete cascade,
  aluno_id uuid not null references public.perfis on delete cascade,
  respostas jsonb,
  texto text,
  acertos numeric(6,2),
  detalhe jsonb,                    -- pontos de 0 a 1 por questão (null = não vale nota)
  nota numeric(4,2),
  moedas int default 0,
  status text not null default 'enviada' check (status in ('enviada','corrigida','em_andamento')),
  questao_atual int,
  servida_em timestamptz,
  comentario text,
  tentativas int not null default 1,
  criado_em timestamptz default now(),
  corrigido_em timestamptz,
  unique (atividade_id, aluno_id)
);

create table public.moedas (
  id bigint generated always as identity primary key,
  aluno_id uuid not null references public.perfis on delete cascade,
  valor int not null,
  motivo text,
  criado_em timestamptz default now()
);

create table public.vistos (
  id bigint generated always as identity primary key,
  aluno_id uuid not null references public.perfis on delete cascade,
  ano int not null,
  bimestre int not null check (bimestre between 1 and 4),
  quantidade int not null default 1,
  obs text,
  criado_em timestamptz default now()
);

create table public.pontos_extras (
  id bigint generated always as identity primary key,
  aluno_id uuid not null references public.perfis on delete cascade,
  bimestre int not null check (bimestre between 1 and 4),
  valor numeric(5,2) not null,
  motivo text,
  troca boolean not null default false, -- veio da troca de sinapses
  criado_em timestamptz default now()
);

create table public.notas (
  id bigint generated always as identity primary key,
  aluno_id uuid not null references public.perfis on delete cascade,
  bimestre int not null check (bimestre between 1 and 4),
  descricao text not null,
  valor numeric(5,2) not null,
  valor_max numeric(5,2) not null default 10,
  criado_em timestamptz default now(),
  unique (aluno_id, bimestre, descricao)
);

create table public.perguntas (
  id bigint generated always as identity primary key,
  aluno_id uuid not null references public.perfis on delete cascade default auth.uid(),
  destino uuid references public.perfis on delete set null, -- null = professor; senão, o monitor escolhido
  texto text not null check (length(texto) between 3 and 2000),
  resposta text,
  respondida_por uuid references public.perfis on delete set null,
  respondida_em timestamptz,
  criado_em timestamptz default now()
);

create table public.notificacoes (
  id bigint generated always as identity primary key,
  titulo text not null,
  mensagem text,
  tipo text not null default 'recado' check (tipo in ('atividade','prova','seminario','recado')),
  data_evento date,            -- dia da prova, entrega etc.
  destino_turma text,          -- null = todas
  aluno_id uuid references public.perfis on delete cascade, -- se preenchido, só para esse aluno
  criado_em timestamptz default now()
);

create table public.notificacoes_lidas (
  notificacao_id bigint references public.notificacoes on delete cascade,
  aluno_id uuid references public.perfis on delete cascade default auth.uid(),
  primary key (notificacao_id, aluno_id)
);

create index on public.entregas (aluno_id);
create index on public.moedas (aluno_id);
create index on public.vistos (aluno_id);
create index on public.pontos_extras (aluno_id);
create index on public.notas (aluno_id);
create index on public.perguntas (aluno_id);
create index on public.perguntas (destino);
create index on public.notificacoes (aluno_id);
create index on public.notificacoes_lidas (aluno_id);

-- Funções auxiliares ---------------------------------------------------------
create or replace function public.is_professor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis where id = (select auth.uid()) and papel = 'professor');
$$;

create or replace function public.meu_perfil_aprovado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis where id = (select auth.uid()) and aprovado);
$$;

create or replace function public.minha_turma() returns text
language sql stable security definer set search_path = '' as $$
  select turma from public.perfis where id = (select auth.uid());
$$;

create or replace function public.sou_monitor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis where id = (select auth.uid()) and monitor and aprovado);
$$;

-- O destino é um monitor da turma de quem pergunta?
create or replace function public.monitor_da_minha_turma(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis m where m.id = p and m.monitor and m.aprovado
    and m.id <> (select auth.uid()) and m.turma = public.minha_turma());
$$;

-- Cria o perfil quando alguém se cadastra
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_login text := lower(coalesce(new.raw_user_meta_data->>'login', split_part(new.email,'@',1)));
  v_prof boolean;
begin
  v_prof := v_login = (select login_professor from public.config where id = 1)
            and not exists (select 1 from public.perfis where papel = 'professor');
  insert into public.perfis (id, login, nome, turma, avatar, papel, aprovado)
  values (new.id, v_login,
          coalesce(nullif(trim(new.raw_user_meta_data->>'nome'),''), v_login),
          case when v_prof then null else new.raw_user_meta_data->>'turma' end,
          coalesce(new.raw_user_meta_data->>'avatar','🧬'),
          case when v_prof then 'professor' else 'aluno' end,
          v_prof);
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Aluno só pode mudar nome e avatar do próprio perfil
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_professor() then
    new.papel := old.papel; new.aprovado := old.aprovado;
    new.turma := old.turma; new.login := old.login; new.monitor := old.monitor;
  end if;
  return new;
end $$;
create trigger proteger_perfil before update on public.perfis
  for each row execute function public.proteger_perfil();

-- Normaliza texto para comparar respostas (sem acentos, minúsculas, sem pontuação)
create or replace function public.normalizar(t text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(regexp_replace(lower(translate(coalesce(t,''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')),
    '[^a-z0-9]+', ' ', 'g'), '\s+', ' ', 'g'));
$$;

-- Pontos (0 a 1) de uma questão; null quando a questão não vale nota
create or replace function public.pontuar_questao(p_tipo text, p_chave jsonb, p_resp jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare n int; ok int := 0;
begin
  if p_resp is null or p_resp = 'null'::jsonb then
    return 0;
  end if;
  case coalesce(p_tipo, 'escolha')
  when 'escolha' then
    return case when jsonb_typeof(p_resp) = 'number' and p_resp = p_chave then 1 else 0 end;
  when 'vf' then
    return case when jsonb_typeof(p_resp) = 'boolean' and p_resp = p_chave then 1 else 0 end;
  when 'curta' then
    return case when exists (select 1 from jsonb_array_elements_text(p_chave) k
      where public.normalizar(k) = public.normalizar(p_resp #>> '{}') and public.normalizar(k) <> '') then 1 else 0 end;
  when 'ordenar' then
    if jsonb_typeof(p_resp) <> 'array' then return 0; end if;
    return case when public.normalizar((select string_agg(x, ' ' order by o) from jsonb_array_elements_text(p_resp) with ordinality t(x,o)))
                   = public.normalizar((select string_agg(x, ' ' order by o) from jsonb_array_elements_text(p_chave) with ordinality t(x,o)))
                then 1 else 0 end;
  when 'ligar' then
    if jsonb_typeof(p_resp) <> 'array' then return 0; end if;
    n := jsonb_array_length(p_chave);
    if n = 0 then return 0; end if;
    for i in 0..n-1 loop
      if public.normalizar(p_resp->>i) = public.normalizar(p_chave->>i) then ok := ok + 1; end if;
    end loop;
    return round(ok::numeric / n, 4);
  when 'falar' then
    -- certo se o que o aluno falou (ou digitou, sem microfone) contém uma das respostas aceitas
    if jsonb_typeof(p_resp) <> 'object' then return 0; end if;
    return case when exists (
      select 1 from jsonb_array_elements_text(p_chave) k,
        (select ' ' || public.normalizar(x) || ' ' as dito from (
           select p_resp->>'ouvido' as x union all select p_resp->>'digitado'
           union all select jsonb_array_elements_text(coalesce(p_resp->'alternativas','[]'))) t) f
      where public.normalizar(k) <> '' and f.dito like '% ' || public.normalizar(k) || ' %') then 1 else 0 end;
  else
    return 0;
  end case;
end $$;

-- Aluno responde atividade (quiz é corrigido automaticamente).
-- No quiz com "refazer", o aluno tem até 3 tentativas e fica a melhor nota; só ganha sinapses se a nota subir.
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
  if a.prazo is not null and (now() at time zone 'America/Sao_Paulo')::date > a.prazo then raise exception 'O prazo desta atividade terminou.'; end if;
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

-- Quiz relâmpago: o servidor entrega uma questão por vez e controla o tempo
create or replace function public.relampago_finalizar(e public.entregas, a public.atividades) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g jsonb; v_acertos int := 0; v_total int; v_nota numeric; v_moedas int; v_det jsonb := '[]'; v_ok boolean;
begin
  select respostas into g from public.gabaritos where atividade_id = a.id;
  v_total := jsonb_array_length(coalesce(g,'[]'));
  for i in 0..v_total-1 loop
    v_ok := e.respostas->i is not null and e.respostas->i <> 'null'::jsonb and e.respostas->i = g->i;
    if v_ok then v_acertos := v_acertos + 1; end if;
    v_det := v_det || to_jsonb(case when v_ok then 1 else 0 end);
  end loop;
  v_nota := case when v_total > 0 then round(10.0 * v_acertos / v_total, 1) else 0 end;
  v_moedas := case when v_total > 0 then round(a.moedas::numeric * v_acertos / v_total) else 0 end;
  update public.entregas set acertos = v_acertos, detalhe = v_det, nota = v_nota, moedas = v_moedas, status = 'corrigida',
    corrigido_em = now(), servida_em = null where id = e.id;
  if v_moedas > 0 then
    insert into public.moedas (aluno_id, valor, motivo) values (e.aluno_id, v_moedas, 'Quiz relâmpago: ' || a.titulo);
  end if;
  return jsonb_build_object('fim', true, 'acertos', v_acertos, 'total', v_total, 'nota', v_nota, 'moedas', v_moedas);
end $$;

create or replace function public.relampago_proxima(p_atividade bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.atividades; e public.entregas; qs jsonb; idx int;
begin
  if not public.meu_perfil_aprovado() then raise exception 'Seu cadastro ainda não foi aprovado.'; end if;
  select * into a from public.atividades where id = p_atividade and publicada and tipo = 'relampago'
    and (turma is null or turma = public.minha_turma());
  if not found then raise exception 'Atividade não encontrada.'; end if;
  select * into e from public.entregas where atividade_id = a.id and aluno_id = auth.uid() for update;
  if found and e.status = 'corrigida' then
    return jsonb_build_object('fim', true, 'acertos', e.acertos, 'total', a.total_questoes, 'nota', e.nota, 'moedas', e.moedas);
  end if;
  if not found then
    if a.prazo is not null and (now() at time zone 'America/Sao_Paulo')::date > a.prazo then raise exception 'O prazo desta atividade terminou.'; end if;
    insert into public.entregas (atividade_id, aluno_id, respostas, status, questao_atual)
      values (a.id, auth.uid(), '[]', 'em_andamento', -1) returning * into e;
  end if;
  -- questão servida e não respondida (tempo esgotado ou saiu da tela) conta como erro
  if e.questao_atual >= 0 and jsonb_array_length(e.respostas) <= e.questao_atual then
    e.respostas := e.respostas || 'null'::jsonb;
  end if;
  select questoes into qs from public.relampago_questoes where atividade_id = a.id;
  idx := e.questao_atual + 1;
  if idx >= jsonb_array_length(coalesce(qs,'[]')) then
    update public.entregas set respostas = e.respostas where id = e.id;
    e.questao_atual := idx;
    return public.relampago_finalizar(e, a);
  end if;
  update public.entregas set respostas = e.respostas, questao_atual = idx, servida_em = clock_timestamp() where id = e.id;
  return jsonb_build_object('fim', false, 'indice', idx, 'total', jsonb_array_length(qs),
    'enunciado', qs->idx->>'enunciado', 'opcoes', qs->idx->'opcoes',
    'tempo_leitura', a.tempo_leitura, 'tempo_resposta', a.tempo_resposta);
end $$;

create or replace function public.relampago_responder(p_atividade bigint, p_indice int, p_resposta int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.atividades; e public.entregas; g jsonb; ok boolean; v_resp jsonb;
begin
  select * into a from public.atividades where id = p_atividade and tipo = 'relampago';
  if not found then raise exception 'Atividade não encontrada.'; end if;
  select * into e from public.entregas where atividade_id = a.id and aluno_id = auth.uid() for update;
  if not found or e.status <> 'em_andamento' or e.questao_atual <> p_indice
     or jsonb_array_length(e.respostas) > p_indice then
    return jsonb_build_object('aceita', false, 'motivo', 'Questão já encerrada.');
  end if;
  -- tolerância de 2 s para a internet
  ok := clock_timestamp() <= e.servida_em + make_interval(secs => a.tempo_leitura + a.tempo_resposta + 2);
  v_resp := case when ok and p_resposta is not null then to_jsonb(p_resposta) else 'null'::jsonb end;
  update public.entregas set respostas = respostas || v_resp where id = e.id;
  select respostas into g from public.gabaritos where atividade_id = a.id;
  return jsonb_build_object('aceita', ok, 'acertou', ok and to_jsonb(p_resposta) = g->p_indice);
end $$;

-- Professor corrige atividade aberta
create or replace function public.corrigir_entrega(p_entrega bigint, p_nota numeric, p_moedas int, p_comentario text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare e public.entregas; t text;
begin
  if not public.is_professor() then raise exception 'Apenas o professor.'; end if;
  select * into e from public.entregas where id = p_entrega;
  if not found then raise exception 'Entrega não encontrada.'; end if;
  select titulo into t from public.atividades where id = e.atividade_id;
  -- desfaz moedas de uma correção anterior
  if e.status = 'corrigida' and coalesce(e.moedas,0) <> 0 then
    insert into public.moedas (aluno_id, valor, motivo) values (e.aluno_id, -e.moedas, 'Ajuste de correção: ' || t);
  end if;
  update public.entregas set nota = p_nota, moedas = coalesce(p_moedas,0), comentario = p_comentario,
    status = 'corrigida', corrigido_em = now() where id = p_entrega;
  if coalesce(p_moedas,0) <> 0 then
    insert into public.moedas (aluno_id, valor, motivo) values (e.aluno_id, p_moedas, 'Atividade: ' || t);
  end if;
end $$;

-- Aluno converte moedas em pontos extras
create or replace function public.converter_moedas() returns numeric
language plpgsql security definer set search_path = '' as $$
declare c public.config; saldo int; pacotes int; pts numeric;
begin
  if not public.meu_perfil_aprovado() then raise exception 'Cadastro não aprovado.'; end if;
  select * into c from public.config where id = 1;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select coalesce(sum(valor),0) into saldo from public.moedas where aluno_id = auth.uid();
  pacotes := saldo / c.moedas_por_conversao;
  if pacotes < 1 then raise exception 'Você ainda não tem sinapses suficientes.'; end if;
  pts := pacotes * c.pontos_por_conversao;
  insert into public.moedas (aluno_id, valor, motivo)
    values (auth.uid(), -pacotes * c.moedas_por_conversao, 'Troca por ' || pts || ' ponto(s) extra(s)');
  insert into public.pontos_extras (aluno_id, bimestre, valor, motivo, troca)
    values (auth.uid(), c.bimestre_atual, pts, 'Troca de ' || pacotes * c.moedas_por_conversao || ' sinapses', true);
  return pts;
end $$;

-- Professor ou monitor responde uma pergunta
create or replace function public.responder_pergunta(p_pergunta bigint, p_resposta text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.perguntas;
begin
  if coalesce(trim(p_resposta),'') = '' then raise exception 'Escreva a resposta.'; end if;
  select * into p from public.perguntas where id = p_pergunta for update;
  if not found then raise exception 'Pergunta não encontrada.'; end if;
  if not (public.is_professor() or (p.destino = auth.uid() and public.sou_monitor())) then
    raise exception 'Só o professor ou o monitor escolhido podem responder.';
  end if;
  update public.perguntas set resposta = left(trim(p_resposta), 2000), respondida_em = now(), respondida_por = auth.uid()
    where id = p_pergunta;
end $$;

-- Professor redefine a senha de um aluno
create or replace function public.redefinir_senha_aluno(p_aluno uuid, p_senha text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_professor() then raise exception 'Apenas o professor.'; end if;
  if length(p_senha) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')), updated_at = now()
    where id = p_aluno and id in (select id from public.perfis where papel = 'aluno');
end $$;

revoke execute on function public.responder_atividade, public.corrigir_entrega, public.converter_moedas,
  public.redefinir_senha_aluno, public.criar_perfil, public.proteger_perfil, public.relampago_finalizar,
  public.relampago_proxima, public.relampago_responder, public.responder_pergunta from public, anon;
revoke execute on function public.relampago_finalizar from authenticated;
grant execute on function public.responder_atividade, public.corrigir_entrega, public.converter_moedas,
  public.redefinir_senha_aluno, public.relampago_proxima, public.relampago_responder, public.responder_pergunta to authenticated;

-- RLS ------------------------------------------------------------------------
alter table public.config enable row level security;
alter table public.perfis enable row level security;
alter table public.atividades enable row level security;
alter table public.gabaritos enable row level security;
alter table public.relampago_questoes enable row level security;
alter table public.entregas enable row level security;
alter table public.moedas enable row level security;
alter table public.vistos enable row level security;
alter table public.pontos_extras enable row level security;
alter table public.notas enable row level security;
alter table public.perguntas enable row level security;
alter table public.notificacoes enable row level security;
alter table public.notificacoes_lidas enable row level security;

create policy "config: ler" on public.config for select using (true);
create policy "config: professor altera" on public.config for update to authenticated using ((select public.is_professor()));

-- Cada um vê o próprio perfil; o professor vê todos; o aluno vê os monitores da turma; o monitor vê os colegas da turma.
create policy "perfis: ler" on public.perfis for select to authenticated
  using (id = (select auth.uid()) or (select public.is_professor()) or
    ((select public.meu_perfil_aprovado()) and aprovado and turma = (select public.minha_turma())
      and (monitor or (select public.sou_monitor()))));
create policy "perfis: alterar" on public.perfis for update to authenticated
  using (id = (select auth.uid()) or (select public.is_professor()));
create policy "perfis: professor exclui" on public.perfis for delete to authenticated
  using ((select public.is_professor()) and papel = 'aluno');

create policy "atividades: ler" on public.atividades for select to authenticated
  using ((select public.is_professor()) or
         (publicada and (select public.meu_perfil_aprovado()) and (turma is null or turma = (select public.minha_turma()))));
create policy "atividades: professor" on public.atividades for all to authenticated
  using ((select public.is_professor())) with check ((select public.is_professor()));

create policy "relampago: professor" on public.relampago_questoes for all to authenticated
  using ((select public.is_professor())) with check ((select public.is_professor()));

create policy "gabaritos: professor" on public.gabaritos for all to authenticated
  using ((select public.is_professor())) with check ((select public.is_professor()));

-- Tabelas do aluno: aluno lê as suas, professor faz tudo
do $$
declare t text;
begin
  foreach t in array array['entregas','moedas','vistos','pontos_extras','notas'] loop
    execute format('create policy "%1$s: ler" on public.%1$I for select to authenticated
      using (aluno_id = (select auth.uid()) or (select public.is_professor()))', t);
    execute format('create policy "%1$s: professor insere" on public.%1$I for insert to authenticated
      with check ((select public.is_professor()))', t);
    execute format('create policy "%1$s: professor altera" on public.%1$I for update to authenticated
      using ((select public.is_professor()))', t);
    execute format('create policy "%1$s: professor exclui" on public.%1$I for delete to authenticated
      using ((select public.is_professor()))', t);
  end loop;
end $$;

create policy "perguntas: ler" on public.perguntas for select to authenticated
  using (aluno_id = (select auth.uid()) or (select public.is_professor())
    or (destino = (select auth.uid()) and (select public.sou_monitor())));
create policy "perguntas: aluno envia" on public.perguntas for insert to authenticated
  with check (aluno_id = (select auth.uid()) and resposta is null and respondida_por is null and (select public.meu_perfil_aprovado())
    and (destino is null or public.monitor_da_minha_turma(destino)));
create policy "perguntas: professor responde" on public.perguntas for update to authenticated
  using ((select public.is_professor()));
create policy "perguntas: excluir" on public.perguntas for delete to authenticated
  using ((select public.is_professor()));

create policy "notificacoes: ler" on public.notificacoes for select to authenticated
  using ((select public.is_professor()) or ((select public.meu_perfil_aprovado()) and (
    aluno_id = (select auth.uid()) or
    (aluno_id is null and (destino_turma is null or destino_turma = (select public.minha_turma()))))));
create policy "notificacoes: professor" on public.notificacoes for all to authenticated
  using ((select public.is_professor())) with check ((select public.is_professor()));

create policy "lidas: ler" on public.notificacoes_lidas for select to authenticated
  using (aluno_id = (select auth.uid()));
create policy "lidas: marcar" on public.notificacoes_lidas for insert to authenticated
  with check (aluno_id = (select auth.uid()));

-- Acesso da API às tabelas (projetos novos do Supabase não liberam sozinhos).
-- Quem pode ver ou mudar cada linha continua sendo decidido pelas regras (RLS) acima.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select on public.config to anon;


-- ===== Login com o Google (28/12/2026) =====
-- Login com o Google para todos.
-- O professor é reconhecido pelo e-mail do Google, guardado numa tabela que
-- ninguém lê pela API (RLS ligado e nenhuma regra de acesso).
-- O aluno que entra com o Google digita nome, usuário e turma na primeira vez.
create table if not exists public.config_privada (
  id int primary key default 1 check (id = 1),
  email_professor text
);
alter table public.config_privada enable row level security;
revoke all on public.config_privada from anon, authenticated;
-- Depois de aplicar, grave o e-mail do professor pelo SQL Editor:
-- insert into public.config_privada (id, email_professor) values (1, 'email@exemplo.com')
--   on conflict (id) do update set email_professor = excluded.email_professor;

-- Cria o perfil quando alguém se cadastra.
--  * Google com o e-mail do professor: vira o professor.
--  * Google de outra pessoa: ainda sem perfil; ela completa o cadastro no site.
--  * Usuário e senha: aluno.
create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_google boolean := coalesce(new.raw_app_meta_data->>'provider', '') = 'google';
  v_login text;
begin
  if v_google then
    if lower(new.email) = (select lower(email_professor) from public.config_privada where id = 1)
       and not exists (select 1 from public.perfis where papel = 'professor') then
      v_login := (select login_professor from public.config where id = 1);
      insert into public.perfis (id, login, nome, turma, avatar, papel, aprovado)
      values (new.id, v_login,
              coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),
                       nullif(trim(new.raw_user_meta_data->>'name'),''), v_login),
              null, '🔬', 'professor', true);
    end if;
    return new;
  end if;

  v_login := lower(coalesce(new.raw_user_meta_data->>'login', split_part(new.email,'@',1)));
  if v_login = lower((select login_professor from public.config where id = 1)) then
    raise exception 'Esse usuário é reservado.';
  end if;
  insert into public.perfis (id, login, nome, turma, avatar, papel, aprovado)
  values (new.id, v_login,
          coalesce(nullif(trim(new.raw_user_meta_data->>'nome'),''), v_login),
          new.raw_user_meta_data->>'turma',
          coalesce(new.raw_user_meta_data->>'avatar','🧬'),
          'aluno', false);
  return new;
end $$;

-- O aluno que entrou com o Google completa o cadastro (uma vez só).
create or replace function public.completar_cadastro(p_nome text, p_login text, p_turma text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_login text := lower(trim(p_login));
  v_nome text := trim(p_nome);
begin
  if (select auth.uid()) is null then raise exception 'Entre primeiro.'; end if;
  if exists (select 1 from public.perfis where id = (select auth.uid())) then
    raise exception 'Seu cadastro já está completo.';
  end if;
  if v_login !~ '^[a-z0-9._-]{3,30}$' then
    raise exception 'O usuário deve ter de 3 a 30 letras, números, ponto, traço ou sublinhado, sem espaços.';
  end if;
  if v_login = lower((select login_professor from public.config where id = 1)) then
    raise exception 'Esse usuário é reservado.';
  end if;
  if exists (select 1 from public.perfis where login = v_login) then
    raise exception 'Esse usuário já existe. Escolha outro.';
  end if;
  if length(v_nome) < 3 or length(v_nome) > 80 then raise exception 'Digite o seu nome completo.'; end if;
  if p_turma is null or not exists (select 1 from public.config c where c.id = 1 and p_turma = any (c.turmas)) then
    raise exception 'Escolha a sua turma.';
  end if;
  insert into public.perfis (id, login, nome, turma, avatar, papel, aprovado)
  values ((select auth.uid()), v_login, v_nome, p_turma, '🧬', 'aluno', false);
end $$;
revoke execute on function public.completar_cadastro from public, anon;
grant execute on function public.completar_cadastro to authenticated;

update public.config set login_professor = 'Prof. Joallyson' where id = 1;

-- ===== Lista de alunos (28/12/2026) =====
-- Lista de alunos cadastrada pelo professor (nome, escola, turma).
-- O aluno entra com o Google, escolhe escola, turma e o próprio nome, e a conta
-- fica ligada a esse nome. Os nomes nunca vão para o repositório: ficam só no banco.
create table if not exists public.alunos_lista (
  id bigint generated always as identity primary key,
  nome text not null check (length(trim(nome)) between 2 and 80),
  escola text not null check (length(trim(escola)) between 1 and 60),
  turma text not null check (length(trim(turma)) between 1 and 40),
  perfil_id uuid unique references public.perfis on delete set null,
  vinculado_em timestamptz,
  criado_em timestamptz default now(),
  unique (escola, turma, nome)
);
alter table public.alunos_lista enable row level security;
-- Só o professor lê e mexe na lista direto. O aluno usa as funções abaixo.
drop policy if exists "lista: professor" on public.alunos_lista;
create policy "lista: professor" on public.alunos_lista for all to authenticated
  using ((select public.is_professor())) with check ((select public.is_professor()));
revoke all on public.alunos_lista from anon;
grant select, insert, update, delete on public.alunos_lista to authenticated;

-- A turma do perfil junta escola e turma ("OGB · 1º Ano A"), para atividades,
-- avisos e notas continuarem separados por turma.
create or replace function public.rotulo_turma(p_escola text, p_turma text)
returns text language sql immutable set search_path = '' as $$
  select trim(p_escola) || ' · ' || trim(p_turma)
$$;

-- Quem pode escolher: entrou com o Google e ainda não tem perfil.
create or replace function public.pode_escolher_nome() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
     and coalesce((select auth.jwt()->'app_metadata'->>'provider'), '') = 'google'
     and not exists (select 1 from public.perfis where id = (select auth.uid()))
$$;

-- Passo 1: escolas
create or replace function public.lista_escolas() returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pode_escolher_nome() then return; end if;
  return query select distinct l.escola from public.alunos_lista l
    where l.perfil_id is null order by 1;
end $$;

-- Passo 2: turmas da escola
create or replace function public.lista_turmas(p_escola text) returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pode_escolher_nome() then return; end if;
  return query select distinct l.turma from public.alunos_lista l
    where l.escola = p_escola and l.perfil_id is null order by 1;
end $$;

-- Passo 3: nomes ainda livres da turma (só id e nome)
create or replace function public.lista_nomes(p_escola text, p_turma text)
returns table (id bigint, nome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pode_escolher_nome() then return; end if;
  return query select l.id, l.nome from public.alunos_lista l
    where l.escola = p_escola and l.turma = p_turma and l.perfil_id is null
    order by l.nome;
end $$;

-- Passo 4: confirmar. Cria o perfil (aguardando aprovação) e liga o nome.
create or replace function public.escolher_meu_nome(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.alunos_lista;
  v_uid uuid := (select auth.uid());
begin
  if not public.pode_escolher_nome() then
    raise exception 'Entre com o Google para escolher o seu nome.';
  end if;
  select * into v from public.alunos_lista where id = p_id for update;
  if not found then raise exception 'Nome não encontrado.'; end if;
  if v.perfil_id is not null then
    raise exception 'Esse nome já foi escolhido. Fale com o professor.';
  end if;
  insert into public.perfis (id, login, nome, turma, avatar, papel, aprovado)
  values (v_uid, 'aluno' || v.id, v.nome, public.rotulo_turma(v.escola, v.turma), '🧬', 'aluno', false);
  update public.alunos_lista set perfil_id = v_uid, vinculado_em = now() where id = p_id;
end $$;

-- Professor: importar a lista (linhas "nome;escola;turma"). Ignora repetidos.
-- Também cria as turmas que faltarem em Ajustes.
create or replace function public.importar_alunos(p_linhas jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb; n int := 0; v_rot text;
begin
  if not public.is_professor() then raise exception 'Só o professor pode importar.'; end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    insert into public.alunos_lista (nome, escola, turma)
    values (trim(r->>'nome'), trim(r->>'escola'), trim(r->>'turma'))
    on conflict (escola, turma, nome) do nothing;
    if found then n := n + 1; end if;
    v_rot := public.rotulo_turma(r->>'escola', r->>'turma');
    update public.config set turmas = array_append(turmas, v_rot)
      where id = 1 and not (v_rot = any (turmas));
  end loop;
  return n;
end $$;

-- Professor: desfazer uma escolha errada (apaga o perfil ligado ao nome).
create or replace function public.desfazer_escolha(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid;
begin
  if not public.is_professor() then raise exception 'Só o professor pode desfazer.'; end if;
  select perfil_id into v_perfil from public.alunos_lista where id = p_id;
  update public.alunos_lista set perfil_id = null, vinculado_em = null where id = p_id;
  if v_perfil is not null then delete from public.perfis where id = v_perfil and papel = 'aluno'; end if;
end $$;

revoke execute on function public.pode_escolher_nome, public.lista_escolas, public.lista_turmas,
  public.lista_nomes, public.escolher_meu_nome, public.importar_alunos, public.desfazer_escolha from public, anon;
grant execute on function public.lista_escolas, public.lista_turmas, public.lista_nomes,
  public.escolher_meu_nome, public.importar_alunos, public.desfazer_escolha to authenticated;

-- Aluno novo só entra pelo Google e pela lista: desliga o cadastro por usuário e
-- senha e o "completar cadastro" digitado.
create or replace function public.completar_cadastro(p_nome text, p_login text, p_turma text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'Entre com o Google e escolha o seu nome na lista.';
end $$;

create or replace function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_login text;
begin
  if coalesce(new.raw_app_meta_data->>'provider', '') = 'google' then
    if lower(new.email) = (select lower(email_professor) from public.config_privada where id = 1)
       and not exists (select 1 from public.perfis where papel = 'professor') then
      v_login := (select login_professor from public.config where id = 1);
      insert into public.perfis (id, login, nome, turma, avatar, papel, aprovado)
      values (new.id, v_login,
              coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),
                       nullif(trim(new.raw_user_meta_data->>'name'),''), v_login),
              null, '🔬', 'professor', true);
    end if;
    return new;  -- aluno do Google: escolhe o nome na lista depois
  end if;
  raise exception 'Use o botão Entrar com Google.';
end $$;

-- O nome do aluno vem da lista: só o professor muda nome e turma.
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_professor() then
    new.papel := old.papel; new.aprovado := old.aprovado;
    new.turma := old.turma; new.login := old.login; new.monitor := old.monitor;
    if old.papel = 'aluno' then new.nome := old.nome; end if;
  end if;
  return new;
end $$;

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
    if a.prazo is not null and (now() at time zone 'America/Sao_Paulo')::date > a.prazo then return public.prova_finalizar(e.id); end if;
    update public.entregas set saidas = saidas + 1 where id = e.id returning * into e;
    return public.prova_questao(e, a);
  end if;
  if a.prazo is not null and (now() at time zone 'America/Sao_Paulo')::date > a.prazo then raise exception 'O prazo desta prova terminou.'; end if;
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
  if a.prazo is not null and (now() at time zone 'America/Sao_Paulo')::date > a.prazo then raise exception 'O prazo desta atividade terminou.'; end if;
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
