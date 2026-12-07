-- ═══════════════════════════════════════════════════════════════════════════
-- P-Bell: mensalidade de quem paga por aula conta as aulas de cada mês.
--
-- Decisão 139 (07/12/2026): com "Valor por aula", a mensalidade era aula × vezes por
-- semana × 4 semanas (2× por semana a R$ 150 = R$ 1.200), mas há meses com 9 ou 10 aulas.
-- Agora cada mensalidade é o valor da aula × as aulas marcadas no período dela (de um
-- vencimento ao dia antes do próximo), pelo mesmo calendário das aulas.
-- • Vale para as mensalidades novas e para as em aberto que ainda não terminaram
--   (a deste mês é recalculada). Desconto de pausa já lançado continua descontado.
-- • Mudar o valor da aula, os dias ou a frequência recalcula as em aberto.
-- • Vale também para quem paga pela tabela de valores (que é o valor de cada aula).
-- • Quem tem mensalidade fixa digitada ou plano online não muda.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Aulas marcadas num período (mesmo calendário de gerar_aulas) ──────────
create or replace function public.aulas_no_periodo(p_matricula uuid, p_de date, p_ate date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.matriculas m
    join public.matricula_horarios h on h.matricula_id = m.id
    join generate_series(p_de, p_ate, interval '1 day') as d(dia) on h.dia_semana = extract(dow from d.dia)
   where m.id = p_matricula
     and ((d.dia::date - date_trunc('week', m.horarios_desde)::date) / 7) % m.intervalo_semanas = 0;
$$;

-- ─── Valor de um período pelas aulas ───────────────────────────────────────
-- Por aula: aulas do período × valor da aula. Mensalidade fixa: a proporção da
-- mensalidade pelas aulas, sem passar dela (como na migração 86).
create or replace function public.valor_pelas_aulas(p_matricula uuid, p_de date, p_ate date)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m        public.matriculas;
  v_n      integer;
  v_aulas  integer;
begin
  select * into m from public.matriculas where id = p_matricula;
  if not found or m.valor_centavos is null then
    return null;
  end if;
  select count(*) into v_n from public.matricula_horarios where matricula_id = m.id;
  if v_n = 0 then
    return case when m.modalidade = 'online' then m.valor_centavos end;
  end if;
  v_aulas := public.aulas_no_periodo(m.id, p_de, p_ate);
  if v_aulas = 0 then
    return null;
  end if;
  if m.valor_aula_centavos is not null then
    return v_aulas * m.valor_aula_centavos;
  end if;
  -- Valor de cada aula = mensalidade ÷ aulas do ciclo (vezes × 4 semanas ÷ N × meses do plano).
  return least(m.valor_centavos,
               greatest(1, round(m.valor_centavos::numeric * v_aulas * m.intervalo_semanas
                                 / (v_n * 4 * m.ciclo_meses))::integer));
end
$$;

-- ─── Cobranças: por aula, cada mensalidade pelas aulas do período ──────────
create or replace function public.gerar_cobrancas(p_matricula uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m          public.matriculas;
  v_limite   date := public.hoje_brasilia() + 7;
  v_criada   date;
  v_primeiro date;
  v_valor    integer;
  v_ultima   date;
  v_fim      date;
  d          date;
begin
  select * into m from public.matriculas where id = p_matricula and situacao = 'ativa';
  if not found or m.valor_centavos is null or m.dia_vencimento is null then
    return;
  end if;
  v_criada := (m.criada_em at time zone 'America/Sao_Paulo')::date;
  -- Primeiro vencimento normal: no dia escolhido, depois de um ciclo inteiro do início.
  v_primeiro := public.proxima_data_no_dia(
                  (m.inicio + make_interval(months => m.ciclo_meses - 1))::date, m.dia_vencimento);

  -- 1ª cobrança: no início, pelas aulas marcadas até o primeiro vencimento normal.
  if m.inicio <= v_limite and m.inicio >= v_criada then
    v_valor := public.valor_pelas_aulas(m.id, m.inicio, v_primeiro - 1);
    if v_valor is not null then
      insert into public.cobrancas (personal_id, vinculo_id, aluno_id, matricula_id, tipo, periodo_inicio, periodo_fim,
                                    vencimento, valor_centavos)
      values (m.personal_id, m.vinculo_id, m.aluno_id, m.id, 'mensalidade', m.inicio, v_primeiro - 1, m.inicio, v_valor)
      on conflict (matricula_id, vencimento) where tipo = 'mensalidade' do nothing;
    end if;
  end if;

  -- As seguintes: uma por ciclo, no dia do vencimento, sempre depois da última que já existe.
  -- Mensalidade fixa: o valor cheio. Por aula: as aulas do período (sem aula, sem cobrança).
  select max(vencimento) into v_ultima
    from public.cobrancas where matricula_id = m.id and tipo = 'mensalidade';
  d := v_primeiro;
  while d <= v_limite and (m.fim is null or d <= m.fim) loop
    if d >= v_criada and (v_ultima is null or d > v_ultima) then
      v_fim := public.somar_meses_no_dia(d, m.ciclo_meses, m.dia_vencimento) - 1;
      v_valor := case when m.valor_aula_centavos is null then m.valor_centavos
                      else public.valor_pelas_aulas(m.id, d, v_fim) end;
      if v_valor is not null then
        insert into public.cobrancas (personal_id, vinculo_id, aluno_id, matricula_id, tipo, periodo_inicio, periodo_fim,
                                      vencimento, valor_centavos)
        values (m.personal_id, m.vinculo_id, m.aluno_id, m.id, 'mensalidade', d, v_fim, d, v_valor)
        on conflict (matricula_id, vencimento) where tipo = 'mensalidade' do nothing;
      end if;
    end if;
    d := public.somar_meses_no_dia(d, m.ciclo_meses, m.dia_vencimento);
  end loop;
end
$$;

-- ─── Recalcular as mensalidades em aberto de quem paga por aula ────────────
-- Só as que ainda não terminaram; o desconto de pausa já lançado continua descontado.
create or replace function public.recalcular_mensalidades_por_aula(p_matricula uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.matriculas;
begin
  select * into m from public.matriculas where id = p_matricula and situacao = 'ativa';
  if not found or m.valor_aula_centavos is null then
    return;
  end if;
  update public.cobrancas c
     set valor_centavos = greatest(1, x.novo - c.desconto_centavos), atualizada_em = now()
    from (
      select c2.id, public.valor_pelas_aulas(m.id, c2.periodo_inicio, c2.periodo_fim) as novo
        from public.cobrancas c2
       where c2.matricula_id = m.id and c2.tipo = 'mensalidade' and c2.situacao = 'aberta'
         and c2.periodo_inicio is not null and c2.periodo_fim is not null
         and c2.periodo_fim >= public.hoje_brasilia()
    ) x
   where c.id = x.id and x.novo is not null
     and greatest(1, x.novo - c.desconto_centavos) <> c.valor_centavos;
end
$$;

-- Valor da aula, frequência ou início do calendário mudou: recalcula.
create or replace function public.matriculas_recalcular_por_aula()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.valor_aula_centavos is not null
     and (new.valor_aula_centavos is distinct from old.valor_aula_centavos
          or new.intervalo_semanas is distinct from old.intervalo_semanas
          or new.horarios_desde is distinct from old.horarios_desde) then
    perform public.recalcular_mensalidades_por_aula(new.id);
  end if;
  return new;
end
$$;

drop trigger if exists matriculas_recalcular_por_aula on public.matriculas;
create trigger matriculas_recalcular_por_aula
  after update of valor_aula_centavos, intervalo_semanas, horarios_desde on public.matriculas
  for each row execute function public.matriculas_recalcular_por_aula();

-- Dias de aula gravados: gera a 1ª mensalidade e recalcula as em aberto (por aula).
create or replace function public.matricula_horarios_gerar_cobrancas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in select distinct matricula_id from novos loop
    perform public.gerar_cobrancas(r.matricula_id);
    perform public.recalcular_mensalidades_por_aula(r.matricula_id);
  end loop;
  return null;
end
$$;

revoke all on function public.aulas_no_periodo(uuid, date, date)           from public, anon, authenticated;
revoke all on function public.recalcular_mensalidades_por_aula(uuid)       from public, anon, authenticated;
revoke all on function public.matriculas_recalcular_por_aula()             from public, anon, authenticated;

-- ─── Acerto: quem paga pela tabela de valores também paga por aula ─────────
-- (presencial e híbrido; a tabela é o valor de cada aula). O valor da aula sai da
-- mensalidade gravada (aula × vezes × 4 ÷ N semanas × meses do plano).
update public.matriculas m
   set valor_aula_centavos = x.aula
  from (
    select m2.id,
           round(m2.valor_centavos::numeric * m2.intervalo_semanas / (count(*) * 4 * m2.ciclo_meses))::integer as aula
      from public.matriculas m2
      join public.matricula_horarios h on h.matricula_id = m2.id
     where m2.situacao = 'ativa' and not m2.valor_fora_do_padrao and m2.modalidade in ('presencial', 'hibrido')
       and m2.valor_centavos is not null and m2.valor_aula_centavos is null
     group by m2.id
  ) x
 where m.id = x.id and x.aula between 100 and 1000000;

-- ─── Acerto: as mensalidades em aberto de quem já paga por aula ────────────
do $$
declare
  r record;
begin
  for r in select id from public.matriculas where situacao = 'ativa' and valor_aula_centavos is not null loop
    perform public.recalcular_mensalidades_por_aula(r.id);
  end loop;
end
$$;

commit;
