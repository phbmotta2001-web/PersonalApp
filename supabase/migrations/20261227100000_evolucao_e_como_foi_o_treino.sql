-- ═══════════════════════════════════════════════════════════════════════════
-- 99 · P-Bell: evolução, treinos feitos e "Como foi o treino?" para o aluno (decisão 155).
--
-- • Aba Treinos do aluno: "Minha evolução" (treinos e tempo no mês, gráfico de cada exercício)
--   e "Treinos feitos" (aulas e treinos feitos sozinho, juntos).
-- • O gráfico de cargas passa a contar também os treinos feitos sozinho.
-- • "Como foi o treino?": leve, na medida ou pesado, e dor ou desconforto (opcional). Ao
--   finalizar o treino sozinho e no Início do aluno depois da aula. Dor vai para o "Precisa de
--   você" do personal, com notificação, até ele tocar "Já vi".
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Respostas do "Como foi o treino?" ─────────────────────────────────────
create table if not exists public.treino_respostas (
  id            uuid primary key default gen_random_uuid(),
  vinculo_id    uuid not null references public.vinculos (id) on delete cascade,
  aula_id       uuid references public.aulas (id) on delete cascade,
  sessao_id     uuid references public.treinos_sozinho (id) on delete cascade,
  sensacao      text not null check (sensacao in ('leve', 'ok', 'pesado')),
  dor           text check (dor is null or char_length(dor) <= 300),
  respondido_em timestamptz not null default now(),
  dor_vista_em  timestamptz,
  check (num_nonnulls(aula_id, sessao_id) = 1),
  unique (aula_id),
  unique (sessao_id)
);
create index if not exists treino_respostas_vinculo on public.treino_respostas (vinculo_id, respondido_em desc);
alter table public.treino_respostas enable row level security;
drop policy if exists "aluno e personal veem as respostas" on public.treino_respostas;
create policy "aluno e personal veem as respostas" on public.treino_respostas
  for select to authenticated
  using (exists (select 1 from public.vinculos v where v.id = vinculo_id and (v.aluno_id = auth.uid() or v.personal_id = auth.uid())));

-- O aluno responde (de novo: troca a resposta). Dor: avisa o personal.
create or replace function public.responder_como_foi(p_aula uuid, p_sessao uuid, p_sensacao text, p_dor text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v       public.vinculos;
  v_vinc  uuid;
  v_dor   text := nullif(btrim(coalesce(p_dor, '')), '');
  antes   text;
begin
  if p_sensacao not in ('leve', 'ok', 'pesado') or num_nonnulls(p_aula, p_sessao) <> 1 then
    raise exception 'Escolha como foi o treino.';
  end if;
  if char_length(coalesce(v_dor, '')) > 300 then
    raise exception 'Use até 300 caracteres.';
  end if;
  if p_aula is not null then
    select a.vinculo_id into v_vinc from public.aulas a
     where a.id = p_aula and a.inicio <= now() and a.inicio > now() - interval '3 days'
       and a.situacao in ('agendada', 'confirmada', 'realizada');
  else
    select s.vinculo_id into v_vinc from public.treinos_sozinho s where s.id = p_sessao and s.aluno_id = auth.uid();
  end if;
  select * into v from public.vinculos where id = v_vinc and aluno_id = auth.uid();
  if v_vinc is null or not found then
    raise exception 'Treino não encontrado.';
  end if;
  select r.dor into antes from public.treino_respostas r where (r.aula_id = p_aula or r.sessao_id = p_sessao);
  if p_aula is not null then
    insert into public.treino_respostas (vinculo_id, aula_id, sensacao, dor)
    values (v.id, p_aula, p_sensacao, v_dor)
    on conflict (aula_id) do update set sensacao = excluded.sensacao, dor = excluded.dor, respondido_em = now(),
      dor_vista_em = case when excluded.dor is distinct from treino_respostas.dor then null else treino_respostas.dor_vista_em end;
  else
    insert into public.treino_respostas (vinculo_id, sessao_id, sensacao, dor)
    values (v.id, p_sessao, p_sensacao, v_dor)
    on conflict (sessao_id) do update set sensacao = excluded.sensacao, dor = excluded.dor, respondido_em = now(),
      dor_vista_em = case when excluded.dor is distinct from treino_respostas.dor then null else treino_respostas.dor_vista_em end;
  end if;
  if v_dor is not null and v_dor is distinct from antes then
    perform public.notificar(v.personal_id, 'dor_no_treino',
      coalesce(public.primeiro_nome_do_aluno(v.id), 'Seu aluno') || ' sentiu dor no treino', v_dor,
      '/agenda/alunos/' || v.id,
      p_chave => 'dor-no-treino:' || coalesce(p_aula, p_sessao)::text || ':' || extract(epoch from now())::bigint, p_vinculo => v.id);
  end if;
end
$$;

-- O personal viu a dor (sai do "Precisa de você").
create or replace function public.ja_vi_dor(p_resposta uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.treino_respostas r set dor_vista_em = now()
    from public.vinculos v
   where r.id = p_resposta and v.id = r.vinculo_id and v.personal_id = auth.uid();
  if not found then
    raise exception 'Resposta não encontrada.';
  end if;
end
$$;

-- Dores que o personal ainda não viu.
create or replace function public.dores_para_ver()
returns table (id uuid, vinculo_id uuid, aluno text, dor text, respondido_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.vinculo_id, public.primeiro_nome_do_aluno(v.id), r.dor, r.respondido_em
    from public.treino_respostas r
    join public.vinculos v on v.id = r.vinculo_id
   where v.personal_id = auth.uid() and v.situacao = 'ativo' and r.dor is not null and r.dor_vista_em is null
   order by r.respondido_em;
$$;

-- Aulas de hoje (já começadas) que o aluno ainda não respondeu: o cartão do Início.
create or replace function public.aulas_para_responder()
returns table (aula_id uuid, vinculo_id uuid, inicio timestamptz, personal text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.vinculo_id, a.inicio, public.primeiro_nome_do_personal(v.personal_id)
    from public.aulas a
    join public.vinculos v on v.id = a.vinculo_id and v.aluno_id = auth.uid() and v.situacao = 'ativo'
   where a.situacao in ('agendada', 'confirmada', 'realizada')
     and (a.fim <= now() or a.treino_encerrado_em is not null)
     and a.inicio >= public.instante_brasilia(public.hoje_brasilia(), 0)
     and not exists (select 1 from public.treino_respostas r where r.aula_id = a.id)
   order by a.inicio desc;
$$;

-- ─── Treinos feitos: aulas e treinos feitos sozinho, juntos ───────────────
create or replace function public.treinos_feitos(p_vinculo uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mes  timestamptz := public.instante_brasilia(date_trunc('month', public.hoje_brasilia())::date, 0);
  v_ant  timestamptz := public.instante_brasilia((date_trunc('month', public.hoje_brasilia()) - interval '1 month')::date, 0);
  lista  jsonb;
  resumo jsonb;
begin
  if not public.pode_ver_treino(p_vinculo) then
    return jsonb_build_object('lista', '[]'::jsonb, 'mes', 0, 'anterior', 0, 'minutos', 0);
  end if;
  with base as (
    select 'aula'::text as tipo, a.id, a.inicio as quando,
           coalesce(a.treino_dia, (select t.dia_semana from public.vinculo_treinos t
                                    where t.vinculo_id = a.vinculo_id
                                      and extract(dow from a.inicio at time zone 'America/Sao_Paulo')::smallint = any (t.dias)
                                    order by t.dia_semana limit 1)) as dia,
           greatest(1, round(extract(epoch from
             case when a.treino_iniciado_em is not null and a.treino_encerrado_em is not null
                  then a.treino_encerrado_em - a.treino_iniciado_em else a.fim - a.inicio end) / 60))::integer as minutos,
           (select count(*)::integer from public.treino_registros r where r.aula_id = a.id and r.feito) as feitos,
           (select r.sensacao from public.treino_respostas r where r.aula_id = a.id) as sensacao,
           (select r.dor from public.treino_respostas r where r.aula_id = a.id) as dor
      from public.aulas a
     where a.vinculo_id = p_vinculo and a.situacao in ('agendada', 'confirmada', 'realizada')
       and (a.fim <= now() or a.treino_encerrado_em is not null)
    union all
    select 'sozinho', s.id, s.iniciado_em, s.treino_dia,
           greatest(1, round(extract(epoch from coalesce(s.encerrado_em, now()) - s.iniciado_em) / 60))::integer,
           (select count(*)::integer from public.treino_registros r where r.sessao_id = s.id and r.feito),
           (select r.sensacao from public.treino_respostas r where r.sessao_id = s.id),
           (select r.dor from public.treino_respostas r where r.sessao_id = s.id)
      from public.treinos_sozinho s
     where s.vinculo_id = p_vinculo and s.encerrado_em is not null
  )
  select
    coalesce((select jsonb_agg(x order by x.quando desc) from (
      select b.tipo, b.id, b.quando, b.minutos, b.feitos, b.sensacao, b.dor,
             t.nome, t.texto as foco,
             (select count(*)::integer from public.vinculo_exercicios e where e.vinculo_id = p_vinculo and e.dia_semana = b.dia) as total
        from base b
        left join public.vinculo_treinos t on t.vinculo_id = p_vinculo and t.dia_semana = b.dia
       order by b.quando desc limit 30) x), '[]'::jsonb),
    jsonb_build_object(
      'mes', (select count(*) from base where quando >= v_mes),
      'anterior', (select count(*) from base where quando >= v_ant and quando < v_mes),
      'minutos', (select coalesce(sum(minutos), 0) from base where quando >= v_mes))
    into lista, resumo
    from (select 1) um;
  return resumo || jsonb_build_object('lista', lista);
end
$$;

-- ─── O gráfico de cargas conta também os treinos feitos sozinho ───────────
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
             'exercicio', r.exercicio_id, 'nome', r.nome, 'aula', r.aula_id,
             'data', to_char(coalesce(a.inicio, s.iniciado_em) at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
             'carga', r.carga_kg, 'repeticoes', r.repeticoes,
             'series', r.series, 'unidade', r.unidade, 'medida', r.medida)
             order by coalesce(a.inicio, s.iniciado_em))
      from public.treino_registros r
      left join public.aulas a on a.id = r.aula_id
      left join public.treinos_sozinho s on s.id = r.sessao_id
     where r.vinculo_id = p_vinculo and r.feito and (a.id is not null or s.id is not null)), '[]'::jsonb);
end
$$;

revoke all on function public.responder_como_foi(uuid, uuid, text, text) from public, anon;
revoke all on function public.ja_vi_dor(uuid)                            from public, anon;
revoke all on function public.dores_para_ver()                           from public, anon;
revoke all on function public.aulas_para_responder()                     from public, anon;
revoke all on function public.treinos_feitos(uuid)                       from public, anon;
grant execute on function public.responder_como_foi(uuid, uuid, text, text) to authenticated;
grant execute on function public.ja_vi_dor(uuid)                            to authenticated;
grant execute on function public.dores_para_ver()                           to authenticated;
grant execute on function public.aulas_para_responder()                     to authenticated;
grant execute on function public.treinos_feitos(uuid)                       to authenticated;

commit;
