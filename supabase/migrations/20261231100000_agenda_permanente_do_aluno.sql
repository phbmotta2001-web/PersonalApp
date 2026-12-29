-- Decisão 174: agenda permanente do estúdio para o aluno: os horários fixos de toda semana,
-- com as vagas de cada turma, sem nomes de alunos.
begin;

create or replace function public.horarios_fixos_aluno_estudio(p_estudio uuid)
returns table (turma_id uuid, dia_semana integer, inicio_min integer, duracao_min integer, modalidade text,
               professor text, vagas integer, livres integer, minha boolean, na_fila integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_al uuid := public.meu_aluno_no_estudio(p_estudio);
begin
  if v_al is null then
    return;
  end if;
  return query
  select t.id, t.dia_semana::integer, t.inicio_min::integer, t.duracao_min::integer, t.modalidade,
         split_part(btrim(pe.nome_completo), ' ', 1),
         t.vagas::integer, public.vagas_livres_turma(t.id, v_al),
         exists (select 1 from public.turma_alunos ta where ta.turma_id = t.id and ta.estudio_aluno_id = v_al),
         (select count(*)::integer from public.estudio_fila f where f.turma_id = t.id and f.situacao in ('esperando', 'oferecida'))
    from public.turmas t
    left join public.personais pe on pe.id = t.professor_id
   where t.estudio_id = p_estudio and t.ativa and t.avulsa is null and t.tipo = 'turma'
   order by t.dia_semana, t.inicio_min;
end
$$;

revoke all on function public.horarios_fixos_aluno_estudio(uuid) from public, anon;
grant execute on function public.horarios_fixos_aluno_estudio(uuid) to authenticated;

commit;
