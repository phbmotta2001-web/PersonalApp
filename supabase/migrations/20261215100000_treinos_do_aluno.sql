-- ═══════════════════════════════════════════════════════════════════════════
-- 87 · P-Bell: treinos do aluno (decisão 136).
--
-- • O personal cria e remove treinos (Treino A, B, C…), com nome, e liga cada um a
--   nenhum, um ou vários dias da semana. Cada dia da semana fica em um treino só.
-- • A aula usa o treino ligado ao dia da semana dela (o personal ainda pode trocar).
-- • Os treinos de hoje (um por dia da semana) viram "Treino de segunda", "Treino de
--   quarta"…, ligados ao mesmo dia. Nada se perde: exercícios, cargas e registros ficam.
--
-- Por dentro, o número que antes era o dia da semana (dia_semana, treino_dia) passa a
-- ser o número do treino (0 a 19); os dias da semana ficam em vinculo_treinos.dias.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Número do treino (0 a 19), nome e dias da semana ─────────────────────
alter table public.vinculo_treinos drop constraint if exists vinculo_treinos_dia_semana_check;
alter table public.vinculo_treinos add constraint vinculo_treinos_dia_semana_check check (dia_semana between 0 and 19);
alter table public.vinculo_exercicios drop constraint if exists vinculo_exercicios_dia_semana_check;
alter table public.vinculo_exercicios add constraint vinculo_exercicios_dia_semana_check check (dia_semana between 0 and 19);
alter table public.aulas drop constraint if exists aulas_treino_dia_check;
alter table public.aulas add constraint aulas_treino_dia_check check (treino_dia is null or treino_dia between 0 and 19);

alter table public.vinculo_treinos
  add column if not exists nome text check (nome is null or char_length(btrim(nome)) between 1 and 40),
  add column if not exists dias smallint[] not null default '{}'
    check (dias <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]);

comment on column public.vinculo_treinos.dia_semana is 'Número do treino do aluno (0 a 19). Antes da migração 87 era o dia da semana.';
comment on column public.vinculo_treinos.texto is 'O que será trabalhado (foco do treino).';
comment on column public.vinculo_treinos.dias is 'Dias da semana (0 = domingo) em que este treino é o da aula.';

-- Exercícios sem a linha do treino (não deveria haver): ganham a linha.
insert into public.vinculo_treinos (vinculo_id, dia_semana, texto)
select distinct e.vinculo_id, e.dia_semana, null::text
  from public.vinculo_exercicios e
 where not exists (select 1 from public.vinculo_treinos t where t.vinculo_id = e.vinculo_id and t.dia_semana = e.dia_semana)
on conflict do nothing;

-- Os treinos de hoje eram um por dia da semana: ficam ligados ao mesmo dia.
update public.vinculo_treinos
   set dias = array[dia_semana]::smallint[],
       nome = 'Treino de ' || (array['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'])[dia_semana + 1]
 where nome is null and dia_semana between 0 and 6;

-- ─── Leitura: treinos (nome, dias, foco) e exercícios ─────────────────────
create or replace function public.treino_completo(p_vinculo uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.pode_ver_treino(p_vinculo) then
    return jsonb_build_object('dias', '[]'::jsonb, 'exercicios', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia_semana, 'foco', texto, 'nome', nome, 'semana', to_jsonb(dias))
                                       order by dia_semana)
                        from public.vinculo_treinos where vinculo_id = p_vinculo), '[]'::jsonb),
    'exercicios', coalesce((select jsonb_agg(jsonb_build_object(
                              'id', id, 'dia', dia_semana, 'ordem', ordem, 'nome', nome, 'series', series,
                              'repeticoes', repeticoes, 'carga', carga_kg, 'descanso', descanso_seg,
                              'unidade', unidade, 'medida', medida, 'obs', observacao, 'video', video,
                              'proximas', public.proximas_series(series, repeticoes, carga_kg, ultimas_series))
                              order by dia_semana, ordem)
                              from public.vinculo_exercicios where vinculo_id = p_vinculo), '[]'::jsonb)
  );
end
$$;

-- O que se trabalha em cada dia da semana (para o "próximo treino"): o foco do treino
-- ligado ao dia, ou o nome dele.
create or replace function public.treino_do_vinculo(p_vinculo uuid)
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
  return coalesce((select jsonb_agg(jsonb_build_object('dia', d, 'texto', coalesce(t.texto, t.nome)) order by d)
                     from public.vinculo_treinos t, unnest(t.dias) as d
                    where t.vinculo_id = p_vinculo and coalesce(t.texto, t.nome) is not null), '[]'::jsonb);
end
$$;

-- O editor antigo só de texto (por dia da semana) não é mais usado pelo personal.
drop function if exists public.salvar_treino_vinculo(uuid, integer, text);

-- ─── Dias da semana: cada um em um treino só ──────────────────────────────
-- Devolve os dias válidos, sem repetição, em ordem.
create or replace function public.dias_do_treino(p_dias integer[])
returns smallint[]
language plpgsql
immutable
set search_path = ''
as $$
begin
  if exists (select 1 from unnest(coalesce(p_dias, '{}')) d where d is null or d not between 0 and 6) then
    raise exception 'Confira os dias da semana.';
  end if;
  return coalesce((select array_agg(distinct d::smallint order by d::smallint) from unnest(p_dias) d), '{}');
end
$$;

create or replace function public.vinculo_do_personal_para_treino(p_vinculo uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.vinculos where id = p_vinculo and personal_id = auth.uid() and situacao in ('ativo', 'convidado')) then
    raise exception 'Só o personal do aluno monta o treino.';
  end if;
end
$$;

-- ─── Criar, mudar (nome e dias) e remover ─────────────────────────────────
create or replace function public.criar_treino(p_vinculo uuid, p_nome text, p_dias integer[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := nullif(btrim(coalesce(p_nome, '')), '');
  v_dias smallint[] := public.dias_do_treino(p_dias);
  v_n    integer;
  v_qtd  integer;
begin
  perform public.vinculo_do_personal_para_treino(p_vinculo);
  perform 1 from public.vinculos where id = p_vinculo for update;
  select count(*) into v_qtd from public.vinculo_treinos where vinculo_id = p_vinculo;
  select min(n) into v_n from generate_series(0, 19) n
   where not exists (select 1 from public.vinculo_treinos where vinculo_id = p_vinculo and dia_semana = n)
     and not exists (select 1 from public.vinculo_exercicios where vinculo_id = p_vinculo and dia_semana = n);
  if v_n is null then
    raise exception 'Use no máximo 20 treinos por aluno.';
  end if;
  v_nome := coalesce(v_nome, 'Treino ' || chr(65 + least(v_qtd, 25)));
  if char_length(v_nome) > 40 then
    raise exception 'O nome do treino pode ter até 40 letras.';
  end if;
  update public.vinculo_treinos t
     set dias = coalesce((select array_agg(d order by d) from unnest(t.dias) d where d <> all (v_dias)), '{}'), atualizado_em = now()
   where t.vinculo_id = p_vinculo and t.dias && v_dias;
  insert into public.vinculo_treinos (vinculo_id, dia_semana, texto, nome, dias)
  values (p_vinculo, v_n, null, v_nome, v_dias);
  return v_n;
end
$$;

create or replace function public.salvar_dados_do_treino(p_vinculo uuid, p_treino integer, p_nome text, p_dias integer[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := nullif(btrim(coalesce(p_nome, '')), '');
  v_dias smallint[] := public.dias_do_treino(p_dias);
begin
  perform public.vinculo_do_personal_para_treino(p_vinculo);
  if v_nome is null or char_length(v_nome) > 40 then
    raise exception 'Dê um nome ao treino (até 40 letras).';
  end if;
  if not exists (select 1 from public.vinculo_treinos where vinculo_id = p_vinculo and dia_semana = p_treino) then
    raise exception 'Treino não encontrado.';
  end if;
  update public.vinculo_treinos t
     set dias = coalesce((select array_agg(d order by d) from unnest(t.dias) d where d <> all (v_dias)), '{}'), atualizado_em = now()
   where t.vinculo_id = p_vinculo and t.dia_semana <> p_treino and t.dias && v_dias;
  update public.vinculo_treinos set nome = v_nome, dias = v_dias, atualizado_em = now()
   where vinculo_id = p_vinculo and dia_semana = p_treino;
end
$$;

-- Os registros das aulas ficam (com o nome do exercício) para o gráfico e o relatório.
create or replace function public.remover_treino(p_vinculo uuid, p_treino integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.vinculo_do_personal_para_treino(p_vinculo);
  delete from public.vinculo_exercicios where vinculo_id = p_vinculo and dia_semana = p_treino;
  delete from public.vinculo_treinos where vinculo_id = p_vinculo and dia_semana = p_treino;
  update public.aulas set treino_dia = null where vinculo_id = p_vinculo and treino_dia = p_treino;
end
$$;

-- ─── Salvar o treino (foco e exercícios) ──────────────────────────────────
-- Igual à versão anterior (migração 84), com p_dia = número do treino (0 a 19). O treino não
-- some quando fica sem exercícios: para tirar, é remover_treino.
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

  insert into public.vinculo_treinos (vinculo_id, dia_semana, texto, nome)
  values (p_vinculo, p_dia, v_foco, 'Treino ' || chr(65 + least(p_dia, 25)))
  on conflict (vinculo_id, dia_semana) do update set texto = excluded.texto, atualizado_em = now();
end
$$;

revoke all on function public.dias_do_treino(integer[])                                   from public, anon, authenticated;
revoke all on function public.vinculo_do_personal_para_treino(uuid)                       from public, anon, authenticated;
revoke all on function public.criar_treino(uuid, text, integer[])                         from public, anon;
revoke all on function public.salvar_dados_do_treino(uuid, integer, text, integer[])      from public, anon;
revoke all on function public.remover_treino(uuid, integer)                               from public, anon;
grant execute on function public.criar_treino(uuid, text, integer[])                      to authenticated;
grant execute on function public.salvar_dados_do_treino(uuid, integer, text, integer[])   to authenticated;
grant execute on function public.remover_treino(uuid, integer)                            to authenticated;

commit;
