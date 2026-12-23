-- ═══════════════════════════════════════════════════════════════════════════
-- P-Bell: "me avise se abrir vaga neste dia" (decisão 170, 22/12/2026).
--
-- • O aluno do estúdio com reposição pede o aviso numa aula cheia, só daquele dia.
--   É separado da fila do horário fixo (toda semana), que não muda.
-- • Abriu vaga no dia (alguém avisou falta, desmarcou, saiu da turma...): todos os que
--   pediram e ainda têm reposição são avisados. Quem marcar primeiro fica com a vaga.
-- • Se a vaga for ocupada e abrir outra vez, avisa de novo.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table public.estudio_avisos_vaga (
  id                uuid primary key default gen_random_uuid(),
  aula_turma_id     uuid not null references public.aulas_turma (id) on delete cascade,
  estudio_aluno_id  uuid not null references public.estudio_alunos (id) on delete cascade,
  criado_em         timestamptz not null default now(),
  -- Quando foi avisado da vaga que está aberta agora (nulo: esperando).
  avisado_em        timestamptz,
  unique (aula_turma_id, estudio_aluno_id)
);
create index estudio_avisos_vaga_por_aluno on public.estudio_avisos_vaga (estudio_aluno_id);
alter table public.estudio_avisos_vaga enable row level security;
-- Sem políticas: só pelas funções abaixo.
revoke all on public.estudio_avisos_vaga from anon, authenticated;

-- O aluno tem reposição que serve para esta aula? (as mesmas regras de marcar a reposição)
create function public.tem_reposicao_para_aula(p_aluno uuid, p_aula uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.aulas_turma a
      join public.turmas t on t.id = a.turma_id
      join public.estudio_reposicoes r on r.estudio_aluno_id = p_aluno
     where a.id = p_aula and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id)
       and r.valido_ate >= (a.inicio at time zone 'America/Sao_Paulo')::date
       and lower(btrim(r.modalidade)) = lower(btrim(t.modalidade)));
$$;
revoke all on function public.tem_reposicao_para_aula(uuid, uuid) from public, anon, authenticated;

-- Confere as vagas de uma aula e avisa quem pediu.
create function public.conferir_aviso_de_vaga(p_aula uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  f record;
begin
  if not exists (select 1 from public.estudio_avisos_vaga where aula_turma_id = p_aula) then
    return;
  end if;
  select au.id, au.estudio_id, au.inicio, au.situacao, t.vagas, e.antecedencia_marcar_h as marcar_h into a
    from public.aulas_turma au
    join public.turmas t on t.id = au.turma_id
    join public.estudios e on e.id = au.estudio_id
   where au.id = p_aula;
  if not found or a.situacao = 'cancelada' or now() > a.inicio - make_interval(hours => a.marcar_h) then
    return;
  end if;
  if public.ocupacao_aula_turma(p_aula) >= a.vagas then
    -- Encheu (de novo): quem já tinha sido avisado volta a esperar.
    update public.estudio_avisos_vaga set avisado_em = null where aula_turma_id = p_aula and avisado_em is not null;
    return;
  end if;
  for f in
    select v.id, al.aluno_id
      from public.estudio_avisos_vaga v
      join public.estudio_alunos al on al.id = v.estudio_aluno_id and al.situacao = 'ativo'
     where v.aula_turma_id = p_aula and v.avisado_em is null
       and public.tem_reposicao_para_aula(v.estudio_aluno_id, p_aula)
     order by v.criado_em
  loop
    update public.estudio_avisos_vaga set avisado_em = clock_timestamp() where id = f.id;
    perform public.notificar(f.aluno_id, 'vaga_no_dia', 'Abriu vaga no dia que você queria',
      'Abriu vaga em ' || public.texto_aula_turma(p_aula) || '. Quem marcar primeiro fica com ela.',
      '/aluno', p_chave => 'vaga-no-dia:' || f.id || ':' || extract(epoch from clock_timestamp())::text);
  end loop;
end
$$;
revoke all on function public.conferir_aviso_de_vaga(uuid) from public, anon, authenticated;

-- ─── Quando a ocupação muda ────────────────────────────────────────────────
create function public.presencas_aviso_de_vaga()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.conferir_aviso_de_vaga(old.aula_turma_id);
    return null;
  end if;
  -- Entrou na aula (repôs, trocou): não precisa mais do aviso.
  delete from public.estudio_avisos_vaga where aula_turma_id = new.aula_turma_id and estudio_aluno_id = new.estudio_aluno_id;
  perform public.conferir_aviso_de_vaga(new.aula_turma_id);
  return null;
end
$$;
create trigger presencas_aviso_de_vaga
  after insert or delete or update of situacao on public.presencas
  for each row execute function public.presencas_aviso_de_vaga();

create function public.turma_alunos_aviso_de_vaga()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  x record;
  v_turma uuid := case when tg_op = 'DELETE' then old.turma_id else new.turma_id end;
begin
  if tg_op = 'INSERT' then
    -- Agora é a turma dele: os avisos dela não servem mais.
    delete from public.estudio_avisos_vaga v using public.aulas_turma a
     where a.id = v.aula_turma_id and a.turma_id = v_turma and v.estudio_aluno_id = new.estudio_aluno_id;
  end if;
  for x in
    select distinct a.id from public.aulas_turma a join public.estudio_avisos_vaga v on v.aula_turma_id = a.id
     where a.turma_id = v_turma and a.inicio > now()
  loop
    perform public.conferir_aviso_de_vaga(x.id);
  end loop;
  return null;
end
$$;
create trigger turma_alunos_aviso_de_vaga
  after insert or delete on public.turma_alunos
  for each row execute function public.turma_alunos_aviso_de_vaga();

-- A turma ganhou vagas.
create function public.turmas_aviso_de_vaga()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  x record;
begin
  for x in
    select distinct a.id from public.aulas_turma a join public.estudio_avisos_vaga v on v.aula_turma_id = a.id
     where a.turma_id = new.id and a.inicio > now()
  loop
    perform public.conferir_aviso_de_vaga(x.id);
  end loop;
  return null;
end
$$;
create trigger turmas_aviso_de_vaga
  after update of vagas on public.turmas
  for each row when (old.vagas is distinct from new.vagas)
  execute function public.turmas_aviso_de_vaga();

-- Um aluno da turma foi inativado (a vaga dele abre).
create function public.estudio_alunos_aviso_de_vaga()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  x record;
begin
  for x in
    select distinct a.id from public.aulas_turma a join public.estudio_avisos_vaga v on v.aula_turma_id = a.id
     where a.estudio_id = new.estudio_id and a.inicio > now()
  loop
    perform public.conferir_aviso_de_vaga(x.id);
  end loop;
  return null;
end
$$;
create trigger estudio_alunos_aviso_de_vaga
  after update of situacao on public.estudio_alunos
  for each row when (old.situacao is distinct from new.situacao)
  execute function public.estudio_alunos_aviso_de_vaga();

revoke all on function public.presencas_aviso_de_vaga() from public, anon, authenticated;
revoke all on function public.turma_alunos_aviso_de_vaga() from public, anon, authenticated;
revoke all on function public.turmas_aviso_de_vaga() from public, anon, authenticated;
revoke all on function public.estudio_alunos_aviso_de_vaga() from public, anon, authenticated;

-- ─── O que o aluno usa ─────────────────────────────────────────────────────
create function public.pedir_aviso_de_vaga(p_aula uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a    public.aulas_turma;
  t    public.turmas;
  e    public.estudios;
  v_al uuid;
begin
  select * into a from public.aulas_turma where id = p_aula for update;
  if not found then
    raise exception 'Aula não encontrada.';
  end if;
  select * into t from public.turmas where id = a.turma_id;
  select * into e from public.estudios where id = a.estudio_id;
  v_al := public.meu_aluno_no_estudio(a.estudio_id);
  if v_al is null then
    raise exception 'Você não é aluno deste estúdio.';
  end if;
  if t.tipo <> 'turma' or a.situacao = 'cancelada' then
    raise exception 'Esta aula não recebe alunos.';
  end if;
  if now() > a.inicio - make_interval(hours => e.antecedencia_marcar_h) then
    raise exception 'A aula está perto demais: a reposição é marcada com pelo menos % h de antecedência.', e.antecedencia_marcar_h;
  end if;
  if exists (select 1 from public.turma_alunos where turma_id = t.id and estudio_aluno_id = v_al)
     or exists (select 1 from public.presencas where aula_turma_id = a.id and estudio_aluno_id = v_al) then
    raise exception 'Você já está nesta aula.';
  end if;
  if not public.tem_reposicao_para_aula(v_al, a.id) then
    raise exception 'Você não tem reposição de % para usar neste dia.', t.modalidade;
  end if;
  if public.ocupacao_aula_turma(a.id) < t.vagas then
    raise exception 'Abriu vaga agora: feche e abra a turma para repor.';
  end if;
  insert into public.estudio_avisos_vaga (aula_turma_id, estudio_aluno_id) values (a.id, v_al)
  on conflict (aula_turma_id, estudio_aluno_id) do nothing;
end
$$;

create function public.cancelar_aviso_de_vaga(p_aula uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.estudio_avisos_vaga v using public.estudio_alunos al
   where v.aula_turma_id = p_aula and al.id = v.estudio_aluno_id and al.aluno_id = auth.uid();
$$;

-- Os avisos pedidos que ainda valem; "vaga": há vaga agora.
create function public.meus_avisos_de_vaga()
returns table (aula_id uuid, estudio_id uuid, estudio text, modalidade text, inicio timestamptz, vaga boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.estudio_id, e.nome, t.modalidade, a.inicio, public.ocupacao_aula_turma(a.id) < t.vagas
    from public.estudio_avisos_vaga v
    join public.estudio_alunos al on al.id = v.estudio_aluno_id and al.aluno_id = auth.uid() and al.situacao = 'ativo'
    join public.aulas_turma a on a.id = v.aula_turma_id and a.situacao <> 'cancelada'
    join public.turmas t on t.id = a.turma_id
    join public.estudios e on e.id = a.estudio_id
   where now() <= a.inicio - make_interval(hours => e.antecedencia_marcar_h)
     and public.tem_reposicao_para_aula(al.id, a.id)
   order by a.inicio;
$$;

revoke all on function public.pedir_aviso_de_vaga(uuid) from public, anon;
revoke all on function public.cancelar_aviso_de_vaga(uuid) from public, anon;
revoke all on function public.meus_avisos_de_vaga() from public, anon;
grant execute on function public.pedir_aviso_de_vaga(uuid) to authenticated;
grant execute on function public.cancelar_aviso_de_vaga(uuid) to authenticated;
grant execute on function public.meus_avisos_de_vaga() to authenticated;

commit;
