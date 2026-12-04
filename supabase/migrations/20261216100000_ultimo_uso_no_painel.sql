-- ═══════════════════════════════════════════════════════════════════════════
-- P-Bell: "último acesso" do painel da beta pelo uso do app, não pelo login.
--
-- Decisão 137 (04/12/2026): o painel mostrava a data do último login. Com o app instalado,
-- a pessoa fica conectada e quase nunca faz login de novo, então a data parava. Agora vale
-- a última vez que a sessão foi renovada (o app renova enquanto está em uso, cerca de 1 vez
-- por hora), ou o login, o que for mais recente.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- Última vez que a pessoa usou o app: login ou renovação da sessão.
create or replace function public.ultimo_uso(p_usuario uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    (select u.last_sign_in_at from auth.users u where u.id = p_usuario),
    (select max(s.updated_at) from auth.sessions s where s.user_id = p_usuario)
  );
$$;

revoke all on function public.ultimo_uso(uuid) from public, anon, authenticated;

create or replace function public.painel_beta()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := public.hoje_brasilia();
begin
  if not exists (select 1 from public.equipe where usuario_id = auth.uid()) then
    raise exception 'Só a equipe do P-Bell vê este painel.';
  end if;

  return jsonb_build_object(
    'totais', jsonb_build_object(
      'personais', (select count(*) from public.personais where id not in (select usuario_id from public.equipe)),
      'personais_configurados', (select count(*) from public.personais
                                   where configurado_em is not null and id not in (select usuario_id from public.equipe)),
      'alunos_com_conta', (select count(*) from public.alunos),
      'alunos_ativos', (select count(*) from public.vinculos where situacao = 'ativo'),
      'alunos_sem_app', (select count(*) from public.vinculos where situacao = 'ativo' and sem_conta),
      'convites_pendentes', (select count(*) from public.vinculos where situacao = 'convidado' and expira_em > now()),
      'aulas_7_dias', (select count(*) from public.aulas
                        where inicio >= now() - interval '7 days' and inicio < now()
                          and situacao in ('agendada', 'confirmada', 'realizada')),
      'cobrancas_pagas_30_dias', (select count(*) from public.cobrancas
                                   where situacao = 'paga' and pago_em >= v_hoje - 30),
      'entraram_7_dias', (select count(*) from auth.users u
                            where public.ultimo_uso(u.id) >= now() - interval '7 days' and u.id not in (select usuario_id from public.equipe))
    ),
    'personais', coalesce((
      select jsonb_agg(linha order by (linha ->> 'criado_em') desc)
        from (
          select jsonb_build_object(
            'nome', p.nome_completo,
            'email', u.email,
            'whatsapp', p.whatsapp,
            'criado_em', p.criado_em,
            'configurado', p.configurado_em is not null,
            'ultimo_acesso', public.ultimo_uso(u.id),
            'alunos_ativos', (select count(*) from public.vinculos v where v.personal_id = p.id and v.situacao = 'ativo'),
            'alunos_com_app', (select count(*) from public.vinculos v
                                where v.personal_id = p.id and v.situacao = 'ativo' and v.aluno_id is not null),
            'convites_pendentes', (select count(*) from public.vinculos v
                                    where v.personal_id = p.id and v.situacao = 'convidado' and v.expira_em > now()),
            'aulas_7_dias', (select count(*) from public.aulas a
                              where a.personal_id = p.id and a.inicio >= now() - interval '7 days' and a.inicio < now()
                                and a.situacao in ('agendada', 'confirmada', 'realizada')),
            'aulas_proximos_7_dias', (select count(*) from public.aulas a
                                       where a.personal_id = p.id and a.inicio >= now() and a.inicio < now() + interval '7 days'
                                         and a.situacao in ('agendada', 'confirmada', 'pendente')),
            'cobrancas_pagas_30_dias', (select count(*) from public.cobrancas c
                                         where c.personal_id = p.id and c.situacao = 'paga' and c.pago_em >= v_hoje - 30)
          ) as linha
            from public.personais p
            join auth.users u on u.id = p.id
           where p.id not in (select usuario_id from public.equipe)
        ) t
    ), '[]'::jsonb)
  );
end
$$;

commit;
