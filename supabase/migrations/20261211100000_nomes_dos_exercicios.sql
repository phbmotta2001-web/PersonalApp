-- ═══════════════════════════════════════════════════════════════════════════
-- 83 · P-Bell: nomes dos exercícios (decisão 130).
--
-- • Ao montar o treino, o app sugere os nomes que o personal já usa nas próprias fichas,
--   com qualquer aluno. Cada personal só vê os nomes das próprias fichas.
-- • Para ligar o mesmo exercício em dias diferentes, acentos e espaços extras deixam de
--   contar ("Tríceps corda" e "triceps  corda" são iguais). Palavras diferentes continuam
--   separadas. As séries, as repetições e a unidade ainda precisam ser iguais.
-- • Fichas que já existem: os exercícios que só não estavam ligados por causa de acentos ou
--   espaços são ligados. O valor da aula mais recente vale para os dois, menos no treino
--   que foi salvo na ficha depois dessa aula. Os nomes escritos não mudam.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- O nome para comparar: sem acentos, sem espaços extras e em minúsculas.
create or replace function public.nome_do_exercicio(p_nome text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
           lower(regexp_replace(normalize(coalesce(p_nome, ''), NFD), '[\u0300-\u036f]', '', 'g')),
           '[\s\u00a0]+', ' ', 'g'));
$$;

-- Nomes que o personal usa nas fichas. Com mais de um jeito de escrever, fica o mais usado.
create or replace function public.meus_nomes_de_exercicios()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with usados as (
    select public.nome_do_exercicio(e.nome) as chave, btrim(e.nome) as nome, count(*) as vezes, max(e.atualizado_em) as em
      from public.vinculo_exercicios e
      join public.vinculos v on v.id = e.vinculo_id
     where v.personal_id = auth.uid()
     group by 1, 2
  ), escolhidos as (
    select distinct on (chave) chave, nome, sum(vezes) over (partition by chave) as total
      from usados
     order by chave, vezes desc, em desc, nome
  ), limite as (
    select chave, nome from escolhidos order by total desc, chave limit 1000
  )
  select coalesce(array_agg(nome order by chave), '{}') from limite;
$$;

-- O mesmo exercício em outro dia: mesmo nome (sem contar acentos e espaços extras), séries,
-- repetições e unidade.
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
     and public.nome_do_exercicio(x.nome) = public.nome_do_exercicio(p_nome)
     and x.unidade = p_unidade and x.medida = p_medida
     and x.series is not distinct from p_series
     and x.repeticoes is not distinct from p_repeticoes
     and not exists (select 1 from public.vinculo_exercicios y
                      where y.vinculo_id = p_vinculo and y.dia_semana = p_dia and y.grupo = x.grupo)
   order by x.ultimas_em desc nulls last, x.atualizado_em desc, x.dia_semana, x.ordem
   limit 1;
$$;

-- ─── O personal salva o treino de um dia ──────────────────────────────────
-- Igual à versão anterior, mas corrigir só acentos ou espaços não conta como outro exercício.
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
do $$
declare
  x        record;
  a        public.vinculo_exercicios;
  b        public.vinculo_exercicios;
  v_fonte  public.vinculo_exercicios;
  v_grupos uuid[] := '{}';
  v_grupo  uuid;
begin
  for x in
    select p.id as a_id, q.id as b_id
      from public.vinculo_exercicios p
      join public.vinculo_exercicios q
        on q.vinculo_id = p.vinculo_id and q.dia_semana > p.dia_semana
       and q.unidade = p.unidade and q.medida = p.medida
       and q.series is not distinct from p.series
       and q.repeticoes is not distinct from p.repeticoes
       and public.nome_do_exercicio(q.nome) = public.nome_do_exercicio(p.nome)
       -- Só os que não eram iguais antes: os outros já foram tratados na migração 82.
       and lower(btrim(q.nome)) <> lower(btrim(p.nome))
     order by p.vinculo_id, p.dia_semana, p.ordem, p.id, q.dia_semana, q.ordem, q.id
  loop
    select * into a from public.vinculo_exercicios where id = x.a_id;
    select * into b from public.vinculo_exercicios where id = x.b_id;
    -- Já estão juntos, ou juntar deixaria dois exercícios do mesmo dia no grupo.
    continue when a.grupo = b.grupo or exists (
      select 1 from public.vinculo_exercicios m
        join public.vinculo_exercicios n on n.vinculo_id = m.vinculo_id and n.dia_semana = m.dia_semana
       where m.vinculo_id = a.vinculo_id and m.grupo = a.grupo and n.grupo = b.grupo);
    update public.vinculo_exercicios set grupo = a.grupo where vinculo_id = a.vinculo_id and grupo = b.grupo;
    v_grupos := array_append(v_grupos, a.grupo);
  end loop;

  -- Leva os valores da aula mais recente aos exercícios que acabaram de ser ligados.
  for v_grupo in select distinct g from unnest(v_grupos) g loop
    select * into v_fonte from public.vinculo_exercicios
     where grupo = v_grupo and ultimas_em is not null
     order by ultimas_em desc, atualizado_em desc, id limit 1;
    continue when not found;
    update public.vinculo_exercicios
       set carga_kg = v_fonte.carga_kg, ultimas_series = v_fonte.ultimas_series, ultimas_em = v_fonte.ultimas_em
     where vinculo_id = v_fonte.vinculo_id and grupo = v_grupo and id <> v_fonte.id
       and (ultimas_em is null or ultimas_em < v_fonte.ultimas_em)
       and atualizado_em < v_fonte.ultimas_em
       and repeticoes is not distinct from v_fonte.repeticoes;
  end loop;
end
$$;

revoke all on function public.nome_do_exercicio(text)        from public, anon, authenticated;
revoke all on function public.meus_nomes_de_exercicios()     from public, anon;
grant execute on function public.meus_nomes_de_exercicios()  to authenticated;

commit;
