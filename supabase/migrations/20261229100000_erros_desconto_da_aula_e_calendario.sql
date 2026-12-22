-- ═══════════════════════════════════════════════════════════════════════════
-- P-Bell: registro de erros, desconto da aula na mensalidade, reposição na
-- chamada e calendário de treinos (decisões 165 a 168, 21/12/2026).
--
-- • Registro de erros: quando uma tela falha no servidor, o app guarda a tela, a
--   mensagem e o código do erro (o mesmo que aparece em "Algo não deu certo").
--   Só o dono do banco lê (SQL Editor). Guarda os 500 mais recentes.
-- • Descontar na próxima mensalidade (personal, ao cancelar uma aula): guarda o
--   valor de uma aula, que sai da próxima mensalidade gerada (como o da pausa).
-- • Chamada do estúdio: para quem avisou que ia faltar, em que aula vem repor
--   (ou para que horário trocou naquele dia).
-- • Calendário de treinos do aluno (ficha do personal): por dia, treinou, faltou
--   ou aula marcada.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Registro de erros ─────────────────────────────────────────────────────
create table if not exists public.erros_do_app (
  id        bigint generated always as identity primary key,
  quando    timestamptz not null default now(),
  caminho   text,
  rota      text,
  tipo      text,
  codigo    text,
  mensagem  text,
  pilha     text
);
alter table public.erros_do_app enable row level security;
-- Sem políticas: ninguém lê pelo app; só a função abaixo grava.

create or replace function public.registrar_erro(
  p_caminho text, p_rota text, p_tipo text, p_codigo text, p_mensagem text, p_pilha text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into public.erros_do_app (caminho, rota, tipo, codigo, mensagem, pilha)
  values (left(p_caminho, 300), left(p_rota, 200), left(p_tipo, 40), left(p_codigo, 40),
          left(p_mensagem, 1000), left(p_pilha, 4000));
  -- Guarda só os 500 mais recentes.
  delete from public.erros_do_app
   where id < (select min(id) from (select id from public.erros_do_app order by id desc limit 500) x);
end
$$;
revoke all on function public.registrar_erro(text, text, text, text, text, text) from public;
grant execute on function public.registrar_erro(text, text, text, text, text, text) to anon, authenticated;

-- ─── Desconto da aula cancelada na próxima mensalidade ─────────────────────
create table if not exists public.descontos_de_aula (
  id                 uuid primary key default gen_random_uuid(),
  personal_id        uuid not null references public.personais (id) on delete cascade,
  matricula_id       uuid not null references public.matriculas (id) on delete cascade,
  aula_id            uuid not null unique references public.aulas (id) on delete cascade,
  desconto_centavos  integer not null check (desconto_centavos > 0),
  criado_em          timestamptz not null default now(),
  cobranca_id        uuid references public.cobrancas (id) on delete set null,
  aplicado           boolean not null default false
);
alter table public.descontos_de_aula enable row level security;
drop policy if exists "personal vê os descontos de aula" on public.descontos_de_aula;
create policy "personal vê os descontos de aula" on public.descontos_de_aula
  for select to authenticated using (personal_id = auth.uid());

-- A matrícula (com mensalidade) e o valor de uma aula. Nulo se não houver mensalidade.
create or replace function public.valor_da_aula_para_desconto(p_aula uuid)
returns table (matricula_id uuid, valor_centavos integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  a      public.aulas;
  m      public.matriculas;
  v_dia  date;
  v_n    integer;
  v      integer;
begin
  select * into a from public.aulas where id = p_aula and personal_id = auth.uid();
  if not found or a.vinculo_id is null then
    return;
  end if;
  select * into m from public.matriculas
   where situacao = 'ativa' and valor_centavos is not null and dia_vencimento is not null
     and (id = a.matricula_id or vinculo_id = a.vinculo_id)
   order by (id = a.matricula_id) desc, criada_em desc
   limit 1;
  if not found or m.modalidade = 'online' then
    return;
  end if;
  v_dia := (a.inicio at time zone 'America/Sao_Paulo')::date;
  v := public.valor_pelas_aulas(m.id, v_dia, v_dia);
  if v is null or v <= 0 then
    select count(*) into v_n from public.matricula_horarios where matricula_id = m.id;
    v := coalesce(m.valor_aula_centavos,
                  case when v_n > 0 then round(m.valor_centavos::numeric * m.intervalo_semanas
                                               / (v_n * 4 * m.ciclo_meses))::integer end);
  end if;
  if v is null or v <= 0 then
    return;
  end if;
  matricula_id := m.id;
  valor_centavos := v;
  return next;
end
$$;
revoke all on function public.valor_da_aula_para_desconto(uuid) from public;
grant execute on function public.valor_da_aula_para_desconto(uuid) to authenticated;

-- Liga ou desliga o desconto de uma aula cancelada. Devolve o valor (0 = sem desconto).
create or replace function public.descontar_aula(p_aula uuid, p_descontar boolean)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v record;
begin
  if not exists (select 1 from public.aulas where id = p_aula and personal_id = auth.uid()) then
    raise exception 'Aula não encontrada.';
  end if;
  if not p_descontar then
    delete from public.descontos_de_aula where aula_id = p_aula and not aplicado;
    return 0;
  end if;
  if exists (select 1 from public.descontos_de_aula where aula_id = p_aula) then
    return (select desconto_centavos from public.descontos_de_aula where aula_id = p_aula);
  end if;
  select * into v from public.valor_da_aula_para_desconto(p_aula);
  if v.matricula_id is null then
    raise exception 'Este aluno não tem mensalidade para descontar.';
  end if;
  insert into public.descontos_de_aula (personal_id, matricula_id, aula_id, desconto_centavos)
  values (auth.uid(), v.matricula_id, p_aula, v.valor_centavos);
  return v.valor_centavos;
end
$$;
revoke all on function public.descontar_aula(uuid, boolean) from public;
grant execute on function public.descontar_aula(uuid, boolean) to authenticated;

-- A aula voltou a valer (desfez o cancelamento): o desconto ainda não usado sai.
create or replace function public.aulas_desfaz_desconto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.situacao in ('agendada', 'confirmada', 'realizada', 'falta') then
    delete from public.descontos_de_aula where aula_id = new.id and not aplicado;
  end if;
  return new;
end
$$;
drop trigger if exists aulas_desfaz_desconto on public.aulas;
create trigger aulas_desfaz_desconto
  after update of situacao on public.aulas
  for each row when (old.situacao is distinct from new.situacao)
  execute function public.aulas_desfaz_desconto();

-- A mensalidade nova desconta as pausas e as aulas descontadas (decisão 165).
create or replace function public.cobrancas_desconto_de_pausa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_desconto integer;
begin
  if new.tipo <> 'mensalidade' or new.matricula_id is null then
    return new;
  end if;
  select coalesce(sum(desconto_centavos), 0) into v_desconto
    from public.pausas
   where matricula_id = new.matricula_id and cancelada_em is null
     and not desconto_aplicado and desconto_centavos > 0;
  v_desconto := v_desconto + coalesce((select sum(desconto_centavos) from public.descontos_de_aula
                                        where matricula_id = new.matricula_id and not aplicado), 0);
  if v_desconto > 0 then
    v_desconto := least(v_desconto, new.valor_centavos - 1);
    new.valor_centavos := new.valor_centavos - v_desconto;
    new.desconto_centavos := new.desconto_centavos + v_desconto;
  end if;
  return new;
end
$$;

create or replace function public.cobrancas_marcar_pausas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tipo = 'mensalidade' and new.matricula_id is not null and new.desconto_centavos > 0 then
    update public.pausas
       set desconto_aplicado = true, cobranca_id = new.id
     where matricula_id = new.matricula_id and cancelada_em is null
       and not desconto_aplicado and desconto_centavos > 0;
    update public.descontos_de_aula
       set aplicado = true, cobranca_id = new.id
     where matricula_id = new.matricula_id and not aplicado;
  end if;
  return new;
end
$$;

-- ─── Chamada do estúdio: onde vem repor quem avisou a falta ────────────────
create or replace function public.destino_das_faltas(p_aula uuid)
returns table (estudio_aluno_id uuid, inicio timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select x.estudio_aluno_id, min(x.inicio)
    from (
      -- Reposição ganha por esta falta e já marcada numa aula.
      select r.estudio_aluno_id, u.inicio
        from public.estudio_reposicoes r
        join public.aulas_turma u on u.id = r.usada_aula_id
       where r.aula_perdida_id = p_aula
      union all
      -- Trocou de horário só neste dia.
      select p.estudio_aluno_id, u.inicio
        from public.presencas p
        join public.aulas_turma u on u.id = p.aula_turma_id
       where p.troca_de = p_aula
    ) x
   where public.papel_no_estudio((select estudio_id from public.aulas_turma where id = p_aula)) is not null
   group by x.estudio_aluno_id;
$$;
revoke all on function public.destino_das_faltas(uuid) from public;
grant execute on function public.destino_das_faltas(uuid) to authenticated;

-- ─── Calendário de treinos do aluno (personal e aluno) ─────────────────────
-- Por dia do mês: 'treinou' (aula dada ou treino sozinho), 'faltou' (falta ou
-- cancelou em cima) ou 'marcada' (aula ainda por vir).
create or replace function public.calendario_de_treinos(p_vinculo uuid, p_mes date)
returns table (dia date, tipo text)
language sql
stable
security definer
set search_path = ''
as $$
  with
  lim as (
    select public.instante_brasilia(date_trunc('month', p_mes)::date, 0) as de,
           public.instante_brasilia((date_trunc('month', p_mes) + interval '1 month')::date, 0) as ate
  ),
  base as (
    select (a.inicio at time zone 'America/Sao_Paulo')::date as dia,
           case when a.situacao in ('falta', 'cancelada_em_cima') then 'faltou'
                when a.situacao = 'realizada' or a.fim <= now() or a.treino_encerrado_em is not null then 'treinou'
                else 'marcada' end as tipo
      from public.aulas a, lim
     where a.vinculo_id = p_vinculo and a.inicio >= lim.de and a.inicio < lim.ate
       and a.situacao in ('agendada', 'confirmada', 'realizada', 'falta', 'cancelada_em_cima')
    union all
    select (s.iniciado_em at time zone 'America/Sao_Paulo')::date, 'treinou'
      from public.treinos_sozinho s, lim
     where s.vinculo_id = p_vinculo and s.encerrado_em is not null
       and s.iniciado_em >= lim.de and s.iniciado_em < lim.ate
  )
  select b.dia,
         case when bool_or(b.tipo = 'treinou') then 'treinou'
              when bool_or(b.tipo = 'faltou') then 'faltou'
              else 'marcada' end
    from base b
   where public.pode_ver_treino(p_vinculo)
   group by b.dia
   order by b.dia;
$$;
revoke all on function public.calendario_de_treinos(uuid, date) from public;
grant execute on function public.calendario_de_treinos(uuid, date) to authenticated;

commit;
