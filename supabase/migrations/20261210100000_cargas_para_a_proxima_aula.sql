-- ═══════════════════════════════════════════════════════════════════════════
-- 82 · P-Bell: carga e repetições mudadas na aula passam para a próxima (decisão 129).
--
-- • Quando o personal ou o aluno muda a carga ou as repetições na aula, os valores novos,
--   série por série, já ficam na ficha para a próxima aula (mesmo sem marcar "feito").
-- • O mesmo exercício em outros dias (nome, séries, repetições e unidade iguais) anda junto:
--   o que muda na segunda aparece na quarta. Exercícios montados de outro jeito não se misturam.
-- • O número de séries continua o da ficha. Uma faixa como "8-12" continua escrita na ficha.
-- • Mudar a carga ou as repetições na ficha vale mais do que o que veio das aulas.
-- • Fichas que já existem: recebem os valores da última aula registrada, menos quando o
--   treino daquele dia foi salvo na ficha depois desse registro (vale o que está na ficha).
-- • Os registros das aulas e o gráfico de evolução não mudam.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

alter table public.vinculo_exercicios
  -- O mesmo exercício em dias diferentes tem o mesmo grupo (no máximo um por dia).
  add column grupo uuid not null default gen_random_uuid(),
  -- Últimos valores usados nas aulas: [{"c": carga, "r": repetições ou segundos}].
  add column ultimas_series jsonb not null default '[]'::jsonb,
  -- Início da aula de onde vieram (uma aula mais antiga não substitui uma mais nova).
  add column ultimas_em timestamptz;
create index vinculo_exercicios_grupo on public.vinculo_exercicios (vinculo_id, grupo);

-- Como as séries estavam antes da primeira mudança na aula (para destacar o que mudou).
alter table public.treino_registros add column base jsonb;

-- ─── Séries com que a próxima aula começa ─────────────────────────────────
create or replace function public.proximas_series(p_series integer, p_repeticoes text, p_carga numeric, p_ultimas jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object(
           'c', coalesce((u.x ->> 'c')::numeric, p_carga),
           'r', coalesce((u.x ->> 'r')::integer, left(substring(p_repeticoes from '[0-9]+'), 4)::integer)) order by i)
    from generate_series(0, greatest(1, coalesce(p_series, jsonb_array_length(p_ultimas))) - 1) i
    -- Série a mais do que as guardadas: repete a última.
    cross join lateral (select p_ultimas -> least(i, jsonb_array_length(p_ultimas) - 1) as x) u;
$$;

-- Guarda na ficha as séries da aula. Campo vazio (ou 0 repetições) mantém o valor anterior.
-- p_grupo: leva também para o mesmo exercício nos outros dias.
create or replace function public.levar_series_para_ficha(p_exercicio uuid, p_lista jsonb, p_inicio timestamptz, p_grupo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ex       public.vinculo_exercicios;
  v_antes  jsonb;
  v_novas  jsonb;
  v_usadas jsonb;
  v_n      integer;
  v_carga  numeric;
  v_reps   integer;
begin
  select * into ex from public.vinculo_exercicios where id = p_exercicio for update;
  if not found or jsonb_array_length(p_lista) = 0 or p_inicio < ex.ultimas_em then
    return;
  end if;
  v_antes := public.proximas_series(ex.series, ex.repeticoes, ex.carga_kg, ex.ultimas_series);
  -- Tirar uma série na aula não muda o número de séries da ficha.
  v_n := greatest(jsonb_array_length(p_lista), coalesce(ex.series, 0));
  select jsonb_agg(jsonb_build_object(
           'c', coalesce((p_lista -> i ->> 'c')::numeric, (a.x ->> 'c')::numeric),
           'r', coalesce(nullif((p_lista -> i ->> 'r')::integer, 0), (a.x ->> 'r')::integer)) order by i)
    into v_novas
    from generate_series(0, v_n - 1) i
    cross join lateral (select v_antes -> least(i, jsonb_array_length(v_antes) - 1) as x) a;

  -- Com o mesmo valor em todas as séries, a carga e as repetições da ficha também mudam.
  v_usadas := public.proximas_series(ex.series, ex.repeticoes, ex.carga_kg, v_novas);
  select case when count(x ->> 'c') = count(*) and count(distinct (x ->> 'c')::numeric) = 1 then max((x ->> 'c')::numeric) end,
         case when count(x ->> 'r') = count(*) and count(distinct (x ->> 'r')::integer) = 1 then max((x ->> 'r')::integer) end
    into v_carga, v_reps
    from jsonb_array_elements(v_usadas) x;

  update public.vinculo_exercicios
     set ultimas_series = v_novas,
         ultimas_em = p_inicio,
         carga_kg = coalesce(v_carga, carga_kg),
         repeticoes = case when v_reps is not null and (repeticoes is null or repeticoes ~ '^[0-9]+$') then v_reps::text else repeticoes end
   where vinculo_id = ex.vinculo_id
     and (id = ex.id or (p_grupo and grupo = ex.grupo and (ultimas_em is null or ultimas_em <= p_inicio)));
end
$$;

-- O mesmo exercício em outro dia: mesmo nome, séries, repetições e unidade.
create or replace function public.exercicio_igual_em_outro_dia(p_vinculo uuid, p_dia integer, p_nome text, p_unidade text,
                                                               p_medida text, p_series integer, p_repeticoes text)
returns public.vinculo_exercicios
language sql
stable
security definer
set search_path = ''
as $$
  select x.*
    from public.vinculo_exercicios x
   where x.vinculo_id = p_vinculo and x.dia_semana <> p_dia
     and lower(btrim(x.nome)) = lower(btrim(p_nome))
     and x.unidade = p_unidade and x.medida = p_medida
     and x.series is not distinct from p_series
     and x.repeticoes is not distinct from p_repeticoes
     and not exists (select 1 from public.vinculo_exercicios y
                      where y.vinculo_id = p_vinculo and y.dia_semana = p_dia and y.grupo = x.grupo)
   order by x.ultimas_em desc nulls last, x.atualizado_em desc, x.dia_semana, x.ordem
   limit 1;
$$;

-- ─── Leitura da ficha e da aula ───────────────────────────────────────────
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
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia_semana, 'foco', texto) order by dia_semana)
                        from public.vinculo_treinos where vinculo_id = p_vinculo), '[]'::jsonb),
    'exercicios', coalesce((select jsonb_agg(jsonb_build_object(
                              'id', id, 'dia', dia_semana, 'ordem', ordem, 'nome', nome, 'series', series,
                              'repeticoes', repeticoes, 'carga', carga_kg, 'descanso', descanso_seg,
                              'unidade', unidade, 'medida', medida, 'obs', observacao,
                              'proximas', public.proximas_series(series, repeticoes, carga_kg, ultimas_series))
                              order by dia_semana, ordem)
                              from public.vinculo_exercicios where vinculo_id = p_vinculo), '[]'::jsonb)
  );
end
$$;

create or replace function public.treino_da_aula(p_aula uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.aulas;
begin
  a := public.aula_do_treino(p_aula, false);
  return jsonb_build_object(
    'dia', a.treino_dia,
    'iniciado', a.treino_iniciado_em,
    'encerrado', a.treino_encerrado_em,
    'registros', coalesce((select jsonb_agg(jsonb_build_object('exercicio', exercicio_id, 'feito', feito, 'series', series, 'base', base))
                             from public.treino_registros where aula_id = a.id and exercicio_id is not null), '[]'::jsonb));
end
$$;

-- ─── Registro na aula: o que mudou já vai para a ficha ────────────────────
create or replace function public.registrar_series(p_aula uuid, p_exercicio uuid, p_feito boolean, p_series jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a       public.aulas;
  ex      public.vinculo_exercicios;
  s       jsonb;
  lista   jsonb := '[]'::jsonb;
  v_base  jsonb;
  v_antes jsonb;
  c       numeric;
  r       integer;
begin
  a := public.aula_do_treino(p_aula, true);
  select * into ex from public.vinculo_exercicios where id = p_exercicio and vinculo_id = a.vinculo_id for update;
  if not found then
    raise exception 'Exercício não encontrado no treino.';
  end if;
  if jsonb_typeof(coalesce(p_series, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_series, '[]'::jsonb)) > 20 then
    raise exception 'Use no máximo 20 séries.';
  end if;
  for s in select * from jsonb_array_elements(coalesce(p_series, '[]'::jsonb)) loop
    c := nullif(s ->> 'c', '')::numeric;
    r := nullif(s ->> 'r', '')::numeric::integer;
    if c is not null and c not between 0 and 2000 then
      raise exception 'Confira a carga.';
    end if;
    if r is not null and r not between 0 and 3600 then
      raise exception 'Confira as repetições.';
    end if;
    lista := lista || jsonb_build_array(jsonb_build_object('c', c, 'r', r));
  end loop;

  v_base := public.proximas_series(ex.series, ex.repeticoes, ex.carga_kg, ex.ultimas_series);
  select t.series into v_antes from public.treino_registros t where t.aula_id = a.id and t.exercicio_id = ex.id;

  insert into public.treino_registros (aula_id, vinculo_id, exercicio_id, nome, feito, series, unidade, medida, carga_kg, repeticoes, registrado_por, base)
  values (a.id, a.vinculo_id, ex.id, ex.nome, coalesce(p_feito, false), lista, ex.unidade, ex.medida,
          (select max((x ->> 'c')::numeric) from jsonb_array_elements(lista) x),
          (select least(max((x ->> 'r')::integer), 500) from jsonb_array_elements(lista) x),
          auth.uid(), v_base)
  on conflict (aula_id, exercicio_id) do update
     set feito = excluded.feito, series = excluded.series, unidade = excluded.unidade, medida = excluded.medida,
         carga_kg = excluded.carga_kg, repeticoes = excluded.repeticoes,
         nome = excluded.nome, registrado_por = excluded.registrado_por, atualizado_em = now();

  -- Só marcar ou desmarcar, sem mudar valores, não mexe na ficha.
  if lista is distinct from coalesce(v_antes, v_base) then
    perform public.levar_series_para_ficha(ex.id, lista, a.inicio, true);
  end if;
end
$$;

-- ─── O personal salva o treino de um dia ──────────────────────────────────
-- carga_antes e repeticoes_antes: o que a tela mostrava ao abrir. Se a pessoa não mudou o campo,
-- fica o valor do banco (pode ter vindo de uma aula enquanto a tela estava aberta).
-- limpar: usar a carga e as repetições da ficha em todas as séries.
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
  if p_dia is null or p_dia not between 0 and 6 then
    raise exception 'Escolha o dia da semana.';
  end if;
  if char_length(coalesce(v_foco, '')) > 120 then
    raise exception 'O que será trabalhado no dia pode ter até 120 letras.';
  end if;
  if jsonb_typeof(coalesce(p_exercicios, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_exercicios, '[]'::jsonb)) > 40 then
    raise exception 'Use no máximo 40 exercícios por dia.';
  end if;

  -- Primeiro saem os exercícios tirados do dia (os novos podem entrar no grupo deles).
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
      v_outro := lower(v_nome) <> lower(btrim(o.nome));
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
             unidade = v_unid, medida = v_med, observacao = v_obs,
             ultimas_series = v_ult, atualizado_em = now()
       where id = o.id;
      if v_outro or v_unid <> o.unidade or v_med <> o.medida or v_series is distinct from o.series
         or v_reps is distinct from o.repeticoes then
        -- Montado de outro jeito: sai do grupo e entra no de um exercício igual, se houver.
        g := public.exercicio_igual_em_outro_dia(p_vinculo, p_dia, v_nome, v_unid, v_med, v_series, v_reps);
        update public.vinculo_exercicios set grupo = coalesce(g.grupo, gen_random_uuid()) where id = o.id;
      elsif v_tira_c or v_tira_r then
        -- Só a carga mudou: vale também para o mesmo exercício nos outros dias.
        -- As repetições de cada dia ficam como estão.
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
                                             unidade, medida, observacao, grupo, ultimas_series, ultimas_em)
      values (p_vinculo, p_dia, i, v_nome, v_series, v_reps, v_carga,
              nullif(e ->> 'descanso', '')::smallint, v_unid, v_med, v_obs,
              coalesce(g.grupo, gen_random_uuid()), v_ult, g.ultimas_em);
    end if;
    i := i + 1;
  end loop;

  if v_foco is null and i = 0 then
    delete from public.vinculo_treinos where vinculo_id = p_vinculo and dia_semana = p_dia;
  else
    insert into public.vinculo_treinos (vinculo_id, dia_semana, texto) values (p_vinculo, p_dia, v_foco)
    on conflict (vinculo_id, dia_semana) do update set texto = excluded.texto, atualizado_em = now();
  end if;
end
$$;

-- ─── Fichas que já existem ────────────────────────────────────────────────
-- 1) Junta o mesmo exercício dos dias diferentes (repetido no mesmo dia: 1º com 1º, 2º com 2º).
with numerados as (
  select id, vinculo_id, lower(btrim(nome)) as nome, unidade, medida, series, repeticoes,
         row_number() over (partition by vinculo_id, dia_semana, lower(btrim(nome)), unidade, medida, series, repeticoes
                            order by ordem, id) as vez
    from public.vinculo_exercicios
), grupos as (
  select id, first_value(id) over (partition by vinculo_id, nome, unidade, medida, series, repeticoes, vez order by id) as grupo
    from numerados
)
update public.vinculo_exercicios v set grupo = g.grupo from grupos g where g.id = v.id;

-- 2) Leva os valores da última aula registrada. O registro sem ligação com a ficha (treino
--    copiado por cima) só entra se o aluno tiver um único exercício com esse nome.
do $$
declare
  x record;
begin
  for x in
    with candidatos as (
      select v.id as exercicio, v.atualizado_em as ficha_em, a.inicio, r.atualizado_em as registro_em,
             case when jsonb_array_length(r.series) > 0 then r.series
                  else jsonb_build_array(jsonb_build_object('c', r.carga_kg, 'r', r.repeticoes)) end as series
        from public.vinculo_exercicios v
        join public.treino_registros r on r.vinculo_id = v.vinculo_id and r.unidade = v.unidade and r.medida = v.medida
        join public.aulas a on a.id = r.aula_id and a.situacao in ('agendada', 'confirmada', 'realizada')
       where (r.exercicio_id in (select y.id from public.vinculo_exercicios y where y.vinculo_id = v.vinculo_id and y.grupo = v.grupo)
              or (r.exercicio_id is null and lower(btrim(r.nome)) = lower(btrim(v.nome))
                  and (select count(distinct y.grupo) from public.vinculo_exercicios y
                        where y.vinculo_id = v.vinculo_id and lower(btrim(y.nome)) = lower(btrim(v.nome))) = 1))
         and (r.carga_kg is not null or r.repeticoes is not null)
    ), ultimos as (
      select distinct on (exercicio) * from candidatos order by exercicio, inicio desc, registro_em desc
    )
    select * from ultimos where registro_em > ficha_em
  loop
    perform public.levar_series_para_ficha(x.exercicio, x.series, x.inicio, false);
  end loop;
end
$$;

revoke all on function public.proximas_series(integer, text, numeric, jsonb)                                    from public, anon, authenticated;
revoke all on function public.levar_series_para_ficha(uuid, jsonb, timestamptz, boolean)                        from public, anon, authenticated;
revoke all on function public.exercicio_igual_em_outro_dia(uuid, integer, text, text, text, integer, text)      from public, anon, authenticated;

commit;
