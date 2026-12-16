-- ═══════════════════════════════════════════════════════════════════════════
-- 96 · P-Bell: o aluno treina sozinho e pede alteração no treino (decisão 150).
--
-- • Aba "Treinos" do aluno: cada treino num cartão grande, com "Iniciar treino", "Ver
--   treino" e "Solicitar alteração".
-- • "Iniciar treino" (aluno): abre o treino para ele marcar cada exercício e série, com carga e
--   repetições, sem criar aula na agenda do personal. Fica registrado (o personal vê na ficha)
--   e as cargas seguem para o próximo treino, como nas aulas.
-- • "Solicitar alteração": o aluno escreve o que quer mudar (opcional). O personal recebe a
--   notificação e o pedido fica no "Precisa de você" até ele marcar como resolvido.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── Treino feito sozinho ──────────────────────────────────────────────────
create table if not exists public.treinos_sozinho (
  id           uuid primary key default gen_random_uuid(),
  vinculo_id   uuid not null references public.vinculos (id) on delete cascade,
  aluno_id     uuid not null,
  personal_id  uuid not null,
  treino_dia   smallint not null check (treino_dia between 0 and 19),
  nome         text,
  iniciado_em  timestamptz not null default now(),
  encerrado_em timestamptz
);
create index if not exists treinos_sozinho_vinculo on public.treinos_sozinho (vinculo_id, iniciado_em desc);
comment on table public.treinos_sozinho is 'Decisão 150: treino que o aluno faz sozinho (sem aula), com os registros em treino_registros.';
alter table public.treinos_sozinho enable row level security;
drop policy if exists "aluno e personal veem os treinos feitos sozinho" on public.treinos_sozinho;
create policy "aluno e personal veem os treinos feitos sozinho" on public.treinos_sozinho
  for select to authenticated
  using (aluno_id = auth.uid() or personal_id = auth.uid());

-- Os registros (exercícios e séries) servem à aula ou ao treino feito sozinho.
alter table public.treino_registros alter column aula_id drop not null;
alter table public.treino_registros
  add column if not exists sessao_id uuid references public.treinos_sozinho (id) on delete cascade;
alter table public.treino_registros drop constraint if exists treino_registros_aula_ou_sessao;
alter table public.treino_registros add constraint treino_registros_aula_ou_sessao check (num_nonnulls(aula_id, sessao_id) = 1);
alter table public.treino_registros drop constraint if exists treino_registros_sessao_exercicio;
alter table public.treino_registros add constraint treino_registros_sessao_exercicio unique (sessao_id, exercicio_id);

-- Quem pode ver o treino feito sozinho (e registrar, se for o aluno e ainda estiver aberto).
create or replace function public.treino_sozinho_de(p_sessao uuid, p_registrar boolean)
returns public.treinos_sozinho
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.treinos_sozinho;
begin
  select * into s from public.treinos_sozinho where id = p_sessao;
  if not found or not (s.aluno_id = auth.uid() or s.personal_id = auth.uid()) then
    raise exception 'Treino não encontrado.';
  end if;
  if p_registrar and (s.aluno_id <> auth.uid() or s.encerrado_em is not null or now() > s.iniciado_em + interval '12 hours') then
    raise exception 'Este treino já foi finalizado.';
  end if;
  return s;
end
$$;

-- O aluno começa um treino (se o mesmo já está aberto há menos de 12 h, continua nele).
create or replace function public.iniciar_treino_sozinho(p_vinculo uuid, p_treino integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v    public.vinculos;
  t    public.vinculo_treinos;
  aberto uuid;
  novo uuid;
begin
  select * into v from public.vinculos where id = p_vinculo and aluno_id = auth.uid() and situacao = 'ativo';
  if not found then
    raise exception 'Treino não encontrado.';
  end if;
  select * into t from public.vinculo_treinos where vinculo_id = v.id and dia_semana = p_treino;
  if not found then
    raise exception 'Treino não encontrado.';
  end if;
  select id into aberto from public.treinos_sozinho
   where vinculo_id = v.id and treino_dia = p_treino and encerrado_em is null and iniciado_em > now() - interval '12 hours'
   order by iniciado_em desc limit 1;
  if aberto is not null then
    return aberto;
  end if;
  -- Outro treino aberto: fica finalizado agora.
  update public.treinos_sozinho set encerrado_em = now()
   where vinculo_id = v.id and encerrado_em is null;
  insert into public.treinos_sozinho (vinculo_id, aluno_id, personal_id, treino_dia, nome)
  values (v.id, v.aluno_id, v.personal_id, p_treino, coalesce(t.nome, 'Treino'))
  returning id into novo;
  return novo;
end
$$;

create or replace function public.encerrar_treino_sozinho(p_sessao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.treinos_sozinho set encerrado_em = coalesce(encerrado_em, now())
   where id = p_sessao and aluno_id = auth.uid();
  if not found then
    raise exception 'Treino não encontrado.';
  end if;
end
$$;

-- O mesmo formato de treino_da_aula (dia, iniciado, encerrado, registros).
create or replace function public.treino_sozinho(p_sessao uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.treinos_sozinho;
begin
  s := public.treino_sozinho_de(p_sessao, false);
  return jsonb_build_object(
    'dia', s.treino_dia,
    'iniciado', s.iniciado_em,
    'encerrado', s.encerrado_em,
    'registros', coalesce((select jsonb_agg(jsonb_build_object('exercicio', exercicio_id, 'feito', feito, 'series', series, 'base', base))
                             from public.treino_registros where sessao_id = s.id and exercicio_id is not null), '[]'::jsonb));
end
$$;

-- Como registrar_series, mas no treino feito sozinho. As cargas seguem para o próximo treino.
create or replace function public.registrar_series_sozinho(p_sessao uuid, p_exercicio uuid, p_feito boolean, p_series jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ss      public.treinos_sozinho;
  ex      public.vinculo_exercicios;
  s       jsonb;
  lista   jsonb := '[]'::jsonb;
  v_base  jsonb;
  v_antes jsonb;
  c       numeric;
  r       integer;
begin
  ss := public.treino_sozinho_de(p_sessao, true);
  select * into ex from public.vinculo_exercicios where id = p_exercicio and vinculo_id = ss.vinculo_id for update;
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
  select t.series into v_antes from public.treino_registros t where t.sessao_id = ss.id and t.exercicio_id = ex.id;

  insert into public.treino_registros (sessao_id, vinculo_id, exercicio_id, nome, feito, series, unidade, medida, carga_kg, repeticoes, registrado_por, base)
  values (ss.id, ss.vinculo_id, ex.id, ex.nome, coalesce(p_feito, false), lista, ex.unidade, ex.medida,
          (select max((x ->> 'c')::numeric) from jsonb_array_elements(lista) x),
          (select least(max((x ->> 'r')::integer), 500) from jsonb_array_elements(lista) x),
          auth.uid(), v_base)
  on conflict (sessao_id, exercicio_id) do update
     set feito = excluded.feito, series = excluded.series, unidade = excluded.unidade, medida = excluded.medida,
         carga_kg = excluded.carga_kg, repeticoes = excluded.repeticoes,
         nome = excluded.nome, registrado_por = excluded.registrado_por, atualizado_em = now();

  if lista is distinct from coalesce(v_antes, v_base) then
    perform public.levar_series_para_ficha(ex.id, lista, ss.iniciado_em, true);
  end if;
end
$$;

-- Os treinos feitos sozinho (para a ficha e para o aluno continuar o que está aberto).
create or replace function public.treinos_sozinho_do_vinculo(p_vinculo uuid)
returns table (id uuid, treino_dia smallint, nome text, iniciado_em timestamptz, encerrado_em timestamptz, feitos integer, aberto boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.treino_dia, s.nome, s.iniciado_em, s.encerrado_em,
         (select count(*)::integer from public.treino_registros r where r.sessao_id = s.id and r.feito),
         s.encerrado_em is null and s.iniciado_em > now() - interval '12 hours'
    from public.treinos_sozinho s
   where s.vinculo_id = p_vinculo and (s.aluno_id = auth.uid() or s.personal_id = auth.uid())
   order by s.iniciado_em desc
   limit 10;
$$;

-- ─── Pedido de alteração no treino ─────────────────────────────────────────
alter table public.vinculo_treinos
  add column if not exists alteracao_pedida_em timestamptz,
  add column if not exists alteracao_pedido_texto text
    check (alteracao_pedido_texto is null or char_length(alteracao_pedido_texto) <= 300);

create or replace function public.pedir_alteracao_treino(p_vinculo uuid, p_treino integer, p_texto text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v       public.vinculos;
  t       public.vinculo_treinos;
  v_texto text := nullif(btrim(coalesce(p_texto, '')), '');
  quem    text;
begin
  select * into v from public.vinculos where id = p_vinculo and aluno_id = auth.uid() and situacao = 'ativo';
  if not found then
    raise exception 'Treino não encontrado.';
  end if;
  select * into t from public.vinculo_treinos where vinculo_id = v.id and dia_semana = p_treino for update;
  if not found then
    raise exception 'Treino não encontrado.';
  end if;
  if char_length(coalesce(v_texto, '')) > 300 then
    raise exception 'Use até 300 caracteres no pedido.';
  end if;
  update public.vinculo_treinos set alteracao_pedida_em = now(), alteracao_pedido_texto = v_texto
   where vinculo_id = v.id and dia_semana = p_treino;
  quem := coalesce(public.primeiro_nome_do_aluno(v.id), 'Seu aluno');
  perform public.notificar(v.personal_id, 'alteracao_treino', 'Pedido de alteração no treino',
    case when v_texto is null then quem || ' pediu uma alteração no ' || coalesce(t.nome, 'treino') || '.'
         else quem || ' pediu no ' || coalesce(t.nome, 'treino') || ': ' || v_texto end,
    '/agenda/alunos/' || v.id || '/treino/' || p_treino,
    p_chave => 'alteracao-treino:' || v.id || ':' || p_treino || ':' || extract(epoch from now())::bigint, p_vinculo => v.id);
end
$$;

create or replace function public.resolver_alteracao_treino(p_vinculo uuid, p_treino integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.vinculo_treinos t set alteracao_pedida_em = null, alteracao_pedido_texto = null
    from public.vinculos v
   where v.id = p_vinculo and v.personal_id = auth.uid() and t.vinculo_id = v.id and t.dia_semana = p_treino;
  if not found then
    raise exception 'Treino não encontrado.';
  end if;
end
$$;

-- Os pedidos abertos do personal (para o "Precisa de você").
create or replace function public.pedidos_de_alteracao_treino()
returns table (vinculo_id uuid, treino_dia smallint, nome text, texto text, pedido_em timestamptz, aluno text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.vinculo_id, t.dia_semana, t.nome, t.alteracao_pedido_texto, t.alteracao_pedida_em, public.primeiro_nome_do_aluno(v.id)
    from public.vinculo_treinos t
    join public.vinculos v on v.id = t.vinculo_id
   where v.personal_id = auth.uid() and v.situacao = 'ativo' and t.alteracao_pedida_em is not null
   order by t.alteracao_pedida_em;
$$;

revoke all on function public.treino_sozinho_de(uuid, boolean)                      from public, anon, authenticated;
revoke all on function public.iniciar_treino_sozinho(uuid, integer)                 from public, anon;
revoke all on function public.encerrar_treino_sozinho(uuid)                         from public, anon;
revoke all on function public.treino_sozinho(uuid)                                  from public, anon;
revoke all on function public.registrar_series_sozinho(uuid, uuid, boolean, jsonb)  from public, anon;
revoke all on function public.treinos_sozinho_do_vinculo(uuid)                      from public, anon;
revoke all on function public.pedir_alteracao_treino(uuid, integer, text)           from public, anon;
revoke all on function public.resolver_alteracao_treino(uuid, integer)              from public, anon;
revoke all on function public.pedidos_de_alteracao_treino()                         from public, anon;
grant execute on function public.iniciar_treino_sozinho(uuid, integer)                to authenticated;
grant execute on function public.encerrar_treino_sozinho(uuid)                        to authenticated;
grant execute on function public.treino_sozinho(uuid)                                 to authenticated;
grant execute on function public.registrar_series_sozinho(uuid, uuid, boolean, jsonb) to authenticated;
grant execute on function public.treinos_sozinho_do_vinculo(uuid)                     to authenticated;
grant execute on function public.pedir_alteracao_treino(uuid, integer, text)          to authenticated;
grant execute on function public.resolver_alteracao_treino(uuid, integer)             to authenticated;
grant execute on function public.pedidos_de_alteracao_treino()                        to authenticated;

commit;
