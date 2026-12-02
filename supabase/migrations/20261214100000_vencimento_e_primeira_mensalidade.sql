-- ═══════════════════════════════════════════════════════════════════════════
-- 86 · P-Bell: mudar o dia do vencimento sem cobrança dobrada, e a 1ª mensalidade
--      pelas aulas do período (decisão 135).
--
-- • Mudar o dia do vencimento muda a data das mensalidades em aberto (deste mês em
--   diante) para o novo dia. Antes, o app criava outra mensalidade no novo dia e a
--   antiga continuava lá.
-- • Não cria mensalidade com vencimento igual ou anterior ao da última que já existe.
-- • 1ª mensalidade (aluno que começa no meio do ciclo): aulas marcadas do início até o
--   1º vencimento × valor de cada aula, sem passar da mensalidade cheia. Antes era a
--   conta pelos dias (ex.: 29 de 31 dias). Online (sem aulas marcadas): mensalidade cheia.
-- • As 1ªs mensalidades em aberto que foram calculadas pelos dias passam para a conta
--   nova. As mensalidades em aberto que ficaram no dia antigo passam para o dia atual.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Valor da 1ª mensalidade: pelas aulas marcadas de p_de até p_ate ──────
-- Nulo quando não há aula marcada no período (não cobra). Online: mensalidade cheia.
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
  -- Mesmo calendário de gerar_aulas (a cada N semanas, contando da semana de horarios_desde).
  select count(*) into v_aulas
    from generate_series(p_de, p_ate, interval '1 day') as d(dia)
    join public.matricula_horarios h
      on h.matricula_id = m.id and h.dia_semana = extract(dow from d.dia)
   where ((d.dia::date - date_trunc('week', m.horarios_desde)::date) / 7) % m.intervalo_semanas = 0;
  if v_aulas = 0 then
    return null;
  end if;
  -- Valor de cada aula = mensalidade ÷ aulas do ciclo (vezes × 4 semanas ÷ N × meses do plano).
  return least(m.valor_centavos,
               greatest(1, round(m.valor_centavos::numeric * v_aulas * m.intervalo_semanas
                                 / (v_n * 4 * m.ciclo_meses))::integer));
end
$$;

-- ─── Cobranças ─────────────────────────────────────────────────────────────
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
  -- (Na matrícula nova, os horários entram depois: o gatilho de matricula_horarios chama de novo.)
  if m.inicio <= v_limite and m.inicio >= v_criada then
    v_valor := public.valor_pelas_aulas(m.id, m.inicio, v_primeiro - 1);
    if v_valor is not null then
      insert into public.cobrancas (personal_id, vinculo_id, aluno_id, matricula_id, tipo, periodo_inicio, periodo_fim,
                                    vencimento, valor_centavos)
      values (m.personal_id, m.vinculo_id, m.aluno_id, m.id, 'mensalidade', m.inicio, v_primeiro - 1, m.inicio, v_valor)
      on conflict (matricula_id, vencimento) where tipo = 'mensalidade' do nothing;
    end if;
  end if;

  -- As seguintes: cheias, uma por ciclo, no dia do vencimento, sempre depois da última que já existe.
  select max(vencimento) into v_ultima
    from public.cobrancas where matricula_id = m.id and tipo = 'mensalidade';
  d := v_primeiro;
  while d <= v_limite and (m.fim is null or d <= m.fim) loop
    if d >= v_criada and (v_ultima is null or d > v_ultima) then
      insert into public.cobrancas (personal_id, vinculo_id, aluno_id, matricula_id, tipo, periodo_inicio, periodo_fim,
                                    vencimento, valor_centavos)
      values (m.personal_id, m.vinculo_id, m.aluno_id, m.id, 'mensalidade', d,
              public.somar_meses_no_dia(d, m.ciclo_meses, m.dia_vencimento) - 1, d, m.valor_centavos)
      on conflict (matricula_id, vencimento) where tipo = 'mensalidade' do nothing;
    end if;
    d := public.somar_meses_no_dia(d, m.ciclo_meses, m.dia_vencimento);
  end loop;
end
$$;

-- ─── Mensalidades em aberto vão para o dia do vencimento da matrícula ─────
-- Só as deste mês em diante, menos a 1ª (que vence no início). Se já houver uma
-- mensalidade na data nova, aquela fica como está.
create or replace function public.mover_mensalidades_para_o_dia(p_matricula uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.matriculas;
  c      record;
  v_nova date;
begin
  select * into m from public.matriculas where id = p_matricula;
  if not found or m.dia_vencimento is null then
    return;
  end if;
  for c in
    select id, vencimento from public.cobrancas
     where matricula_id = m.id and tipo = 'mensalidade' and situacao = 'aberta'
       and vencimento >= date_trunc('month', public.hoje_brasilia())::date
       and vencimento <> m.inicio
     order by vencimento
  loop
    v_nova := make_date(extract(year from c.vencimento)::int, extract(month from c.vencimento)::int,
                        least(m.dia_vencimento,
                              extract(day from (date_trunc('month', c.vencimento) + interval '1 month' - interval '1 day'))::int));
    if v_nova <> c.vencimento and not exists (
      select 1 from public.cobrancas
       where matricula_id = m.id and tipo = 'mensalidade' and vencimento = v_nova
    ) then
      update public.cobrancas set vencimento = v_nova, atualizada_em = now() where id = c.id;
    end if;
  end loop;
end
$$;

-- Ao mudar o dia: depois de gravar, move e só então gera (os gatilhos "after" rodam em
-- ordem alfabética: matriculas_a_mover_vencimento antes de matriculas_gerar_cobrancas).
create or replace function public.matriculas_mover_vencimento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.dia_vencimento is distinct from old.dia_vencimento then
    perform public.mover_mensalidades_para_o_dia(new.id);
  end if;
  return new;
end
$$;

create trigger matriculas_a_mover_vencimento
  after update of dia_vencimento on public.matriculas
  for each row execute function public.matriculas_mover_vencimento();

-- ─── Horários gravados: gera a 1ª mensalidade (já com as aulas contadas) ──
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
  end loop;
  return null;
end
$$;

create trigger matricula_horarios_gerar_cobrancas
  after insert on public.matricula_horarios
  referencing new table as novos
  for each statement execute function public.matricula_horarios_gerar_cobrancas();

-- ─── Acertos do que já existe ──────────────────────────────────────────────
-- 1ª mensalidade em aberto calculada pelos dias: passa a ser pelas aulas (o desconto
-- de pausa que já estava nela continua descontado).
update public.cobrancas c
   set valor_centavos = greatest(1, x.novo - c.desconto_centavos), atualizada_em = now()
  from (
    select c2.id, public.valor_pelas_aulas(m.id, m.inicio, c2.periodo_fim) as novo
      from public.cobrancas c2
      join public.matriculas m on m.id = c2.matricula_id and m.situacao = 'ativa'
     where c2.tipo = 'mensalidade' and c2.situacao = 'aberta'
       and c2.vencimento = m.inicio and c2.periodo_inicio = m.inicio and c2.periodo_fim is not null
       and c2.valor_centavos + c2.desconto_centavos < m.valor_centavos
  ) x
 where c.id = x.id and x.novo is not null
   and greatest(1, x.novo - c.desconto_centavos) <> c.valor_centavos;

-- Mensalidades em aberto que ficaram no dia antigo vão para o dia atual da matrícula.
do $$
declare
  r record;
begin
  for r in select id from public.matriculas where situacao = 'ativa' and dia_vencimento is not null loop
    perform public.mover_mensalidades_para_o_dia(r.id);
  end loop;
end
$$;

revoke all on function public.valor_pelas_aulas(uuid, date, date)          from public, anon, authenticated;
revoke all on function public.mover_mensalidades_para_o_dia(uuid)          from public, anon, authenticated;
revoke all on function public.matriculas_mover_vencimento()                from public, anon, authenticated;
revoke all on function public.matricula_horarios_gerar_cobrancas()         from public, anon, authenticated;

commit;
