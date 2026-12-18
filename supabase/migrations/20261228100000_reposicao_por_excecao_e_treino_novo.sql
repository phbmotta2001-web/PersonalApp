-- ═══════════════════════════════════════════════════════════════════════════
-- 100 · P-Bell: reposição por exceção e gráfico novo quando o treino muda (decisão 156).
--
-- • Estúdio e personal: dá para pôr na aula um aluno que não tem reposição (exceção).
-- • Ao desmarcar uma aula (estúdio e personal), o botão "Dar reposição" decide se o aluno
--   ganha reposição, mesmo fora do prazo. No estúdio, também depois da aula, na chamada.
-- • Personal: trocar, tirar, pôr ou mudar a ordem dos exercícios de um treino faz o gráfico
--   de cargas daquele treino recomeçar (e o relatório do mês também).
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Estúdio: a falta dá ou não reposição (escolha da equipe) ─────────────
drop function if exists public.avisar_falta_estudio(uuid, uuid);

create or replace function public.avisar_falta_estudio(p_aula uuid, p_aluno uuid default null, p_reposicao boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        public.aulas_turma;
  t        public.turmas;
  e        public.estudios;
  p        public.presencas;
  v_al     uuid;
  v_nome   text;
  fixo     boolean;
  no_prazo boolean;
  credito  boolean := false;
begin
  select * into a from public.aulas_turma where id = p_aula for update;
  if not found then
    raise exception 'Aula não encontrada.';
  end if;
  select * into t from public.turmas where id = a.turma_id;
  select * into e from public.estudios where id = a.estudio_id;
  if p_aluno is null then
    v_al := public.meu_aluno_no_estudio(a.estudio_id);
    if v_al is null then
      raise exception 'Você não é aluno deste estúdio.';
    end if;
  else
    if a.professor_id is distinct from auth.uid() and not public.coordena_estudio(a.estudio_id) then
      raise exception 'Só o professor da aula ou a coordenação avisam a falta de um aluno.';
    end if;
    if not exists (select 1 from public.estudio_alunos where id = p_aluno and estudio_id = a.estudio_id) then
      raise exception 'Aluno de fora deste estúdio.';
    end if;
    v_al := p_aluno;
  end if;
  if a.situacao = 'cancelada' then
    raise exception 'Esta aula foi cancelada.';
  end if;
  if a.inicio <= now() then
    raise exception 'A aula já começou.';
  end if;
  fixo := exists (select 1 from public.turma_alunos where turma_id = a.turma_id and estudio_aluno_id = v_al);
  select * into p from public.presencas where aula_turma_id = a.id and estudio_aluno_id = v_al;
  if p.situacao = 'falta_avisada' then
    raise exception 'A falta já foi avisada.';
  end if;
  if not fixo and p.aula_turma_id is null then
    raise exception 'Este aluno não está nesta aula.';
  end if;
  no_prazo := now() <= a.inicio - make_interval(hours => e.antecedencia_falta_h);
  -- Decisão 156: o professor ou a coordenação escolhem se a falta dá reposição (exceções).
  if p_aluno is not null and p_reposicao is not null then
    no_prazo := p_reposicao;
  end if;

  if not fixo then
    -- Reposição ou troca de horário: no prazo, desmarca (a reposição volta; a troca vira reposição).
    if no_prazo then
      delete from public.presencas where aula_turma_id = a.id and estudio_aluno_id = v_al;
      update public.estudio_reposicoes set usada_aula_id = null where usada_aula_id = a.id and estudio_aluno_id = v_al;
      if p.origem = 'troca' then
        insert into public.estudio_reposicoes (estudio_id, estudio_aluno_id, modalidade, aula_perdida_id, valido_ate)
        values (a.estudio_id, v_al, t.modalidade, a.id,
                public.validade_reposicao_estudio(a.estudio_id, (a.inicio at time zone 'America/Sao_Paulo')::date));
      end if;
      credito := true;
    else
      update public.presencas set situacao = 'falta_avisada', marcado_em = now()
       where aula_turma_id = a.id and estudio_aluno_id = v_al;
    end if;
  else
    insert into public.presencas (aula_turma_id, estudio_aluno_id, situacao, origem)
    values (a.id, v_al, 'falta_avisada', 'fixa')
    on conflict (aula_turma_id, estudio_aluno_id) do update set situacao = 'falta_avisada', marcado_em = now();
    if no_prazo then
      insert into public.estudio_reposicoes (estudio_id, estudio_aluno_id, modalidade, aula_perdida_id, valido_ate)
      values (a.estudio_id, v_al, t.modalidade, a.id,
              public.validade_reposicao_estudio(a.estudio_id, (a.inicio at time zone 'America/Sao_Paulo')::date));
      credito := true;
    end if;
  end if;

  if p_aluno is null and a.professor_id is not null then
    select split_part(btrim(nome), ' ', 1) into v_nome from public.estudio_alunos where id = v_al;
    perform public.notificar(a.professor_id, 'falta_aluno_estudio', 'Falta avisada',
      v_nome || ' não vem à turma de ' || public.texto_aula_turma(a.id) || '.',
      '/agenda/turma/' || a.id, now(), null, null, null, null, null, true);
  end if;
  return jsonb_build_object('credito', credito, 'fixo', fixo, 'prazo_h', e.antecedencia_falta_h);
end
$$;

-- ─── Estúdio: marcar na aula também quem não tem reposição ───────────────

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
  -- Decisão 156: sem reposição, entra como exceção (não gasta nenhuma).
  insert into public.presencas (aula_turma_id, estudio_aluno_id, situacao, origem)
  values (a.id, al.id, 'presente', 'reposicao');
  if v_rep is not null then
    update public.estudio_reposicoes set usada_aula_id = a.id where id = v_rep;
  end if;
  if a.professor_id is not null and a.professor_id <> auth.uid() then
    perform public.notificar(a.professor_id, 'reposicao_aluno_estudio', 'Aluno em reposição',
      split_part(btrim(al.nome), ' ', 1) || ' vai repor na sua turma de ' || public.texto_aula_turma(a.id) || '.',
      '/agenda/turma/' || a.id, now(), null, null, null, null, null, true);
  end if;
end
$$;

-- ─── Personal: reposição sem crédito (exceção) ─────────────────────────────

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
    -- Decisão 156: sem reposição, a aula é marcada como exceção (não gasta nenhuma).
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

-- ─── Personal: cancelar com ou sem reposição ─────────────────────────────

create or replace function public.marcar_aula(p_aula uuid, p_situacao text, p_cancelada_por text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        public.aulas;
  v_credito public.creditos_reposicao;
  cancelou boolean := p_situacao in ('cancelada_com_aviso', 'cancelada_em_cima');
begin
  select * into a from public.aulas where id = p_aula and personal_id = auth.uid() for update;
  if not found then
    raise exception 'Aula não encontrada.';
  end if;
  if p_situacao not in ('agendada', 'realizada', 'falta', 'cancelada_com_aviso', 'cancelada_em_cima') then
    raise exception 'Situação de aula inválida.';
  end if;
  if a.situacao = 'remarcada' then
    raise exception 'Esta aula foi remarcada: mexa na aula nova.';
  end if;
  if p_situacao in ('realizada', 'falta') and a.inicio > now() then
    raise exception 'Só dá para marcar presença ou falta depois do horário da aula.';
  end if;
  if cancelou and coalesce(p_cancelada_por, '') not in ('aluno', 'personal') then
    raise exception 'Diga quem cancelou a aula.';
  end if;
  -- Decisão 156: com ou sem reposição é escolha do personal ("Dar reposição"), quem quer que tenha cancelado.

  -- Saindo de "cancelada com aviso": a reposição gerada some (se ainda não foi usada).
  if a.situacao = 'cancelada_com_aviso' and p_situacao <> 'cancelada_com_aviso' then
    select * into v_credito from public.creditos_reposicao where aula_origem_id = a.id;
    if v_credito.usado_em_aula_id is not null then
      raise exception 'A reposição desta aula já foi usada: cancele a aula de reposição primeiro.';
    end if;
    delete from public.creditos_reposicao where aula_origem_id = a.id;
  end if;

  begin
    update public.aulas
       set situacao = p_situacao,
           cancelada_por = case when cancelou then p_cancelada_por end,
           atualizada_em = now()
     where id = a.id;
  exception when exclusion_violation then
    raise exception 'Esse horário já foi ocupado por outra aula.';
  end;

  if p_situacao = 'cancelada_com_aviso' and a.vinculo_id is not null
     and not exists (select 1 from public.creditos_reposicao where aula_origem_id = a.id) then
    insert into public.creditos_reposicao (personal_id, vinculo_id, aluno_id, aula_origem_id, valido_ate)
    values (a.personal_id, a.vinculo_id, a.aluno_id, a.id,
            public.validade_da_reposicao(a.vinculo_id, (a.inicio at time zone 'America/Sao_Paulo')::date));
  end if;
end
$$;

-- ─── Treino alterado: o gráfico recomeça ───────────────────────────────────
alter table public.vinculo_treinos add column if not exists mudou_em timestamptz;


create or replace function public.salvar_treino_do_dia(p_vinculo uuid, p_dia integer, p_foco text, p_exercicios jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e        jsonb;
  i        integer := 0;
  v_id     uuid;
  v_foco   text := nullif(btrim(coalesce(p_foco, '')), '');
  v_nome   text;
  v_unid   text;
  v_med    text;
  v_obs    text;
  v_video  text;
  v_series integer;
  v_reps   text;
  v_carga  numeric;
  v_limpar boolean;
  v_tira_c boolean;
  v_tira_r boolean;
  v_outro  boolean;
  v_ult    jsonb;
  v_antes  text;
  v_depois text;
  o        public.vinculo_exercicios;
  g        public.vinculo_exercicios;
begin
  if not exists (select 1 from public.vinculos where id = p_vinculo and personal_id = auth.uid() and situacao in ('ativo', 'convidado')) then
    raise exception 'Só o personal do aluno monta o treino.';
  end if;
  if p_dia is null or p_dia not between 0 and 19 then
    raise exception 'Escolha o treino.';
  end if;
  if char_length(coalesce(v_foco, '')) > 120 then
    raise exception 'O que será trabalhado no treino pode ter até 120 letras.';
  end if;
  if jsonb_typeof(coalesce(p_exercicios, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_exercicios, '[]'::jsonb)) > 40 then
    raise exception 'Use no máximo 40 exercícios por treino.';
  end if;

  -- Decisão 156: a lista (nomes e ordem) antes de salvar, para saber se o treino mudou.
  select string_agg(public.nome_do_exercicio(x.nome), '|' order by x.ordem, x.id) into v_antes
    from public.vinculo_exercicios x where x.vinculo_id = p_vinculo and x.dia_semana = p_dia;

  -- Primeiro saem os exercícios tirados do treino (os novos podem entrar no grupo deles).
  delete from public.vinculo_exercicios v
   where v.vinculo_id = p_vinculo and v.dia_semana = p_dia
     and not exists (select 1 from jsonb_array_elements(coalesce(p_exercicios, '[]'::jsonb)) x
                      where nullif(x ->> 'id', '')::uuid = v.id);

  for e in select * from jsonb_array_elements(coalesce(p_exercicios, '[]'::jsonb)) loop
    v_nome := btrim(coalesce(e ->> 'nome', ''));
    if char_length(v_nome) = 0 then
      raise exception 'Escreva o nome de cada exercício.';
    end if;
    v_unid := coalesce(nullif(e ->> 'unidade', ''), 'kg');
    v_med := coalesce(nullif(e ->> 'medida', ''), 'reps');
    v_obs := nullif(btrim(coalesce(e ->> 'obs', '')), '');
    v_video := nullif(btrim(coalesce(e ->> 'video', '')), '');
    v_series := nullif(e ->> 'series', '')::smallint;
    v_reps := nullif(btrim(coalesce(e ->> 'repeticoes', '')), '');
    v_carga := nullif(e ->> 'carga', '')::numeric(6, 2);
    v_limpar := coalesce((e ->> 'limpar')::boolean, false);
    if v_unid not in ('kg', 'lb', 'placas') or v_med not in ('reps', 'segundos') then
      raise exception 'Confira a unidade da carga e das repetições.';
    end if;
    if char_length(coalesce(v_obs, '')) > 200 then
      raise exception 'A observação de cada exercício pode ter até 200 letras.';
    end if;
    if v_video is not null and not public.video_do_youtube(v_video) then
      raise exception 'O vídeo precisa ser um link do YouTube.';
    end if;

    o := null;
    v_id := nullif(e ->> 'id', '')::uuid;
    if v_id is not null then
      select * into o from public.vinculo_exercicios where id = v_id and vinculo_id = p_vinculo for update;
    end if;

    if o.id is not null then
      if not v_limpar and e ? 'carga_antes' and v_carga is not distinct from nullif(e ->> 'carga_antes', '')::numeric(6, 2) then
        v_carga := o.carga_kg;
      end if;
      if not v_limpar and e ? 'repeticoes_antes' and v_reps is not distinct from nullif(btrim(coalesce(e ->> 'repeticoes_antes', '')), '') then
        v_reps := o.repeticoes;
      end if;
      v_outro := public.nome_do_exercicio(v_nome) <> public.nome_do_exercicio(o.nome);
      v_tira_c := v_limpar or v_outro or v_unid <> o.unidade or v_carga is distinct from o.carga_kg;
      v_tira_r := v_limpar or v_outro or v_med <> o.medida or v_reps is distinct from o.repeticoes;
      select coalesce(jsonb_agg(jsonb_build_object(
               'c', case when not v_tira_c then (x.s ->> 'c')::numeric end,
               'r', case when not v_tira_r then (x.s ->> 'r')::integer end) order by x.n), '[]'::jsonb)
        into v_ult
        from jsonb_array_elements(o.ultimas_series) with ordinality x(s, n);
      if v_tira_c and v_tira_r then
        v_ult := '[]'::jsonb;
      end if;
      update public.vinculo_exercicios
         set dia_semana = p_dia, ordem = i, nome = v_nome, series = v_series, repeticoes = v_reps,
             carga_kg = v_carga, descanso_seg = nullif(e ->> 'descanso', '')::smallint,
             unidade = v_unid, medida = v_med, observacao = v_obs, video = v_video,
             ultimas_series = v_ult, atualizado_em = now()
       where id = o.id;
      if v_outro or v_unid <> o.unidade or v_med <> o.medida or v_series is distinct from o.series
         or v_reps is distinct from o.repeticoes then
        -- Montado de outro jeito: sai do grupo e entra no de um exercício igual, se houver.
        g := public.exercicio_igual_em_outro_dia(p_vinculo, p_dia, v_nome, v_unid, v_med, v_series, v_reps);
        update public.vinculo_exercicios set grupo = coalesce(g.grupo, gen_random_uuid()) where id = o.id;
      elsif v_tira_c or v_tira_r then
        -- Só a carga mudou: vale também para o mesmo exercício nos outros treinos.
        -- As repetições de cada treino ficam como estão.
        update public.vinculo_exercicios v
           set carga_kg = v_carga,
               ultimas_series = case when v_limpar then '[]'::jsonb else coalesce((
                 select jsonb_agg(jsonb_build_object('c', null, 'r', (x.s ->> 'r')::integer) order by x.n)
                   from jsonb_array_elements(v.ultimas_series) with ordinality x(s, n)), '[]'::jsonb) end
         where v.vinculo_id = p_vinculo and v.grupo = o.grupo and v.id <> o.id;
      end if;
    else
      g := public.exercicio_igual_em_outro_dia(p_vinculo, p_dia, v_nome, v_unid, v_med, v_series, v_reps);
      v_ult := '[]'::jsonb;
      if g.id is not null and not v_limpar and (v_carga is null or v_carga = g.carga_kg) then
        v_carga := g.carga_kg;
        v_ult := g.ultimas_series;
      end if;
      insert into public.vinculo_exercicios (vinculo_id, dia_semana, ordem, nome, series, repeticoes, carga_kg, descanso_seg,
                                             unidade, medida, observacao, video, grupo, ultimas_series, ultimas_em)
      values (p_vinculo, p_dia, i, v_nome, v_series, v_reps, v_carga,
              nullif(e ->> 'descanso', '')::smallint, v_unid, v_med, v_obs, v_video,
              coalesce(g.grupo, gen_random_uuid()), v_ult, g.ultimas_em);
    end if;
    i := i + 1;
  end loop;

  select string_agg(public.nome_do_exercicio(x.nome), '|' order by x.ordem, x.id) into v_depois
    from public.vinculo_exercicios x where x.vinculo_id = p_vinculo and x.dia_semana = p_dia;

  insert into public.vinculo_treinos (vinculo_id, dia_semana, texto, nome)
  values (p_vinculo, p_dia, v_foco, 'Treino ' || chr(65 + least(p_dia, 25)))
  on conflict (vinculo_id, dia_semana) do update set texto = excluded.texto, atualizado_em = now();
  -- Trocou, tirou, pôs ou mudou a ordem dos exercícios: o gráfico deste treino recomeça daqui.
  if v_antes is not null and v_antes is distinct from v_depois then
    update public.vinculo_treinos set mudou_em = now() where vinculo_id = p_vinculo and dia_semana = p_dia;
  end if;
end
$$;


-- ─── Estúdio: a lista para marcar na aula traz todos os alunos ativos ─────
-- (quantas reposições cada um tem da modalidade; zero = exceção).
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
  select al.id, al.nome,
         (select count(*)::integer from public.estudio_reposicoes r
           where r.estudio_aluno_id = al.id and r.usada_aula_id is null and public.reposicao_estudio_liberada(r.aula_perdida_id)
             and r.valido_ate >= (a.inicio at time zone 'America/Sao_Paulo')::date
             and lower(btrim(r.modalidade)) = lower(btrim(t.modalidade))),
         exists (select 1 from public.turma_alunos ta join public.turmas tt on tt.id = ta.turma_id
                  where ta.estudio_aluno_id = al.id and tt.professor_id = auth.uid())
    from public.estudio_alunos al
   where al.estudio_id = a.estudio_id and al.situacao = 'ativo'
     and not exists (select 1 from public.turma_alunos ta where ta.turma_id = t.id and ta.estudio_aluno_id = al.id)
     and not exists (select 1 from public.presencas p where p.aula_turma_id = a.id and p.estudio_aluno_id = al.id)
   order by al.nome;
end
$$;

-- ─── Estúdio: dar ou tirar a reposição de uma falta (antes ou depois da aula) ─
create or replace function public.dar_reposicao_estudio(p_aula uuid, p_aluno uuid, p_dar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.aulas_turma;
  t public.turmas;
begin
  select * into a from public.aulas_turma where id = p_aula for update;
  if not found then
    raise exception 'Aula não encontrada.';
  end if;
  if a.professor_id is distinct from auth.uid() and not public.coordena_estudio(a.estudio_id) then
    raise exception 'Só o professor da aula ou a coordenação mexem na reposição.';
  end if;
  if not exists (select 1 from public.presencas where aula_turma_id = a.id and estudio_aluno_id = p_aluno
                    and situacao in ('falta', 'falta_avisada')) then
    raise exception 'Marque a falta do aluno primeiro.';
  end if;
  select * into t from public.turmas where id = a.turma_id;
  if p_dar then
    if not exists (select 1 from public.estudio_reposicoes where aula_perdida_id = a.id and estudio_aluno_id = p_aluno) then
      insert into public.estudio_reposicoes (estudio_id, estudio_aluno_id, modalidade, aula_perdida_id, valido_ate)
      values (a.estudio_id, p_aluno, t.modalidade, a.id,
              public.validade_reposicao_estudio(a.estudio_id, (a.inicio at time zone 'America/Sao_Paulo')::date));
    end if;
  else
    if exists (select 1 from public.estudio_reposicoes where aula_perdida_id = a.id and estudio_aluno_id = p_aluno and usada_aula_id is not null) then
      raise exception 'A reposição desta falta já foi usada.';
    end if;
    delete from public.estudio_reposicoes where aula_perdida_id = a.id and estudio_aluno_id = p_aluno;
  end if;
end
$$;

-- Quem ganhou reposição por faltar a esta aula (para o botão na lista da aula).
create or replace function public.reposicoes_da_aula(p_aula uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct r.estudio_aluno_id
    from public.estudio_reposicoes r
    join public.aulas_turma a on a.id = r.aula_perdida_id
   where r.aula_perdida_id = p_aula and public.papel_no_estudio(a.estudio_id) is not null;
$$;

-- ─── Gráfico de cargas: cada treino conta desde a última mudança ──────────
create or replace function public.evolucao_do_treino(p_vinculo uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.pode_ver_treino(p_vinculo) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'exercicio', x.exercicio_id, 'nome', x.nome, 'aula', x.aula_id, 'data', x.dia,
             'carga', x.carga_kg, 'repeticoes', x.repeticoes,
             'series', x.series, 'unidade', x.unidade, 'medida', x.medida,
             'desde', to_char(x.mudou_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'))
             order by x.quando)
      from (
        select r.*, coalesce(a.inicio, s.iniciado_em) as quando,
               to_char(coalesce(a.inicio, s.iniciado_em) at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as dia,
               t.mudou_em
          from public.treino_registros r
          left join public.aulas a on a.id = r.aula_id
          left join public.treinos_sozinho s on s.id = r.sessao_id
          left join public.vinculo_exercicios e on e.id = r.exercicio_id
          left join public.vinculo_treinos t on t.vinculo_id = p_vinculo
                and t.dia_semana = coalesce(e.dia_semana, a.treino_dia, s.treino_dia)
         where r.vinculo_id = p_vinculo and r.feito and (a.id is not null or s.id is not null)
      ) x
     where x.mudou_em is null or x.quando >= x.mudou_em), '[]'::jsonb);
end
$$;

revoke all on function public.avisar_falta_estudio(uuid, uuid, boolean) from public, anon;
revoke all on function public.dar_reposicao_estudio(uuid, uuid, boolean) from public, anon;
revoke all on function public.reposicoes_da_aula(uuid)                   from public, anon;
grant execute on function public.avisar_falta_estudio(uuid, uuid, boolean) to authenticated;
grant execute on function public.dar_reposicao_estudio(uuid, uuid, boolean) to authenticated;
grant execute on function public.reposicoes_da_aula(uuid)                   to authenticated;

commit;
