-- ═══════════════════════════════════════════════════════════════════════════
-- 98 · P-Bell: o pagamento do professor no percentual fica guardado mês a mês, e o treino que o
--      aluno não finalizou fecha sozinho (decisão 153).
--
-- • Antes, ao abrir um mês que já passou, o app refazia a conta com a situação de hoje: aluno que
--   saiu do estúdio sumia também dos meses em que estava, e mudar preço, turmas ou a escolha de
--   "valor cheio" mudava os meses antigos.
-- • Agora, durante o mês, o app vai guardando quem conta para cada professor e sobre qual valor
--   (de hora em hora e sempre que alguém abre o Financeiro). Quem sai do estúdio no meio do mês
--   continua contando naquele mês. Quando o mês acaba, ele fica fechado e não muda mais.
-- • Meses que já tinham passado antes desta atualização ficam fechados como estão hoje na
--   primeira vez que forem abertos (não dá para saber como eles estavam antes).
-- • Treino feito sozinho que o aluno não finalizou: fecha sozinho depois de 12 horas, com o fim
--   na hora do último exercício marcado.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- Quem conta para cada professor em cada mês, e sobre qual valor.
create table if not exists public.estudio_comissao_mes (
  estudio_id       uuid not null references public.estudios (id) on delete cascade,
  mes              date not null check (extract(day from mes) = 1),
  professor_id     uuid not null,
  estudio_aluno_id uuid not null references public.estudio_alunos (id) on delete cascade,
  fracao           numeric not null,
  base_centavos    integer not null,
  primary key (estudio_id, mes, professor_id, estudio_aluno_id)
);
alter table public.estudio_comissao_mes enable row level security;

-- Meses já fechados (não mudam mais).
create table if not exists public.estudio_comissao_fechada (
  estudio_id uuid not null references public.estudios (id) on delete cascade,
  mes        date not null check (extract(day from mes) = 1),
  fechado_em timestamptz not null default now(),
  primary key (estudio_id, mes)
);
alter table public.estudio_comissao_fechada enable row level security;

-- A situação de agora: cada aluno das turmas de cada professor (aluno em turmas de professores
-- diferentes: a mensalidade se divide pelas turmas), com a base da comissão.
create or replace function public.comissao_agora(p_estudio uuid, p_mes date)
returns table (professor_id uuid, estudio_aluno_id uuid, fracao numeric, base_centavos integer)
language sql
stable
security definer
set search_path = ''
as $$
  with partes as (
    select t.professor_id, ta.estudio_aluno_id,
           count(*)::numeric / sum(count(*)) over (partition by ta.estudio_aluno_id) as fracao
      from public.turma_alunos ta
      join public.turmas t on t.id = ta.turma_id and t.estudio_id = p_estudio and t.ativa and t.tipo = 'turma'
      join public.estudio_alunos al on al.id = ta.estudio_aluno_id
                                   and (al.situacao = 'ativo' or al.encerrado_em >= public.instante_brasilia(date_trunc('month', p_mes)::date, 0))
     where ta.desde < (date_trunc('month', p_mes) + interval '1 month')::date
     group by t.professor_id, ta.estudio_aluno_id
  )
  select pt.professor_id, pt.estudio_aluno_id, pt.fracao,
         coalesce(public.base_comissao_do_aluno_estudio(pt.estudio_aluno_id), 0)
    from partes pt where pt.professor_id is not null;
$$;

-- Guarda a situação do mês. Mês atual: atualiza quem está nas turmas (e mantém quem saiu).
-- Mês que passou: fecha (na primeira hora do mês seguinte ainda pega a situação do fim do mês).
create or replace function public.guardar_comissao_do_mes(p_estudio uuid, p_mes date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mes   date := date_trunc('month', p_mes)::date;
  v_atual date := date_trunc('month', public.hoje_brasilia())::date;
begin
  if v_mes > v_atual or exists (select 1 from public.estudio_comissao_fechada where estudio_id = p_estudio and mes = v_mes) then
    return;
  end if;
  if v_mes = v_atual
     or (v_mes = (v_atual - interval '1 month')::date and public.hoje_brasilia() = v_atual and extract(hour from now() at time zone 'America/Sao_Paulo') < 1)
     or not exists (select 1 from public.estudio_comissao_mes where estudio_id = p_estudio and mes = v_mes) then
    -- Quem ainda está nas turmas: troca pelas linhas de agora. Quem saiu: continua como estava.
    delete from public.estudio_comissao_mes c
     where c.estudio_id = p_estudio and c.mes = v_mes
       and c.estudio_aluno_id in (select a.estudio_aluno_id from public.comissao_agora(p_estudio, v_mes) a);
    insert into public.estudio_comissao_mes (estudio_id, mes, professor_id, estudio_aluno_id, fracao, base_centavos)
    select p_estudio, v_mes, a.professor_id, a.estudio_aluno_id, a.fracao, a.base_centavos
      from public.comissao_agora(p_estudio, v_mes) a
    on conflict (estudio_id, mes, professor_id, estudio_aluno_id)
      do update set fracao = excluded.fracao, base_centavos = excluded.base_centavos;
  end if;
  if v_mes < v_atual then
    insert into public.estudio_comissao_fechada (estudio_id, mes) values (p_estudio, v_mes) on conflict do nothing;
  end if;
end
$$;

-- De hora em hora: o mês atual de cada estúdio que paga por percentual, e fecha o mês anterior.
create or replace function public.guardar_comissoes_de_todos()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
begin
  for e in select id from public.estudios where pagamento_modelo = 'percentual' loop
    perform public.guardar_comissao_do_mes(e.id, (date_trunc('month', public.hoje_brasilia()) - interval '1 month')::date);
    perform public.guardar_comissao_do_mes(e.id, public.hoje_brasilia());
  end loop;
end
$$;

-- Aluno que sai do estúdio: guarda o mês antes de ele sair das turmas.
create or replace function public.guardar_comissao_ao_sair()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.situacao = 'encerrado' and old.situacao is distinct from 'encerrado'
     and exists (select 1 from public.estudios where id = new.estudio_id and pagamento_modelo = 'percentual') then
    perform public.guardar_comissao_do_mes(new.estudio_id, public.hoje_brasilia());
  end if;
  return new;
end
$$;
drop trigger if exists estudio_alunos_guardar_comissao on public.estudio_alunos;
create trigger estudio_alunos_guardar_comissao
  after update of situacao on public.estudio_alunos
  for each row execute function public.guardar_comissao_ao_sair();

revoke all on function public.comissao_agora(uuid, date)            from public, anon, authenticated;
revoke all on function public.guardar_comissao_do_mes(uuid, date)    from public, anon, authenticated;
revoke all on function public.guardar_comissoes_de_todos()          from public, anon, authenticated;
revoke all on function public.guardar_comissao_ao_sair()            from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname = 'pbell-guardar-comissoes';
select cron.schedule('pbell-guardar-comissoes', '5 * * * *', $$select public.guardar_comissoes_de_todos()$$);

-- ─── Treino que o aluno não finalizou (decisão 153) ────────────────────────
-- Depois de 12 horas o treino feito sozinho fecha sozinho, com o fim na hora do último exercício
-- marcado (sem nada marcado: na hora em que começou). Assim a ficha mostra o tempo de verdade.
create or replace function public.fechar_treinos_esquecidos()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.treinos_sozinho s
     set encerrado_em = greatest(s.iniciado_em, coalesce((select max(r.atualizado_em) from public.treino_registros r where r.sessao_id = s.id), s.iniciado_em))
   where s.encerrado_em is null and s.iniciado_em < now() - interval '12 hours';
$$;
revoke all on function public.fechar_treinos_esquecidos() from public, anon, authenticated;
select public.fechar_treinos_esquecidos();
select cron.unschedule(jobname) from cron.job where jobname = 'pbell-fechar-treinos';
select cron.schedule('pbell-fechar-treinos', '*/15 * * * *', $$select public.fechar_treinos_esquecidos()$$);

-- O pagamento e a previsão passam a ler o que foi guardado (mês futuro: a situação de agora).

create or replace function public.pagamento_professores(p_estudio uuid, p_mes date)
returns table (personal_id uuid, nome text, aulas integer, minutos integer, presencas integer,
               valor_centavos integer, pago_em date, valor_pago_centavos integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e       public.estudios;
  v_ini   timestamptz := public.instante_brasilia(date_trunc('month', p_mes)::date, 0);
  v_fim   timestamptz := public.instante_brasilia((date_trunc('month', p_mes) + interval '1 month')::date, 0);
begin
  if not public.coordena_estudio(p_estudio) then
    raise exception 'Só a coordenação vê o pagamento dos professores.';
  end if;
  select * into e from public.estudios where id = p_estudio;
  if e.pagamento_modelo = 'percentual' then
    perform public.guardar_comissao_do_mes(p_estudio, p_mes);
  end if;

  return query
  with todas as (
    select a.*, t.tipo from public.aulas_turma a join public.turmas t on t.id = a.turma_id
     where a.estudio_id = p_estudio and a.situacao = 'agendada'
       and a.inicio >= v_ini and a.inicio < v_fim and a.fim <= now()
  ),
  dadas as (select * from todas where ausencia_id is null),
  repostas as (
    select r.professor_id,
           count(*)::integer as aulas,
           sum(extract(epoch from r.fim - r.inicio) / 60)::integer as minutos,
           sum(case
                 when r.tipo = 'turma' and e.reposicao_modelo = 'por_aluno'
                   then (select count(*) from public.presencas p where p.aula_turma_id = r.id and p.situacao = 'presente')
                        * coalesce(e.reposicao_valor_centavos, 0)
                 else round(extract(epoch from r.fim - r.inicio) / 3600.0
                            * coalesce(case when e.reposicao_modelo = 'hora' then e.reposicao_valor_centavos end, e.valor_hora_centavos, 0))
               end)::integer as valor
      from todas r where r.ausencia_id is not null and r.professor_id is not null
     group by r.professor_id
  ),
  por_prof as (
    select d.professor_id,
           (count(*) filter (where d.tipo = 'turma'))::integer as aulas,
           sum(extract(epoch from d.fim - d.inicio) / 60)::integer as minutos,
           coalesce(sum(extract(epoch from d.fim - d.inicio) / 60) filter (where d.tipo = 'turno'), 0)::integer as minutos_turno,
           (select count(*)::integer from public.presencas p
             where p.aula_turma_id in (select x.id from dadas x where x.professor_id = d.professor_id)
               and p.situacao = 'presente') as presencas
      from dadas d where d.professor_id is not null
     group by d.professor_id
  ),
  -- Decisão 153: o que foi guardado no mês (mês futuro: a situação de agora).
  base_percentual as (
    select c.professor_id, sum(c.fracao * c.base_centavos) as soma
      from public.estudio_comissao_mes c
     where c.estudio_id = p_estudio and c.mes = date_trunc('month', p_mes)::date
       and date_trunc('month', p_mes) <= date_trunc('month', public.hoje_brasilia())
     group by c.professor_id
    union all
    select a.professor_id, sum(a.fracao * a.base_centavos)
      from public.comissao_agora(p_estudio, p_mes) a
     where date_trunc('month', p_mes) > date_trunc('month', public.hoje_brasilia())
     group by a.professor_id
  )
  select m.personal_id, pe.nome_completo,
         coalesce(pp.aulas, 0) + coalesce(rp.aulas, 0), coalesce(pp.minutos, 0) + coalesce(rp.minutos, 0), coalesce(pp.presencas, 0),
         ((case e.pagamento_modelo
            when 'hora' then round(coalesce(pp.minutos, 0) / 60.0 * coalesce(m.valor_hora_centavos, e.valor_hora_centavos, 0))
            when 'aula_comissao' then coalesce(pp.aulas, 0) * coalesce(m.valor_aula_centavos, e.valor_aula_centavos, 0)
                                    + coalesce(pp.presencas, 0) * coalesce(m.valor_por_aluno_centavos, e.valor_por_aluno_centavos, 0)
                                    + round(coalesce(pp.minutos_turno, 0) / 60.0 * coalesce(m.valor_hora_centavos, e.valor_hora_centavos, 0))
            else round(coalesce(bp.soma, 0) * coalesce(m.percentual, e.percentual, 0) / 100)
                 + round(coalesce(pp.minutos_turno, 0) / 60.0 * coalesce(m.valor_hora_centavos, e.valor_hora_centavos, 0))
          end) + coalesce(rp.valor, 0))::integer,
         pg.pago_em, pg.valor_centavos
    from public.estudio_membros m
    join public.personais pe on pe.id = m.personal_id
    left join por_prof pp on pp.professor_id = m.personal_id
    left join repostas rp on rp.professor_id = m.personal_id
    left join base_percentual bp on bp.professor_id = m.personal_id
    left join public.estudio_pagamentos pg
           on pg.estudio_id = p_estudio and pg.personal_id = m.personal_id and pg.mes = date_trunc('month', p_mes)::date
   where m.estudio_id = p_estudio and (pp.aulas is not null or rp.aulas is not null or bp.soma is not null or m.papel = 'professor')
   order by pe.nome_completo;
end
$$;


create or replace function public.previsao_pagamento_professores(p_estudio uuid, p_mes date)
returns table (personal_id uuid, valor_centavos integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e       public.estudios;
  v_ini   timestamptz := public.instante_brasilia(date_trunc('month', p_mes)::date, 0);
  v_fim   timestamptz := public.instante_brasilia((date_trunc('month', p_mes) + interval '1 month')::date, 0);
begin
  if not public.coordena_estudio(p_estudio) and coalesce(current_setting('pbell.meus_ganhos', true), '') <> 'sim' then
    raise exception 'Só a coordenação vê o pagamento dos professores.';
  end if;
  select * into e from public.estudios where id = p_estudio;
  if e.pagamento_modelo = 'percentual' then
    perform public.guardar_comissao_do_mes(p_estudio, p_mes);
  end if;

  return query
  with todas as (
    select a.*, t.tipo,
           (case when a.fim <= now()
                 then (select count(*) from public.presencas p where p.aula_turma_id = a.id and p.situacao = 'presente')
                 else (select count(*) from public.turma_alunos ta
                         join public.estudio_alunos al on al.id = ta.estudio_aluno_id and al.situacao = 'ativo'
                        where ta.turma_id = a.turma_id)
            end)::integer as presentes
      from public.aulas_turma a join public.turmas t on t.id = a.turma_id
     where a.estudio_id = p_estudio and a.situacao = 'agendada' and a.inicio >= v_ini and a.inicio < v_fim
  ),
  dadas as (select * from todas where ausencia_id is null),
  repostas as (
    select r.professor_id,
           sum(case
                 when r.tipo = 'turma' and e.reposicao_modelo = 'por_aluno'
                   then r.presentes * coalesce(e.reposicao_valor_centavos, 0)
                 else round(extract(epoch from r.fim - r.inicio) / 3600.0
                            * coalesce(case when e.reposicao_modelo = 'hora' then e.reposicao_valor_centavos end, e.valor_hora_centavos, 0))
               end)::integer as valor
      from todas r where r.ausencia_id is not null and r.professor_id is not null
     group by r.professor_id
  ),
  por_prof as (
    select d.professor_id,
           (count(*) filter (where d.tipo = 'turma'))::integer as aulas,
           sum(extract(epoch from d.fim - d.inicio) / 60)::integer as minutos,
           coalesce(sum(extract(epoch from d.fim - d.inicio) / 60) filter (where d.tipo = 'turno'), 0)::integer as minutos_turno,
           coalesce(sum(d.presentes) filter (where d.tipo = 'turma'), 0)::integer as presencas
      from dadas d where d.professor_id is not null
     group by d.professor_id
  ),
  -- Decisão 153: o que foi guardado no mês (mês futuro: a situação de agora).
  base_percentual as (
    select c.professor_id, sum(c.fracao * c.base_centavos) as soma
      from public.estudio_comissao_mes c
     where c.estudio_id = p_estudio and c.mes = date_trunc('month', p_mes)::date
       and date_trunc('month', p_mes) <= date_trunc('month', public.hoje_brasilia())
     group by c.professor_id
    union all
    select a.professor_id, sum(a.fracao * a.base_centavos)
      from public.comissao_agora(p_estudio, p_mes) a
     where date_trunc('month', p_mes) > date_trunc('month', public.hoje_brasilia())
     group by a.professor_id
  )
  select m.personal_id,
         ((case e.pagamento_modelo
            when 'hora' then round(coalesce(pp.minutos, 0) / 60.0 * coalesce(m.valor_hora_centavos, e.valor_hora_centavos, 0))
            when 'aula_comissao' then coalesce(pp.aulas, 0) * coalesce(m.valor_aula_centavos, e.valor_aula_centavos, 0)
                                    + coalesce(pp.presencas, 0) * coalesce(m.valor_por_aluno_centavos, e.valor_por_aluno_centavos, 0)
                                    + round(coalesce(pp.minutos_turno, 0) / 60.0 * coalesce(m.valor_hora_centavos, e.valor_hora_centavos, 0))
            else round(coalesce(bp.soma, 0) * coalesce(m.percentual, e.percentual, 0) / 100)
                 + round(coalesce(pp.minutos_turno, 0) / 60.0 * coalesce(m.valor_hora_centavos, e.valor_hora_centavos, 0))
          end) + coalesce(rp.valor, 0))::integer
    from public.estudio_membros m
    left join por_prof pp on pp.professor_id = m.personal_id
    left join repostas rp on rp.professor_id = m.personal_id
    left join base_percentual bp on bp.professor_id = m.personal_id
   where m.estudio_id = p_estudio;
end
$$;

commit;
