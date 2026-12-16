-- ═══════════════════════════════════════════════════════════════════════════
-- 94 · P-Bell: reposição só conta depois que a aula perdida passou (decisão 148).
--
-- Desmarcar uma aula futura (pelo professor, pelo aluno, por feriado ou pausa) continua
-- guardando a reposição, mas ela só aparece e só pode ser usada depois do horário da aula
-- perdida. Vale para o aluno particular e para o estúdio.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- A aula perdida já passou? (Sem a aula, por ter sido apagada: vale.)
create or replace function public.reposicao_liberada(p_aula uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select a.inicio <= now() from public.aulas a where a.id = p_aula), true);
$$;

create or replace function public.reposicao_estudio_liberada(p_aula uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select a.inicio <= now() from public.aulas_turma a where a.id = p_aula), true);
$$;

revoke all on function public.reposicao_liberada(uuid)         from public, anon;
revoke all on function public.reposicao_estudio_liberada(uuid) from public, anon;
grant execute on function public.reposicao_liberada(uuid)         to authenticated;
grant execute on function public.reposicao_estudio_liberada(uuid) to authenticated;

create or replace function public.minhas_reposicoes_estudio(p_estudio uuid)
returns table (id uuid, modalidade text, valido_ate date)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.modalidade, r.valido_ate from public.estudio_reposicoes r
   where r.estudio_aluno_id = public.meu_aluno_no_estudio(p_estudio)
     and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id) and r.valido_ate >= public.hoje_brasilia()
   order by r.valido_ate;
$$;

create or replace function public.reposicoes_do_aluno_estudio(p_estudio_aluno uuid)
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
   where r.estudio_aluno_id = ea.id and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id) and r.valido_ate >= public.hoje_brasilia()
   order by r.valido_ate;
end
$$;

create or replace function public.alunos_para_reposicao(p_aula uuid)
returns table (id uuid, nome text, reposicoes integer, meu boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.aulas_turma;
  t public.turmas;
begin
  select * into a from public.aulas_turma x where x.id = p_aula;
  if not found or public.papel_no_estudio(a.estudio_id) is null then
    raise exception 'Aula não encontrada.';
  end if;
  select * into t from public.turmas x where x.id = a.turma_id;
  return query
  select al.id, al.nome, count(*)::integer,
         exists (select 1 from public.turma_alunos ta join public.turmas tt on tt.id = ta.turma_id
                  where ta.estudio_aluno_id = al.id and tt.professor_id = auth.uid())
    from public.estudio_alunos al
    join public.estudio_reposicoes r on r.estudio_aluno_id = al.id and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id)
     and r.valido_ate >= (a.inicio at time zone 'America/Sao_Paulo')::date
     and lower(btrim(r.modalidade)) = lower(btrim(t.modalidade))
   where al.estudio_id = a.estudio_id and al.situacao = 'ativo'
     and not exists (select 1 from public.turma_alunos ta where ta.turma_id = t.id and ta.estudio_aluno_id = al.id)
     and not exists (select 1 from public.presencas p where p.aula_turma_id = a.id and p.estudio_aluno_id = al.id)
   group by al.id, al.nome
   order by al.nome;
end
$$;

create or replace function public.atencao_alunos_estudio(p_estudio uuid)
returns table (estudio_aluno_id uuid, nome text, whatsapp text, com_app boolean, tipo text, quantidade integer, ate date)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.coordena_estudio(p_estudio) then
    raise exception 'Só a coordenação vê os alunos que precisam de atenção.';
  end if;
  return query
  select al.id, al.nome, al.whatsapp, al.aluno_id is not null, 'sumindo'::text, f.n, null::date
    from public.estudio_alunos al
    cross join lateral (select public.faltas_seguidas_estudio(al.id) n) f
   where al.estudio_id = p_estudio and al.situacao = 'ativo' and f.n >= 3
  union all
  select al.id, al.nome, al.whatsapp, al.aluno_id is not null, 'reposicao'::text, count(*)::integer, min(r.valido_ate)
    from public.estudio_alunos al
    join public.estudio_reposicoes r on r.estudio_aluno_id = al.id
   where al.estudio_id = p_estudio and al.situacao = 'ativo'
     and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id) and r.valido_ate between public.hoje_brasilia() and public.hoje_brasilia() + 10
   group by al.id, al.nome, al.whatsapp, al.aluno_id
   order by 5 desc, 2;
end
$$;

create or replace function public.marcar_reposicao_estudio(p_aula uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a      public.aulas_turma;
  t      public.turmas;
  e      public.estudios;
  v_al   uuid;
  v_rep  uuid;
  v_nome text;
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
    raise exception 'Marque com pelo menos % h de antecedência.', e.antecedencia_marcar_h;
  end if;
  if exists (select 1 from public.turma_alunos where turma_id = t.id and estudio_aluno_id = v_al) then
    raise exception 'Esta já é a sua turma.';
  end if;
  if exists (select 1 from public.presencas where aula_turma_id = a.id and estudio_aluno_id = v_al) then
    raise exception 'Você já está nesta aula.';
  end if;
  if public.ocupacao_aula_turma(a.id) >= t.vagas then
    raise exception 'Esta aula está lotada.';
  end if;
  select r.id into v_rep from public.estudio_reposicoes r
   where r.estudio_aluno_id = v_al and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id)
     and r.valido_ate >= (a.inicio at time zone 'America/Sao_Paulo')::date
     and lower(btrim(r.modalidade)) = lower(btrim(t.modalidade))
   order by r.valido_ate
   limit 1
   for update;
  if v_rep is null then
    raise exception 'Você não tem reposição de % para usar.', t.modalidade;
  end if;
  insert into public.presencas (aula_turma_id, estudio_aluno_id, situacao, origem)
  values (a.id, v_al, 'presente', 'reposicao');
  update public.estudio_reposicoes set usada_aula_id = a.id where id = v_rep;
  if a.professor_id is not null then
    select split_part(btrim(nome), ' ', 1) into v_nome from public.estudio_alunos where id = v_al;
    perform public.notificar(a.professor_id, 'reposicao_aluno_estudio', 'Aluno em reposição',
      v_nome || ' vai repor na sua turma de ' || public.texto_aula_turma(a.id) || '.',
      '/agenda/turma/' || a.id, now(), null, null, null, null, null, true);
  end if;
end
$$;

create or replace function public.marcar_reposicao_pela_equipe(p_aula uuid, p_aluno uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a      public.aulas_turma;
  t      public.turmas;
  al     public.estudio_alunos;
  v_rep  uuid;
begin
  select * into a from public.aulas_turma where id = p_aula for update;
  if not found or public.papel_no_estudio(a.estudio_id) is null then
    raise exception 'Aula não encontrada.';
  end if;
  select * into t from public.turmas where id = a.turma_id;
  select * into al from public.estudio_alunos where id = p_aluno and estudio_id = a.estudio_id and situacao = 'ativo';
  if not found then
    raise exception 'Aluno não encontrado.';
  end if;
  if t.tipo <> 'turma' or a.situacao = 'cancelada' then
    raise exception 'Esta aula não recebe alunos.';
  end if;
  if a.fim <= now() then
    raise exception 'Esta aula já terminou.';
  end if;
  if exists (select 1 from public.turma_alunos where turma_id = t.id and estudio_aluno_id = al.id) then
    raise exception 'Esta já é a turma do aluno.';
  end if;
  if exists (select 1 from public.presencas where aula_turma_id = a.id and estudio_aluno_id = al.id) then
    raise exception 'O aluno já está nesta aula.';
  end if;
  if public.ocupacao_aula_turma(a.id) >= t.vagas then
    raise exception 'Esta aula está lotada.';
  end if;
  select r.id into v_rep from public.estudio_reposicoes r
   where r.estudio_aluno_id = al.id and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id)
     and r.valido_ate >= (a.inicio at time zone 'America/Sao_Paulo')::date
     and lower(btrim(r.modalidade)) = lower(btrim(t.modalidade))
   order by r.valido_ate
   limit 1
   for update;
  if v_rep is null then
    raise exception 'O aluno não tem reposição de % para usar.', t.modalidade;
  end if;
  insert into public.presencas (aula_turma_id, estudio_aluno_id, situacao, origem)
  values (a.id, al.id, 'presente', 'reposicao');
  update public.estudio_reposicoes set usada_aula_id = a.id where id = v_rep;
  if a.professor_id is not null and a.professor_id <> auth.uid() then
    perform public.notificar(a.professor_id, 'reposicao_aluno_estudio', 'Aluno em reposição',
      split_part(btrim(al.nome), ' ', 1) || ' vai repor na sua turma de ' || public.texto_aula_turma(a.id) || '.',
      '/agenda/turma/' || a.id, now(), null, null, null, null, null, true);
  end if;
end
$$;

create or replace function public.criar_aula(
  p_vinculo     uuid,
  p_nome        text,
  p_origem      text,
  p_data        date,
  p_inicio_min  integer,
  p_duracao     integer,
  p_local       text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v         public.vinculos;
  v_ini     timestamptz;
  v_aula    uuid;
  v_credito uuid;
begin
  if not exists (select 1 from public.personais where id = auth.uid()) then
    raise exception 'Só personais podem marcar aulas.';
  end if;
  if p_origem not in ('avulsa', 'reposicao', 'experimental') then
    raise exception 'Tipo de aula inválido.';
  end if;
  if p_duracao not in (30, 45, 60, 90) then
    raise exception 'Escolha uma duração de aula de 30, 45, 60 ou 90 minutos.';
  end if;
  if p_inicio_min is null or p_inicio_min < 0 or p_inicio_min % 15 <> 0 or p_inicio_min + p_duracao > 1440 then
    raise exception 'Escolha um horário válido.';
  end if;
  if p_local is not null and char_length(p_local) > 80 then
    raise exception 'Use até 80 caracteres no local.';
  end if;

  if p_vinculo is not null then
    select * into v from public.vinculos
     where id = p_vinculo and personal_id = auth.uid() and situacao = 'ativo';
    if not found then
      raise exception 'Aluno não encontrado entre os seus alunos ativos.';
    end if;
  elsif p_origem <> 'experimental' then
    raise exception 'Escolha o aluno.';
  elsif char_length(btrim(coalesce(p_nome, ''))) < 2 then
    raise exception 'Escreva o nome de quem vai fazer a aula experimental.';
  end if;

  v_ini := public.instante_brasilia(p_data, p_inicio_min);
  if v_ini <= now() then
    raise exception 'Escolha um horário que ainda não passou.';
  end if;

  if p_origem = 'reposicao' then
    select id into v_credito
      from public.creditos_reposicao
     where vinculo_id = p_vinculo and usado_em_aula_id is null and public.reposicao_liberada(aula_origem_id) and valido_ate >= p_data
     order by valido_ate
     limit 1
     for update;
    if v_credito is null then
      raise exception 'Este aluno não tem reposição válida para essa data.';
    end if;
  end if;

  begin
    insert into public.aulas (personal_id, aluno_id, vinculo_id, inicio, fim, local, origem, nome_avulso)
    values (auth.uid(), v.aluno_id, v.id, v_ini, v_ini + make_interval(mins => p_duracao),
            nullif(btrim(p_local), ''), p_origem,
            case when p_vinculo is null then btrim(p_nome) end)
    returning id into v_aula;
  exception when exclusion_violation then
    raise exception 'Esse horário já está ocupado por outra aula.';
  end;

  if v_credito is not null then
    update public.creditos_reposicao set usado_em_aula_id = v_aula where id = v_credito;
  end if;
  return v_aula;
end
$$;

create or replace function public.aluno_marcar_reposicao(p_vinculo uuid, p_inicio timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v         public.vinculos := public.vinculo_do_aluno(p_vinculo);
  v_dur     integer := public.duracao_do_vinculo(p_vinculo);
  v_credito uuid;
  v_aula    uuid;
begin
  select id into v_credito
    from public.creditos_reposicao
   where vinculo_id = v.id and usado_em_aula_id is null and public.reposicao_liberada(aula_origem_id)
     and valido_ate >= (p_inicio at time zone 'America/Sao_Paulo')::date
   order by valido_ate
   limit 1
   for update;
  if v_credito is null then
    raise exception 'Você não tem reposição válida para essa data.';
  end if;
  if not public.horario_livre_para_aluno(v.id, p_inicio) then
    raise exception 'Esse horário não está mais livre. Escolha outro.';
  end if;

  begin
    insert into public.aulas (personal_id, aluno_id, vinculo_id, inicio, fim, local, origem, situacao, proposta_por)
    values (v.personal_id, v.aluno_id, v.id, p_inicio, p_inicio + make_interval(mins => v_dur),
            (select local from public.matriculas where vinculo_id = v.id and situacao = 'ativa'),
            'reposicao', 'pendente', 'aluno')
    returning id into v_aula;
  exception when exclusion_violation then
    raise exception 'Esse horário não está mais livre. Escolha outro.';
  end;

  -- A reposição fica reservada para o pedido; volta se for recusado.
  update public.creditos_reposicao set usado_em_aula_id = v_aula where id = v_credito;
  insert into public.avisos (personal_id, vinculo_id, tipo, aula_nova_id)
  values (v.personal_id, v.id, 'pediu_reposicao', v_aula);
  return v_aula;
end
$$;

commit;
