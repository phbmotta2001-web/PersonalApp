-- ═══════════════════════════════════════════════════════════════════════════
-- P-Bell: cada cadastro de personal, estúdio ou academia espera a aprovação da equipe
-- (decisão 128).
--
-- • O cadastro novo fica guardado em "cadastros" e só vira conta de personal (tabela
--   "personais") depois de aprovado. Agenda, alunos, convites e estúdios dependem dessa
--   tabela: antes da aprovação, o próprio banco não deixa usar nada.
-- • A equipe aprova ou recusa no painel. Uma recusa pode virar aprovação depois.
-- • Professor com convite válido de um estúdio entra direto, ao aceitar o convite.
--   O banco confere o convite; dizer no cadastro que é professor não libera nada.
-- • Só quem se cadastrou como empresa (e foi aprovado) cria estúdio. O tipo fica guardado
--   aqui, porque os dados do login podem ser mudados pela própria pessoa.
-- • Alunos não mudam. Quem já tem conta continua com acesso.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table public.cadastros (
  id                      uuid primary key references auth.users (id) on delete cascade,
  tipo                    text not null check (tipo in ('personal', 'empresa', 'professor')),
  situacao                text not null default 'pendente' check (situacao in ('pendente', 'aprovado', 'recusado')),
  -- Dados da conta enquanto ela não existe (apagados daqui ao aprovar).
  nome_completo           text check (char_length(btrim(nome_completo)) between 2 and 120),
  whatsapp                text check (whatsapp ~ '^\d{10,13}$'),
  cref                    text check (cref ~ '^[0-9]{3,6}-?[A-Za-z]?$'),
  cref_uf                 text check (cref_uf ~ '^[A-Z]{2}$'),
  termo_confidencialidade text check (char_length(termo_confidencialidade) between 1 and 50),
  criado_em               timestamptz not null default now(),
  decidido_em             timestamptz,
  decidido_por            uuid references auth.users (id) on delete set null,
  constraint cadastros_cref_completo check ((cref is null) = (cref_uf is null)),
  constraint cadastros_dados_ate_aprovar check (
    situacao = 'aprovado'
    or (nome_completo is not null and whatsapp is not null and termo_confidencialidade is not null)
  )
);

comment on table public.cadastros is
  'Cadastros de personal, empresa e professor: tipo e aprovação da equipe. Só as funções do banco leem e escrevem.';

alter table public.cadastros enable row level security;
revoke all on public.cadastros from public, anon, authenticated;

-- Quem já tem conta continua com acesso.
insert into public.cadastros (id, tipo, situacao, criado_em, decidido_em)
select p.id,
       case u.raw_user_meta_data ->> 'conta' when 'empresa' then 'empresa' when 'professor' then 'professor' else 'personal' end,
       'aprovado', p.criado_em, now()
  from public.personais p
  join auth.users u on u.id = p.id;

-- ─── Cadastro: personal, empresa e professor esperam a aprovação ──────────
create or replace function public.criar_aluno_no_cadastro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m          jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  tipo       text  := coalesce(m ->> 'tipo_conta', 'aluno');
  nascimento date;
  v_whatsapp text  := nullif(regexp_replace(coalesce(m ->> 'whatsapp', ''), '\D', '', 'g'), '');
  v_conta    text;
begin
  if tipo = 'personal' then
    v_conta := case m ->> 'conta' when 'empresa' then 'empresa' when 'professor' then 'professor' else 'personal' end;
    insert into public.cadastros (id, tipo, nome_completo, whatsapp, cref, cref_uf, termo_confidencialidade)
    values (
      new.id,
      v_conta,
      btrim(m ->> 'nome_completo'),
      v_whatsapp,
      upper(btrim(m ->> 'cref')),
      upper(btrim(m ->> 'cref_uf')),
      m ->> 'termo_confidencialidade'
    );
    -- Avisa a equipe (quem ligou as notificações). O professor entra pelo convite.
    if v_conta <> 'professor' then
      perform public.notificar(e.usuario_id, 'cadastro_novo', 'Novo cadastro para aprovar',
                               btrim(m ->> 'nome_completo'), '/equipe',
                               p_chave => 'cadastro:' || new.id || ':' || e.usuario_id)
         from public.equipe e;
    end if;
    return new;
  end if;

  if tipo <> 'aluno' then
    raise exception 'Tipo de conta desconhecido.';
  end if;

  nascimento := (m ->> 'data_nascimento')::date;
  if nascimento is null or not public.tem_18_anos(nascimento) then
    raise exception 'O cadastro é permitido só para maiores de 18 anos.';
  end if;

  insert into public.alunos (id, nome_completo, data_nascimento, genero, whatsapp)
  values (new.id, btrim(m ->> 'nome_completo'), nascimento, nullif(m ->> 'genero', ''), v_whatsapp);

  if coalesce(m ->> 'consentimento_saude_versao', '') <> '' then
    insert into public.consentimentos (aluno_id, tipo, versao_texto)
    values (new.id, 'dados_saude', m ->> 'consentimento_saude_versao');
  end if;

  if v_whatsapp is not null and coalesce(m ->> 'consentimento_whatsapp_versao', '') <> '' then
    insert into public.consentimentos (aluno_id, tipo, versao_texto)
    values (new.id, 'whatsapp', m ->> 'consentimento_whatsapp_versao');
  end if;

  return new;
end
$$;

-- ─── Aprovar e recusar ────────────────────────────────────────────────────
-- Cria a conta de personal com os dados guardados. Só outras funções do banco chamam.
create or replace function public.liberar_cadastro(p_id uuid, p_por uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.personais (id, nome_completo, whatsapp, cref, cref_uf, termo_confidencialidade, termo_aceito_em)
  select c.id, c.nome_completo, c.whatsapp, c.cref, c.cref_uf, c.termo_confidencialidade, c.criado_em
    from public.cadastros c
   where c.id = p_id and c.situacao <> 'aprovado';
  update public.cadastros
     set situacao = 'aprovado', decidido_em = now(), decidido_por = p_por,
         nome_completo = null, whatsapp = null, cref = null, cref_uf = null, termo_confidencialidade = null
   where id = p_id and situacao <> 'aprovado';
end
$$;

create or replace function public.decidir_cadastro(p_id uuid, p_aprovar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_situacao text;
begin
  if not public.sou_da_equipe() then
    raise exception 'Só a equipe do P-Bell aprova cadastros.';
  end if;
  if p_aprovar is null then
    raise exception 'Escolha aprovar ou recusar.';
  end if;
  select situacao into v_situacao from public.cadastros where id = p_id for update;
  if v_situacao is null then
    raise exception 'Este cadastro não existe mais.';
  end if;
  if v_situacao = 'aprovado' then
    raise exception 'Este cadastro já foi aprovado.';
  end if;
  if p_aprovar then
    perform public.liberar_cadastro(p_id, auth.uid());
  else
    update public.cadastros
       set situacao = 'recusado', decidido_em = now(), decidido_por = auth.uid()
     where id = p_id;
  end if;
end
$$;

-- Para o painel: quem espera e quem foi recusado.
create or replace function public.cadastros_para_aprovar()
returns table (id uuid, tipo text, situacao text, nome text, estudio text, email text, whatsapp text,
               cref text, criado_em timestamptz, email_confirmado boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.sou_da_equipe() then
    raise exception 'Só a equipe do P-Bell vê os cadastros.';
  end if;
  return query
    select c.id, c.tipo, c.situacao, c.nome_completo,
           case when c.tipo = 'empresa' then left(u.raw_user_meta_data ->> 'estudio_nome', 80) end,
           u.email::text, c.whatsapp, c.cref || '/' || c.cref_uf, c.criado_em,
           u.email_confirmed_at is not null
      from public.cadastros c
      join auth.users u on u.id = c.id
     where c.situacao <> 'aprovado'
     order by c.criado_em;
end
$$;

-- Para a tela de espera: 'pendente', 'recusado' ou vazio (não há cadastro esperando).
create or replace function public.situacao_do_cadastro()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select c.situacao from public.cadastros c where c.id = auth.uid() and c.situacao <> 'aprovado';
$$;

-- ─── Estúdio ──────────────────────────────────────────────────────────────
create or replace function public.criar_estudio(p_nome text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.personais where id = auth.uid()) then
    raise exception 'Só a conta empresarial cadastra um estúdio.';
  end if;
  if not exists (select 1 from public.cadastros c
                  where c.id = auth.uid() and c.tipo = 'empresa' and c.situacao = 'aprovado')
     and not public.sou_da_equipe() then
    raise exception 'Só a conta empresarial cadastra um estúdio. O personal entra pelo convite da coordenação.';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 2 and 80 then
    raise exception 'Informe o nome do estúdio.';
  end if;
  insert into public.estudios (nome, criado_por) values (btrim(p_nome), auth.uid()) returning id into v_id;
  insert into public.estudio_membros (estudio_id, personal_id, papel) values (v_id, auth.uid(), 'coordenacao');
  return v_id;
end
$$;

-- O convite válido libera o cadastro que ainda espera. Não libera quem foi recusado nem
-- a conta empresarial (que cria estúdio).
create or replace function public.aceitar_convite_estudio(p_codigo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c     public.estudio_convites;
  v_cad public.cadastros;
  v_tem boolean;
begin
  select * into v_cad from public.cadastros where id = auth.uid() for update;
  v_tem := exists (select 1 from public.personais where id = auth.uid());
  if not v_tem then
    if v_cad.id is null then
      raise exception 'Entre com uma conta de personal para entrar no estúdio.';
    end if;
    if v_cad.situacao = 'recusado' then
      raise exception 'Seu cadastro não foi aprovado.';
    end if;
    if v_cad.tipo = 'empresa' then
      raise exception 'Sua conta empresarial ainda espera aprovação.';
    end if;
  end if;
  select * into c from public.estudio_convites where codigo = p_codigo for update;
  if not found or c.usado_em is not null or c.expira_em < now() then
    raise exception 'Este convite não vale mais. Peça um novo à coordenação.';
  end if;
  if not v_tem then
    perform public.liberar_cadastro(auth.uid());
  end if;
  insert into public.estudio_membros (estudio_id, personal_id, papel) values (c.estudio_id, auth.uid(), c.papel)
  on conflict (estudio_id, personal_id) do nothing;
  update public.estudio_convites set usado_por = auth.uid(), usado_em = now() where id = c.id;
  return c.estudio_id;
end
$$;

revoke all on function public.criar_aluno_no_cadastro()            from public, anon, authenticated;
revoke all on function public.liberar_cadastro(uuid, uuid)         from public, anon, authenticated;
revoke all on function public.decidir_cadastro(uuid, boolean)      from public, anon;
revoke all on function public.cadastros_para_aprovar()             from public, anon;
revoke all on function public.situacao_do_cadastro()               from public, anon;
revoke all on function public.criar_estudio(text)                  from public, anon;
revoke all on function public.aceitar_convite_estudio(text)        from public, anon;

grant execute on function public.decidir_cadastro(uuid, boolean)   to authenticated;
grant execute on function public.cadastros_para_aprovar()          to authenticated;
grant execute on function public.situacao_do_cadastro()            to authenticated;
grant execute on function public.criar_estudio(text)               to authenticated;
grant execute on function public.aceitar_convite_estudio(text)     to authenticated;

commit;
