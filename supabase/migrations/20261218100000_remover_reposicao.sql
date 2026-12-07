-- ═══════════════════════════════════════════════════════════════════════════
-- P-Bell: remover uma reposição do aluno do estúdio.
--
-- Decisão 141 (07/12/2026): na ficha do aluno do estúdio, cada reposição para usar
-- ganha um "x". Só a coordenação remove; só reposição ainda não usada.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- A lista passa a trazer o id de cada reposição e se quem vê pode remover.
drop function if exists public.reposicoes_do_aluno_estudio(uuid);
create function public.reposicoes_do_aluno_estudio(p_estudio_aluno uuid)
returns table (id uuid, modalidade text, valido_ate date, pode_remover boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  ea public.estudio_alunos;
  v_coord boolean;
begin
  select * into ea from public.estudio_alunos where estudio_alunos.id = p_estudio_aluno;
  if not found then
    raise exception 'Aluno não encontrado.';
  end if;
  v_coord := public.coordena_estudio(ea.estudio_id);
  if not v_coord
     and not exists (select 1 from public.turma_alunos ta join public.turmas t on t.id = ta.turma_id
                      where ta.estudio_aluno_id = ea.id and t.professor_id = auth.uid())
     and not exists (select 1 from public.presencas p join public.aulas_turma a on a.id = p.aula_turma_id
                      where p.estudio_aluno_id = ea.id and a.professor_id = auth.uid()) then
    raise exception 'Só a coordenação e os professores do aluno veem as reposições dele.';
  end if;
  return query
  select r.id, r.modalidade, r.valido_ate, v_coord from public.estudio_reposicoes r
   where r.estudio_aluno_id = ea.id and r.usada_aula_id is null and r.valido_ate >= public.hoje_brasilia()
   order by r.valido_ate;
end
$$;

-- Remove uma reposição ainda não usada (só a coordenação do estúdio).
create or replace function public.remover_reposicao_estudio(p_reposicao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.estudio_reposicoes;
begin
  select * into r from public.estudio_reposicoes where id = p_reposicao;
  if not found then
    raise exception 'Reposição não encontrada.';
  end if;
  if not public.coordena_estudio(r.estudio_id) then
    raise exception 'Só a coordenação remove reposições.';
  end if;
  if r.usada_aula_id is not null then
    raise exception 'Esta reposição já foi usada numa aula.';
  end if;
  delete from public.estudio_reposicoes where id = r.id;
end
$$;

revoke all on function public.reposicoes_do_aluno_estudio(uuid)  from public, anon;
revoke all on function public.remover_reposicao_estudio(uuid)    from public, anon;
grant execute on function public.reposicoes_do_aluno_estudio(uuid) to authenticated;
grant execute on function public.remover_reposicao_estudio(uuid)   to authenticated;

commit;
