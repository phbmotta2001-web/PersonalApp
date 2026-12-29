-- P-Bell, migração 107 (decisão 183).
-- 1. O aluno do estúdio não conseguia abrir o ParQ, a anamnese e as pesquisas: a regra de leitura
--    consultava a lista de alunos do estúdio, que só a equipe pode ver. Agora ela usa uma função
--    que responde só "este cadastro é o de quem está logado?".
-- 2. O aluno passa a ver que o pedido de alteração do treino já foi enviado.
begin;

create or replace function public.sou_este_aluno_do_estudio(p_estudio_aluno uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.estudio_alunos al where al.id = p_estudio_aluno and al.aluno_id = auth.uid());
$$;
revoke all on function public.sou_este_aluno_do_estudio(uuid) from public, anon;
grant execute on function public.sou_este_aluno_do_estudio(uuid) to authenticated;

drop policy if exists "coordenação e o próprio aluno veem as respostas" on public.estudio_respostas;
create policy "coordenação e o próprio aluno veem as respostas" on public.estudio_respostas
  for select to authenticated using (
    public.coordena_estudio(estudio_id) or public.sou_este_aluno_do_estudio(estudio_aluno_id));

create or replace function public.minhas_alteracoes_pedidas()
returns table (vinculo_id uuid, treino_dia smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select t.vinculo_id, t.dia_semana
    from public.vinculo_treinos t
    join public.vinculos v on v.id = t.vinculo_id
   where v.aluno_id = auth.uid() and v.situacao = 'ativo' and t.alteracao_pedida_em is not null;
$$;
revoke all on function public.minhas_alteracoes_pedidas() from public, anon;
grant execute on function public.minhas_alteracoes_pedidas() to authenticated;

commit;
