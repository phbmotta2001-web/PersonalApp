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

-- 3. Aula finalizada por engano antes da hora marcada: "Iniciar" na ficha do aluno abre ela de novo.
create or replace function public.iniciar_aula_agora(p_vinculo uuid, p_treino integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v       public.vinculos;
  a       public.aulas;
  v_ini   timestamptz := now();
  v_fim   timestamptz;
  v_dur   integer;
  v_local text;
  v_aula  uuid;
begin
  select * into v from public.vinculos where id = p_vinculo and personal_id = auth.uid() and situacao = 'ativo';
  if not found then
    raise exception 'Aluno não encontrado entre os seus alunos ativos.';
  end if;
  if p_treino is null or not exists (select 1 from public.vinculo_treinos where vinculo_id = v.id and dia_semana = p_treino) then
    raise exception 'Este treino não existe mais.';
  end if;

  -- A aula do aluno que está acontecendo ou começa em até 2 horas: começa já, com este treino.
  select * into a from public.aulas
   where vinculo_id = v.id and personal_id = auth.uid()
     and situacao in ('agendada', 'confirmada')
     -- Decisão 183: finalizada por engano antes da hora marcada: abre de novo.
     and (treino_encerrado_em is null or inicio > now())
     and inicio - interval '2 hours' <= now() and fim > now()
   order by inicio
   limit 1;
  if found then
    update public.aulas
       set treino_dia = p_treino, treino_iniciado_em = coalesce(treino_iniciado_em, now()), treino_encerrado_em = null
     where id = a.id;
    return a.id;
  end if;

  select m.duracao_min, m.local into v_dur, v_local
    from public.matriculas m
   where m.vinculo_id = v.id and m.situacao = 'ativa'
   order by m.criada_em desc
   limit 1;
  v_fim := v_ini + make_interval(mins => coalesce(v_dur, 60));

  -- Aula sua que já foi finalizada (ou marcada) e ainda estava no horário: termina agora.
  update public.aulas
     set fim = v_ini
   where personal_id = auth.uid() and inicio < v_ini and fim > v_ini
     and (treino_encerrado_em is not null or situacao in ('realizada', 'falta'));

  -- Outra aula acontecendo agora: não dá para começar outra por cima.
  select * into a from public.aulas
   where personal_id = auth.uid() and inicio <= v_ini and fim > v_ini
     and situacao in ('agendada', 'confirmada', 'realizada', 'falta', 'pendente')
   order by inicio
   limit 1;
  if found then
    raise exception 'Você tem outra aula agora (% às %). Finalize essa aula antes.',
      to_char(a.inicio at time zone 'America/Sao_Paulo', 'HH24:MI'), to_char(a.fim at time zone 'America/Sao_Paulo', 'HH24:MI');
  end if;

  -- A próxima aula do dia limita o fim desta.
  select least(v_fim, min(inicio)) into v_fim from public.aulas
   where personal_id = auth.uid() and inicio > v_ini and inicio < v_fim
     and situacao in ('agendada', 'confirmada', 'realizada', 'falta', 'pendente');
  v_fim := coalesce(v_fim, v_ini + make_interval(mins => coalesce(v_dur, 60)));
  if v_fim - v_ini < interval '15 minutes' then
    raise exception 'Você tem outra aula daqui a pouco. Comece o treino por ela.';
  end if;

  insert into public.aulas (personal_id, aluno_id, vinculo_id, inicio, fim, local, origem, treino_dia, treino_iniciado_em)
  values (auth.uid(), v.aluno_id, v.id, v_ini, v_fim, v_local, 'avulsa', p_treino, now())
  returning id into v_aula;
  return v_aula;
end
$$;
revoke all on function public.iniciar_aula_agora(uuid, integer) from public, anon;
grant execute on function public.iniciar_aula_agora(uuid, integer) to authenticated;

commit;
