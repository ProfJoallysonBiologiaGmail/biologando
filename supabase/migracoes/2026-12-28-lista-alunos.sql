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
