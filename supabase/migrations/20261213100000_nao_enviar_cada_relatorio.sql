-- ═══════════════════════════════════════════════════════════════════════════
-- 85 · P-Bell: "Não enviar" em cada relatório (decisão 133).
--
-- • O personal escolhe não enviar o relatório de um aluno (antes era o do mês inteiro).
--   O aviso daquele aluno sai do "Precisa de você"; dá para enviar depois, se mudar de ideia.
-- • O que foi marcado com o botão do mês inteiro (migração 84) vale para cada aluno que ainda
--   não tinha recebido. A tabela e a função do mês inteiro saem.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.relatorios_nao_enviados (
  vinculo_id  uuid not null references public.vinculos (id) on delete cascade,
  mes         date not null check (extract(day from mes) = 1),
  marcado_em  timestamptz not null default now(),
  primary key (vinculo_id, mes)
);
alter table public.relatorios_nao_enviados enable row level security;
drop policy if exists "personal le os relatorios nao enviados" on public.relatorios_nao_enviados;
create policy "personal le os relatorios nao enviados" on public.relatorios_nao_enviados
  for select to authenticated
  using (exists (select 1 from public.vinculos v where v.id = vinculo_id and v.personal_id = auth.uid()));
revoke all on public.relatorios_nao_enviados from anon;
revoke insert, update, delete on public.relatorios_nao_enviados from authenticated;

create or replace function public.nao_enviar_relatorio(p_vinculo uuid, p_mes date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.vinculos where id = p_vinculo and personal_id = auth.uid() and situacao = 'ativo') then
    raise exception 'Só o personal do aluno decide sobre o relatório.';
  end if;
  if p_mes is null or date_trunc('month', p_mes)::date >= date_trunc('month', public.hoje_brasilia())::date then
    raise exception 'Escolha um mês que já terminou.';
  end if;
  insert into public.relatorios_nao_enviados (vinculo_id, mes) values (p_vinculo, date_trunc('month', p_mes)::date)
  on conflict (vinculo_id, mes) do nothing;
end
$$;

-- O "Não enviar" do mês inteiro (migração 84) passa para cada aluno que ainda não recebeu.
do $$
begin
  if to_regclass('public.relatorios_dispensados') is not null then
    insert into public.relatorios_nao_enviados (vinculo_id, mes, marcado_em)
    select v.id, d.mes, d.dispensado_em
      from public.relatorios_dispensados d
      join public.vinculos v on v.personal_id = d.personal_id and v.situacao = 'ativo'
     where not exists (select 1 from public.relatorios_mensais m where m.vinculo_id = v.id and m.mes = d.mes)
    on conflict (vinculo_id, mes) do nothing;
  end if;
end
$$;
drop function if exists public.dispensar_relatorios_do_mes(date);
drop table if exists public.relatorios_dispensados;

revoke all on function public.nao_enviar_relatorio(uuid, date) from public, anon;
grant execute on function public.nao_enviar_relatorio(uuid, date) to authenticated;

commit;
