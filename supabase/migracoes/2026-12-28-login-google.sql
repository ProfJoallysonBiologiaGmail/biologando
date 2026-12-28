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
