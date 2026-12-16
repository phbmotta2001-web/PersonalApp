-- ═══════════════════════════════════════════════════════════════════════════
-- 95 · P-Bell: professor novo num horário vale para a semana toda (decisão 149).
--
-- Quando a coordenação põe (ou troca) o professor de um horário, as aulas desde o domingo
-- desta semana também passam para ele, não só as de hoje em diante. Aula com chamada já feita
-- fica com quem deu; troca de um dia só (substituição) também fica.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- Domingo desta semana, 0h (Brasília): a semana da agenda do estúdio começa no domingo.
create or replace function public.inicio_da_semana_brasilia()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select public.instante_brasilia(public.hoje_brasilia() - extract(dow from public.hoje_brasilia())::integer, 0);
$$;

revoke all on function public.inicio_da_semana_brasilia() from public, anon;
grant execute on function public.inicio_da_semana_brasilia() to authenticated;

create or replace function public.atribuir_professor_turmas(p_estudio uuid, p_turmas uuid[], p_professor uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if not public.coordena_estudio(p_estudio) then
    raise exception 'Só a coordenação cria e altera turmas.';
  end if;
  if p_turmas is null or cardinality(p_turmas) = 0 then
    return 0;
  end if;
  if cardinality(p_turmas) > 1000 then
    raise exception 'No máximo 1000 horários de uma vez.';
  end if;
  if p_professor is not null and not exists (
      select 1 from public.estudio_membros where estudio_id = p_estudio and personal_id = p_professor) then
    raise exception 'Escolha um professor da equipe do estúdio.';
  end if;
  -- Decisão 149: aulas sem chamada desde o domingo desta semana que estavam com o professor da
  -- turma (trocas de um dia só ficam; aula com chamada fica com quem deu).
  update public.aulas_turma a
     set professor_id = p_professor
    from public.turmas t
   where t.id = any(p_turmas) and t.estudio_id = p_estudio and t.ativa and t.avulsa is null
     and a.turma_id = t.id and a.inicio >= public.inicio_da_semana_brasilia() and a.chamada_em is null
     and a.professor_id is not distinct from t.professor_id;
  update public.turmas
     set professor_id = p_professor
   where id = any(p_turmas) and estudio_id = p_estudio and ativa and avulsa is null;
  get diagnostics n = row_count;
  return n;
end
$$;

create or replace function public.salvar_horario(
  p_estudio uuid, p_turma uuid, p_tipo text, p_modalidade text, p_dia integer, p_inicio_min integer,
  p_duracao integer, p_vagas integer, p_professor uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid := p_turma;
  antes   public.turmas;
  f       public.estudio_funcionamento;
  v_vagas integer := case when p_tipo = 'turno' then null else p_vagas end;
  v_dur   integer := coalesce(p_duracao, 60);
begin
  if not public.coordena_estudio(p_estudio) then
    raise exception 'Só a coordenação cria e altera turmas.';
  end if;
  if p_tipo not in ('turma', 'turno') then
    raise exception 'Escolha turma ou turno.';
  end if;
  if p_tipo = 'turma' and v_vagas is null then
    raise exception 'Informe as vagas da turma.';
  end if;
  if p_professor is not null and not exists (
      select 1 from public.estudio_membros where estudio_id = p_estudio and personal_id = p_professor) then
    raise exception 'Escolha um professor da equipe do estúdio.';
  end if;
  -- Dentro do funcionamento (quando ele foi definido).
  if exists (select 1 from public.estudio_funcionamento where estudio_id = p_estudio) then
    select * into f from public.estudio_funcionamento where estudio_id = p_estudio and dia_semana = p_dia;
    if not found then
      raise exception 'O estúdio não abre neste dia.';
    end if;
    if p_inicio_min < f.inicio_min or p_inicio_min + v_dur > f.fim_min then
      raise exception 'Fora do horário de funcionamento.';
    end if;
  end if;
  if v_id is null then
    insert into public.turmas (estudio_id, tipo, modalidade, dia_semana, inicio_min, duracao_min, vagas, professor_id)
    values (p_estudio, p_tipo, btrim(p_modalidade), p_dia, p_inicio_min, v_dur, v_vagas, p_professor)
    returning id into v_id;
  else
    select * into antes from public.turmas where id = v_id and estudio_id = p_estudio for update;
    if not found then
      raise exception 'Turma não encontrada.';
    end if;
    if p_tipo = 'turno' and exists (select 1 from public.turma_alunos where turma_id = v_id) then
      raise exception 'Esta turma tem alunos: não pode virar turno.';
    end if;
    update public.turmas
       set tipo = p_tipo, modalidade = btrim(p_modalidade), dia_semana = p_dia, inicio_min = p_inicio_min,
           duracao_min = v_dur, vagas = v_vagas, professor_id = p_professor
     where id = v_id;
    if antes.dia_semana <> p_dia or antes.inicio_min <> p_inicio_min or antes.duracao_min <> v_dur then
      delete from public.aulas_turma where turma_id = v_id and inicio > now() and chamada_em is null;
    elsif antes.professor_id is distinct from p_professor then
      update public.aulas_turma set professor_id = p_professor
       where turma_id = v_id and inicio >= public.inicio_da_semana_brasilia() and chamada_em is null
         and professor_id is not distinct from antes.professor_id;  -- decisão 149: desde o domingo desta semana
    end if;
  end if;
  perform public.gerar_aulas_turma(v_id);
  return v_id;
end
$$;

commit;
