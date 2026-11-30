-- 80 · Máximo de alunos por aula vale para as turmas que já existem.
--
-- Antes, a grade lançada no cadastro do estúdio usava o padrão (8) e, ao baixar o máximo em
-- Ajustes (ex.: para 5), as turmas antigas continuavam com 8 vagas na agenda. Agora, ao baixar o
-- máximo, as turmas acima dele passam a ter o máximo. Ao subir, nada muda (turma menor é escolha).
-- E já corrige as turmas de hoje que estão acima do máximo do estúdio.

begin;

create or replace function public.ajustar_vagas_ao_maximo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.max_alunos_turma < old.max_alunos_turma then
    update public.turmas set vagas = new.max_alunos_turma
     where estudio_id = new.id and tipo = 'turma' and vagas > new.max_alunos_turma;
  end if;
  return null;
end
$$;
revoke all on function public.ajustar_vagas_ao_maximo() from public, anon, authenticated;

drop trigger if exists ajustar_vagas_ao_maximo on public.estudios;
create trigger ajustar_vagas_ao_maximo after update of max_alunos_turma on public.estudios
  for each row execute function public.ajustar_vagas_ao_maximo();

update public.turmas t set vagas = e.max_alunos_turma
  from public.estudios e
 where e.id = t.estudio_id and t.tipo = 'turma' and t.vagas > e.max_alunos_turma;

commit;
