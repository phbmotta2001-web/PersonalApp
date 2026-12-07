-- ═══════════════════════════════════════════════════════════════════════════
-- P-Bell: personal, estúdio e academia entram direto, sem esperar aprovação.
--
-- Decisão 142 (07/12/2026): desliga a aprovação de cadastros da decisão 128. Quem se
-- cadastra como personal ou empresa já tem a conta liberada na hora (depois de confirmar
-- o e-mail, como antes). A equipe continua recebendo o aviso de cada cadastro novo.
-- • Os cadastros que estão esperando agora são liberados.
-- • Os recusados continuam recusados (a equipe pode aprovar no painel).
-- • Professor continua entrando pelo convite do estúdio.
-- • Alunos não mudam.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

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
    -- Decisão 142: personal e empresa entram direto; a equipe só fica sabendo.
    -- O professor entra pelo convite do estúdio.
    if v_conta <> 'professor' then
      perform public.liberar_cadastro(new.id, null);
      perform public.notificar(e.usuario_id, 'cadastro_novo', 'Novo cadastro no P-Bell',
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

-- ─── Libera quem está esperando agora ─────────────────────────────────────
do $$
declare
  r record;
begin
  for r in select id from public.cadastros where situacao = 'pendente' and tipo in ('personal', 'empresa') loop
    perform public.liberar_cadastro(r.id, null);
  end loop;
end
$$;

commit;
