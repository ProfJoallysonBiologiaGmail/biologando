-- O prazo vale até meia-noite de Brasília. O banco usa UTC, e current_date virava às 21h.
-- Troca só a comparação do prazo nas funções que já existem; pode rodar de novo sem efeito.
do $mig$
declare f record;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('relampago_proxima', 'responder_atividade', 'prova_abrir')
      and p.prosrc like '%current_date > a.prazo%'
  loop
    execute replace(pg_get_functiondef(f.oid), 'current_date > a.prazo',
      '(now() at time zone ''America/Sao_Paulo'')::date > a.prazo');
  end loop;
end $mig$;
