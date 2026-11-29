-- 79 · Pausa do aluno do estúdio e troca de turmas pela equipe (decisão 127).
--
-- Pausa (viagem…): a equipe marca de quando até quando, na ficha do aluno. Cada aula dele nesse
-- período vira falta avisada (a vaga fica livre para outros reporem) e gera uma reposição, como
-- se ele tivesse avisado a falta no prazo. Aulas criadas depois (a grade vai sendo gerada) entram
-- sozinhas. Encerrar a pausa antes desfaz as faltas e reposições das aulas que ainda não começaram.
--
-- Turmas do aluno: além da coordenação, o professor também troca (na ficha); a coordenação é avisada.

begin;

create table if not exists public.estudio_pausas (
  id                uuid primary key default gen_random_uuid(),
  estudio_id        uuid not null references public.estudios (id) on delete cascade,
  estudio_aluno_id  uuid not null references public.estudio_alunos (id) on delete cascade,
  de                date not null,
  ate               date not null check (ate >= de),
  criado_por        uuid references public.personais (id) on delete set null,
  criado_em         timestamptz not null default now()
);
create index if not exists estudio_pausas_por_aluno on public.estudio_pausas (estudio_aluno_id, ate);
alter table public.estudio_pausas enable row level security;

drop policy if exists estudio_pausas_equipe on public.estudio_pausas;
create policy estudio_pausas_equipe on public.estudio_pausas for select to authenticated
  using (public.papel_no_estudio(estudio_id) is not null);
grant select on public.estudio_pausas to authenticated;

-- Marca de onde veio a falta e a reposição (para desfazer ao encerrar a pausa).
alter table public.presencas          add column if not exists pausa_id uuid references public.estudio_pausas (id) on delete set null;
alter table public.estudio_reposicoes add column if not exists pausa_id uuid references public.estudio_pausas (id) on delete set null;

-- Uma aula de turma dentro de uma pausa: falta avisada + reposição (se ainda não houver marca).
create or replace function public.aplicar_pausa_na_aula(p_pausa uuid, p_aula uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pa public.estudio_pausas;
  a  public.aulas_turma;
  t  public.turmas;
begin
  select * into pa from public.estudio_pausas where id = p_pausa;
  select * into a from public.aulas_turma where id = p_aula;
  if pa.id is null or a.id is null or a.situacao = 'cancelada' or a.inicio <= now() then
    return;
  end if;
  if (a.inicio at time zone 'America/Sao_Paulo')::date not between pa.de and pa.ate then
    return;
  end if;
  if not exists (select 1 from public.turma_alunos where turma_id = a.turma_id and estudio_aluno_id = pa.estudio_aluno_id) then
    return;
  end if;
  if exists (select 1 from public.presencas where aula_turma_id = a.id and estudio_aluno_id = pa.estudio_aluno_id) then
    return;
  end if;
  select * into t from public.turmas where id = a.turma_id;
  insert into public.presencas (aula_turma_id, estudio_aluno_id, situacao, origem, pausa_id)
  values (a.id, pa.estudio_aluno_id, 'falta_avisada', 'fixa', pa.id);
  insert into public.estudio_reposicoes (estudio_id, estudio_aluno_id, modalidade, aula_perdida_id, valido_ate, pausa_id)
  values (a.estudio_id, pa.estudio_aluno_id, t.modalidade, a.id,
          public.validade_reposicao_estudio(a.estudio_id, (a.inicio at time zone 'America/Sao_Paulo')::date), pa.id);
end
$$;

-- Equipe: cria a pausa e já marca as aulas do período.
create or replace function public.criar_pausa_estudio(p_aluno uuid, p_de date, p_ate date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  al    public.estudio_alunos;
  v_id  uuid;
  v_aula uuid;
begin
  select * into al from public.estudio_alunos where id = p_aluno;
  if not found or public.papel_no_estudio(al.estudio_id) is null then
    raise exception 'Aluno não encontrado.';
  end if;
  if p_de is null or p_ate is null or p_ate < p_de then
    raise exception 'Confira as datas da pausa.';
  end if;
  if p_de < public.hoje_brasilia() then
    raise exception 'A pausa começa hoje ou depois.';
  end if;
  if p_ate - p_de > 120 then
    raise exception 'A pausa pode ter até 120 dias.';
  end if;
  if exists (select 1 from public.estudio_pausas where estudio_aluno_id = al.id and de <= p_ate and ate >= p_de) then
    raise exception 'Já existe uma pausa nessas datas.';
  end if;
  insert into public.estudio_pausas (estudio_id, estudio_aluno_id, de, ate, criado_por)
  values (al.estudio_id, al.id, p_de, p_ate, auth.uid())
  returning id into v_id;
  for v_aula in
    select a.id from public.aulas_turma a
      join public.turma_alunos ta on ta.turma_id = a.turma_id and ta.estudio_aluno_id = al.id
     where (a.inicio at time zone 'America/Sao_Paulo')::date between p_de and p_ate
  loop
    perform public.aplicar_pausa_na_aula(v_id, v_aula);
  end loop;
  return v_id;
end
$$;

-- Equipe: encerra a pausa. As aulas que ainda não começaram voltam ao normal (sem a falta e sem a
-- reposição, se não foi usada). Sem nenhuma aula já passada, a pausa é apagada.
create or replace function public.encerrar_pausa_estudio(p_pausa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pa public.estudio_pausas;
begin
  select * into pa from public.estudio_pausas where id = p_pausa for update;
  if not found or public.papel_no_estudio(pa.estudio_id) is null then
    raise exception 'Pausa não encontrada.';
  end if;
  delete from public.estudio_reposicoes r
   using public.aulas_turma a
   where r.pausa_id = pa.id and r.usada_aula_id is null and a.id = r.aula_perdida_id and a.inicio > now();
  delete from public.presencas p
   using public.aulas_turma a
   where p.pausa_id = pa.id and a.id = p.aula_turma_id and a.inicio > now()
     and not exists (select 1 from public.estudio_reposicoes r where r.aula_perdida_id = a.id and r.estudio_aluno_id = p.estudio_aluno_id and r.pausa_id = pa.id);
  if pa.de > public.hoje_brasilia() then
    delete from public.estudio_pausas where id = pa.id;
  else
    update public.estudio_pausas set ate = greatest(pa.de, public.hoje_brasilia() - 1) where id = pa.id;
  end if;
end
$$;

-- Aulas geradas depois da pausa criada também entram nela.
create or replace function public.pausa_em_aula_nova()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pausa uuid;
begin
  for v_pausa in
    select pa.id from public.estudio_pausas pa
      join public.turma_alunos ta on ta.estudio_aluno_id = pa.estudio_aluno_id and ta.turma_id = new.turma_id
     where (new.inicio at time zone 'America/Sao_Paulo')::date between pa.de and pa.ate
  loop
    perform public.aplicar_pausa_na_aula(v_pausa, new.id);
  end loop;
  return null;
end
$$;
drop trigger if exists pausa_em_aula_nova on public.aulas_turma;
create trigger pausa_em_aula_nova after insert on public.aulas_turma
  for each row execute function public.pausa_em_aula_nova();

-- Turmas do aluno: a equipe toda troca (antes só a coordenação); a coordenação é avisada.
create or replace function public.salvar_turmas_do_aluno(p_aluno uuid, p_turmas uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a      public.estudio_alunos;
  v_quem text;
  v_txt  text;
begin
  select * into a from public.estudio_alunos where id = p_aluno;
  if not found or public.papel_no_estudio(a.estudio_id) is null then
    raise exception 'Só a equipe do estúdio muda as turmas dos alunos.';
  end if;
  if exists (select 1 from unnest(coalesce(p_turmas, '{}')) t(id)
              where not exists (select 1 from public.turmas x where x.id = t.id and x.estudio_id = a.estudio_id and x.tipo = 'turma')) then
    raise exception 'Escolha turmas deste estúdio.';
  end if;
  delete from public.turma_alunos where estudio_aluno_id = a.id and not (turma_id = any (coalesce(p_turmas, '{}')));
  insert into public.turma_alunos (turma_id, estudio_aluno_id)
  select t, a.id from unnest(coalesce(p_turmas, '{}')) t
  on conflict do nothing;

  if not public.coordena_estudio(a.estudio_id) then
    select string_agg(public.texto_turma(t), ', ') into v_txt from (select distinct unnest(coalesce(p_turmas, '{}')) t) x;
    select split_part(btrim(nome_completo), ' ', 1) into v_quem from public.personais where id = auth.uid();
    perform public.notificar(m.personal_id, 'turmas_aluno_equipe', 'Horário de aluno trocado',
              coalesce(v_quem, 'A equipe') || ' trocou os horários de ' || split_part(btrim(a.nome), ' ', 1)
                || coalesce(': ' || v_txt, ': sem turma') || '.',
              '/estudio/' || a.estudio_id || '?aba=alunos', p_chave => 'turmas-equipe:' || a.id || ':' || now())
       from public.estudio_membros m
      where m.estudio_id = a.estudio_id and m.papel = 'coordenacao' and m.personal_id <> auth.uid();
  end if;
end
$$;

revoke all on function public.aplicar_pausa_na_aula(uuid, uuid)          from public, anon, authenticated;
revoke all on function public.pausa_em_aula_nova()                        from public, anon, authenticated;
revoke all on function public.criar_pausa_estudio(uuid, date, date)       from public, anon;
revoke all on function public.encerrar_pausa_estudio(uuid)                from public, anon;
grant execute on function public.criar_pausa_estudio(uuid, date, date)    to authenticated;
grant execute on function public.encerrar_pausa_estudio(uuid)             to authenticated;

commit;
