-- Decisão 178: no perfil do professor, o aluno vê quantas aulas já fez com ele e desde quando.
-- Conta só as aulas do próprio aluno logado: particulares dadas e presenças nas turmas do estúdio.
begin;

create function public.historia_com_professor(p_personal uuid)
returns table (aulas integer, desde date)
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.aulas a
            join public.vinculos v on v.id = a.vinculo_id
           where v.aluno_id = auth.uid() and v.personal_id = p_personal
             and (a.situacao = 'realizada' or (a.situacao in ('agendada', 'confirmada') and a.fim <= now())))::integer
       + (select count(*) from public.presencas pr
            join public.estudio_alunos ea on ea.id = pr.estudio_aluno_id
            join public.aulas_turma u on u.id = pr.aula_turma_id
            join public.turmas t on t.id = u.turma_id
           where ea.aluno_id = auth.uid() and pr.situacao = 'presente'
             and coalesce(u.professor_id, t.professor_id) = p_personal)::integer,
         least(
           (select min((v.aceito_em at time zone 'America/Sao_Paulo')::date) from public.vinculos v
             where v.aluno_id = auth.uid() and v.personal_id = p_personal and v.situacao = 'ativo'),
           (select min(ta.desde) from public.turma_alunos ta
              join public.estudio_alunos ea on ea.id = ta.estudio_aluno_id
              join public.turmas t on t.id = ta.turma_id
             where ea.aluno_id = auth.uid() and ea.situacao = 'ativo' and t.professor_id = p_personal))
$$;
revoke all on function public.historia_com_professor(uuid) from public, anon;
grant execute on function public.historia_com_professor(uuid) to authenticated;

commit;
