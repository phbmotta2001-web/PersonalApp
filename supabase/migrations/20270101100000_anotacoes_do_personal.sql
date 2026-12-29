-- Decisão 176: anotações do personal sobre o aluno. Só o personal lê e escreve; o aluno não vê.
begin;

create table public.vinculo_anotacoes (
  id         uuid primary key default gen_random_uuid(),
  vinculo_id uuid not null references public.vinculos (id) on delete cascade,
  texto      text not null check (char_length(btrim(texto)) between 1 and 1000),
  criada_em  timestamptz not null default now()
);
create index vinculo_anotacoes_vinculo on public.vinculo_anotacoes (vinculo_id, criada_em desc);
alter table public.vinculo_anotacoes enable row level security;
create policy "só o personal lê as anotações" on public.vinculo_anotacoes
  for select to authenticated
  using (exists (select 1 from public.vinculos v where v.id = vinculo_id and v.personal_id = auth.uid()));
revoke all on public.vinculo_anotacoes from anon, authenticated;
grant select on public.vinculo_anotacoes to authenticated;

create function public.criar_anotacao(p_vinculo uuid, p_texto text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.vinculos where id = p_vinculo and personal_id = auth.uid() and situacao = 'ativo') then
    raise exception 'Só o personal do aluno faz anotações.';
  end if;
  if char_length(btrim(coalesce(p_texto, ''))) not between 1 and 1000 then
    raise exception 'Escreva a anotação, com até 1000 letras.';
  end if;
  insert into public.vinculo_anotacoes (vinculo_id, texto) values (p_vinculo, btrim(p_texto)) returning id into v_id;
  return v_id;
end
$$;

create function public.apagar_anotacao(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.vinculo_anotacoes n
   using public.vinculos v
   where n.id = p_id and v.id = n.vinculo_id and v.personal_id = auth.uid();
$$;

revoke all on function public.criar_anotacao(uuid, text) from public, anon;
revoke all on function public.apagar_anotacao(uuid) from public, anon;
grant execute on function public.criar_anotacao(uuid, text) to authenticated;
grant execute on function public.apagar_anotacao(uuid) to authenticated;

commit;
