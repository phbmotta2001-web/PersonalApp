-- ═══════════════════════════════════════════════════════════════════════════
-- 84 · P-Bell: vídeo do exercício e "Não enviar" nos relatórios (decisão 131).
--
-- • Cada exercício da ficha pode ter um link do YouTube (opcional), com o vídeo de execução.
--   O aluno e o personal abrem o vídeo pela ficha e pela aula.
-- • Relatórios do mês: o personal pode tocar em "Não enviar"; o aviso dos relatórios daquele
--   mês sai do "Precisa de você". Dá para enviar depois, pela tela dos relatórios.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Vídeo do exercício ──────────────────────────────────────────────────
-- Só links do YouTube (https), até 300 letras.
create or replace function public.video_do_youtube(p_link text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_link is not null and char_length(p_link) <= 300
     and p_link ~* '^https://((www|m|music)\.)?(youtube\.com|youtu\.be)/[^\s]+$';
$$;

alter table public.vinculo_exercicios add column if not exists video text;
alter table public.vinculo_exercicios drop constraint if exists vinculo_exercicios_video_youtube;
alter table public.vinculo_exercicios
  add constraint vinculo_exercicios_video_youtube check (video is null or (char_length(video) <= 300
    and video ~* '^https://((www|m|music)\.)?(youtube\.com|youtu\.be)/[^\s]+$'));

-- Treino completo, agora com o vídeo de cada exercício.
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
                              'unidade', unidade, 'medida', medida, 'obs', observacao, 'video', video,
                              'proximas', public.proximas_series(series, repeticoes, carga_kg, ultimas_series))
                              order by dia_semana, ordem)
                              from public.vinculo_exercicios where vinculo_id = p_vinculo), '[]'::jsonb)
  );
end
$$;

-- ─── O personal salva o treino de um dia ──────────────────────────────────
-- Igual à versão anterior, agora com o vídeo.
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
                                             unidade, medida, observacao, video, grupo, ultimas_series, ultimas_em)
      values (p_vinculo, p_dia, i, v_nome, v_series, v_reps, v_carga,
              nullif(e ->> 'descanso', '')::smallint, v_unid, v_med, v_obs, v_video,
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

-- ─── Relatórios que o personal decidiu não enviar ─────────────────────────
create table if not exists public.relatorios_dispensados (
  personal_id    uuid not null references public.personais (id) on delete cascade,
  mes            date not null check (extract(day from mes) = 1),
  dispensado_em  timestamptz not null default now(),
  primary key (personal_id, mes)
);
alter table public.relatorios_dispensados enable row level security;
drop policy if exists "personal le os relatorios dispensados" on public.relatorios_dispensados;
create policy "personal le os relatorios dispensados" on public.relatorios_dispensados
  for select to authenticated using (personal_id = auth.uid());
revoke all on public.relatorios_dispensados from anon;
revoke insert, update, delete on public.relatorios_dispensados from authenticated;

create or replace function public.dispensar_relatorios_do_mes(p_mes date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.personais where id = auth.uid()) then
    raise exception 'Só o personal dispensa os relatórios.';
  end if;
  if p_mes is null or date_trunc('month', p_mes)::date >= date_trunc('month', public.hoje_brasilia())::date then
    raise exception 'Escolha um mês que já terminou.';
  end if;
  insert into public.relatorios_dispensados (personal_id, mes) values (auth.uid(), date_trunc('month', p_mes)::date)
  on conflict (personal_id, mes) do nothing;
end
$$;

revoke all on function public.video_do_youtube(text)              from public, anon, authenticated;
revoke all on function public.dispensar_relatorios_do_mes(date)   from public, anon;
grant execute on function public.dispensar_relatorios_do_mes(date) to authenticated;

commit;
