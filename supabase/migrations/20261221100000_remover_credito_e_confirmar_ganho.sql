-- ═══════════════════════════════════════════════════════════════════════════
-- 93 · P-Bell: remover reposição do aluno particular e o professor confirmar o que
-- recebeu do estúdio (decisão 145).
--
-- • Ficha do aluno (personal): cada reposição para marcar ganha um "x". Serve para quando
--   o personal combina outra coisa com o aluno. Reposição já usada numa aula não sai.
-- • Financeiro do personal: em cada estúdio, "Recebi" confirma o pagamento do mês, com o
--   valor que veio de verdade (dá para mudar). "Desfazer" volta para a previsão. É o mesmo
--   registro que a coordenação marca no estúdio.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar tudo > Run. UMA vez,
-- ANTES de enviar o site novo.
-- Está dentro de begin/commit: se der erro em qualquer ponto, nada muda.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create or replace function public.remover_credito_reposicao(p_credito uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.creditos_reposicao;
begin
  select * into c from public.creditos_reposicao where id = p_credito and personal_id = auth.uid() for update;
  if not found then
    raise exception 'Reposição não encontrada.';
  end if;
  if c.usado_em_aula_id is not null then
    raise exception 'Esta reposição já foi usada numa aula.';
  end if;
  delete from public.creditos_reposicao where id = c.id;
end
$$;

-- O professor confirma o que recebeu do estúdio no mês (p_valor vazio: desfaz).
create or replace function public.confirmar_meu_pagamento_estudio(p_estudio uuid, p_mes date, p_valor_centavos integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mes date := date_trunc('month', p_mes)::date;
begin
  if not exists (select 1 from public.estudio_membros where estudio_id = p_estudio and personal_id = auth.uid()) then
    raise exception 'Você não faz parte deste estúdio.';
  end if;
  if p_mes is null or v_mes > date_trunc('month', public.hoje_brasilia())::date then
    raise exception 'Escolha um mês que já começou.';
  end if;
  if p_valor_centavos is null then
    delete from public.estudio_pagamentos where estudio_id = p_estudio and personal_id = auth.uid() and mes = v_mes;
    return;
  end if;
  if p_valor_centavos < 0 or p_valor_centavos > 10000000 then
    raise exception 'Confira o valor.';
  end if;
  insert into public.estudio_pagamentos (estudio_id, personal_id, mes, valor_centavos, pago_em)
  values (p_estudio, auth.uid(), v_mes, p_valor_centavos, public.hoje_brasilia())
  on conflict (estudio_id, personal_id, mes) do update set valor_centavos = excluded.valor_centavos, pago_em = excluded.pago_em;
end
$$;

revoke all on function public.remover_credito_reposicao(uuid)                       from public, anon;
revoke all on function public.confirmar_meu_pagamento_estudio(uuid, date, integer)  from public, anon;
grant execute on function public.remover_credito_reposicao(uuid)                    to authenticated;
grant execute on function public.confirmar_meu_pagamento_estudio(uuid, date, integer) to authenticated;

commit;
