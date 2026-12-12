-- ═══════════════════════════════════════════════════════════════════════════
-- 92 · P-Bell: iniciar treino na hora e pedido de avaliação com texto (decisão 143).
--
-- • Ficha do aluno: cada treino ganha "Iniciar". Se o aluno tem aula daqui a até 2 horas
--   (ou agora), ela começa com esse treino. Se não tem, uma aula avulsa começa agora, com a
--   duração da matrícula (60 min sem matrícula), e entra na agenda.
--   Uma aula sua que você já finalizou e ainda estava no horário termina agora, para dar lugar.
-- • Pedido de avaliação: o personal escreve o que quer (opcional). O texto vai na notificação
--   e fica no "Precisa de você" do aluno até ele registrar a avaliação ou marcar "Já enviei".
--   O personal é avisado quando o aluno marca que enviou.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Iniciar a aula agora com um treino ───────────────────────────────────
create or replace function public.iniciar_aula_agora(p_vinculo uuid, p_treino integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v       public.vinculos;
  a       public.aulas;
  v_ini   timestamptz := now();
  v_fim   timestamptz;
  v_dur   integer;
  v_local text;
  v_aula  uuid;
begin
  select * into v from public.vinculos where id = p_vinculo and personal_id = auth.uid() and situacao = 'ativo';
  if not found then
    raise exception 'Aluno não encontrado entre os seus alunos ativos.';
  end if;
  if p_treino is null or not exists (select 1 from public.vinculo_treinos where vinculo_id = v.id and dia_semana = p_treino) then
    raise exception 'Este treino não existe mais.';
  end if;

  -- A aula do aluno que está acontecendo ou começa em até 2 horas: começa já, com este treino.
  select * into a from public.aulas
   where vinculo_id = v.id and personal_id = auth.uid()
     and situacao in ('agendada', 'confirmada') and treino_encerrado_em is null
     and inicio - interval '2 hours' <= now() and fim > now()
   order by inicio
   limit 1;
  if found then
    update public.aulas
       set treino_dia = p_treino, treino_iniciado_em = coalesce(treino_iniciado_em, now()), treino_encerrado_em = null
     where id = a.id;
    return a.id;
  end if;

  select m.duracao_min, m.local into v_dur, v_local
    from public.matriculas m
   where m.vinculo_id = v.id and m.situacao = 'ativa'
   order by m.criada_em desc
   limit 1;
  v_fim := v_ini + make_interval(mins => coalesce(v_dur, 60));

  -- Aula sua que já foi finalizada (ou marcada) e ainda estava no horário: termina agora.
  update public.aulas
     set fim = v_ini
   where personal_id = auth.uid() and inicio < v_ini and fim > v_ini
     and (treino_encerrado_em is not null or situacao in ('realizada', 'falta'));

  -- Outra aula acontecendo agora: não dá para começar outra por cima.
  select * into a from public.aulas
   where personal_id = auth.uid() and inicio <= v_ini and fim > v_ini
     and situacao in ('agendada', 'confirmada', 'realizada', 'falta', 'pendente')
   order by inicio
   limit 1;
  if found then
    raise exception 'Você tem outra aula agora (% às %). Finalize essa aula antes.',
      to_char(a.inicio at time zone 'America/Sao_Paulo', 'HH24:MI'), to_char(a.fim at time zone 'America/Sao_Paulo', 'HH24:MI');
  end if;

  -- A próxima aula do dia limita o fim desta.
  select least(v_fim, min(inicio)) into v_fim from public.aulas
   where personal_id = auth.uid() and inicio > v_ini and inicio < v_fim
     and situacao in ('agendada', 'confirmada', 'realizada', 'falta', 'pendente');
  v_fim := coalesce(v_fim, v_ini + make_interval(mins => coalesce(v_dur, 60)));
  if v_fim - v_ini < interval '15 minutes' then
    raise exception 'Você tem outra aula daqui a pouco. Comece o treino por ela.';
  end if;

  insert into public.aulas (personal_id, aluno_id, vinculo_id, inicio, fim, local, origem, treino_dia, treino_iniciado_em)
  values (auth.uid(), v.aluno_id, v.id, v_ini, v_fim, v_local, 'avulsa', p_treino, now())
  returning id into v_aula;
  return v_aula;
end
$$;

-- ─── Pedido de avaliação com o que o personal quer ────────────────────────
alter table public.vinculos
  add column if not exists avaliacao_pedido_texto text
    check (avaliacao_pedido_texto is null or char_length(avaliacao_pedido_texto) <= 300);
comment on column public.vinculos.avaliacao_pedido_texto is 'O que o personal pediu na avaliação (vazio: registrar peso e medidas no app).';

drop function if exists public.pedir_avaliacao_fisica(uuid);
create or replace function public.pedir_avaliacao_fisica(p_vinculo uuid, p_texto text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v       public.vinculos;
  v_texto text := nullif(btrim(coalesce(p_texto, '')), '');
  quem    text;
begin
  select * into v from public.vinculos where id = p_vinculo and personal_id = auth.uid() and situacao = 'ativo';
  if not found or v.aluno_id is null then
    raise exception 'Só dá para pedir a aluno que usa o app.';
  end if;
  if char_length(coalesce(v_texto, '')) > 300 then
    raise exception 'Use até 300 caracteres no pedido.';
  end if;
  quem := coalesce(public.primeiro_nome_do_personal(v.personal_id), 'Seu personal');
  update public.vinculos set avaliacao_pedida_em = now(), avaliacao_pedido_texto = v_texto where id = v.id;
  perform public.notificar(v.aluno_id, 'avaliacao_pedida', 'Hora da avaliação física',
    case when v_texto is null then quem || ' pediu que você registre seu peso e suas medidas no app.'
         else quem || ' pediu: ' || v_texto end,
    '/aluno/personal/' || v.id, p_chave => 'avaliacao-pedida:' || v.id || ':' || extract(epoch from now())::bigint, p_vinculo => v.id);
end
$$;

-- O pedido programado (robô das 9h) é o de sempre: registrar peso e medidas.
create or replace function public.pedir_avaliacoes_programadas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  hoje date := public.hoje_brasilia();
  v    public.vinculos;
  prox date;
  n    integer := 0;
begin
  for v in
    select * from public.vinculos
     where situacao = 'ativo' and aluno_id is not null and avaliacao_repetir_meses is not null
       and avaliacao_proxima is not null and avaliacao_proxima <= hoje
  loop
    prox := v.avaliacao_proxima;
    while prox <= hoje loop
      prox := (prox + make_interval(months => v.avaliacao_repetir_meses))::date;
    end loop;
    update public.vinculos set avaliacao_pedida_em = now(), avaliacao_pedido_texto = null, avaliacao_proxima = prox where id = v.id;
    perform public.notificar(v.aluno_id, 'avaliacao_pedida', 'Hora da avaliação física',
      coalesce(public.primeiro_nome_do_personal(v.personal_id), 'Seu personal') || ' pediu que você registre seu peso e suas medidas no app.',
      '/aluno/personal/' || v.id, p_chave => 'avaliacao-pedida:' || v.id || ':' || hoje, p_vinculo => v.id);
    n := n + 1;
  end loop;
  return n;
end
$$;

-- O aluno marca que enviou o que o personal pediu: sai do "Precisa de você" e o personal é avisado.
create or replace function public.avaliacao_enviada(p_vinculo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vinculos;
begin
  select * into v from public.vinculos where id = p_vinculo and aluno_id = auth.uid() and situacao = 'ativo';
  if not found then
    raise exception 'Personal não encontrado.';
  end if;
  if v.avaliacao_pedida_em is null then
    return;
  end if;
  update public.vinculos set avaliacao_pedida_em = null where id = v.id;
  perform public.notificar(v.personal_id, 'avaliacao_enviada', 'Avaliação enviada',
    coalesce(public.primeiro_nome_do_aluno(v.id), 'O aluno') || ' marcou que enviou'
      || coalesce(': ' || v.avaliacao_pedido_texto, ' a avaliação física') || '.',
    '/agenda/alunos/' || v.id, p_chave => 'avaliacao-enviada:' || v.id || ':' || extract(epoch from now())::bigint, p_vinculo => v.id);
end
$$;

revoke all on function public.iniciar_aula_agora(uuid, integer)      from public, anon;
revoke all on function public.pedir_avaliacao_fisica(uuid, text)     from public, anon;
revoke all on function public.pedir_avaliacoes_programadas()         from public, anon, authenticated;
revoke all on function public.avaliacao_enviada(uuid)                from public, anon;
grant execute on function public.iniciar_aula_agora(uuid, integer)  to authenticated;
grant execute on function public.pedir_avaliacao_fisica(uuid, text) to authenticated;
grant execute on function public.avaliacao_enviada(uuid)            to authenticated;

commit;
