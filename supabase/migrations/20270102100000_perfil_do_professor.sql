-- Decisão 177: perfil do professor (descrição, especializações, formação, cursos, idade e fotos).
-- Só o próprio professor edita. Só os alunos dele veem: os particulares e os das turmas fixas no estúdio.
begin;

create table public.personal_perfis (
  personal_id      uuid primary key references public.personais (id) on delete cascade,
  descricao        text not null default '' check (char_length(descricao) <= 1000),
  especializacoes  text[] not null default '{}' check (cardinality(especializacoes) <= 12),
  formacao         text not null default '' check (char_length(formacao) <= 1000),
  cursos           text not null default '' check (char_length(cursos) <= 1000),
  nascimento       date,
  atualizado_em    timestamptz not null default now()
);
create table public.personal_fotos (
  id           uuid primary key default gen_random_uuid(),
  personal_id  uuid not null references public.personais (id) on delete cascade,
  principal    boolean not null default false,
  imagem       bytea not null check (octet_length(imagem) between 100 and 400000),
  criada_em    timestamptz not null default now()
);
create index personal_fotos_por_personal on public.personal_fotos (personal_id, criada_em);
create unique index personal_fotos_uma_principal on public.personal_fotos (personal_id) where principal;

-- Ninguém lê nem grava direto: tudo passa pelas funções abaixo.
alter table public.personal_perfis enable row level security;
alter table public.personal_fotos enable row level security;
revoke all on public.personal_perfis, public.personal_fotos from anon, authenticated;

-- Os professores do aluno logado, cada um uma vez (mesmo que seja o personal dele e também dê aula no estúdio).
create function public.professores_do_aluno()
returns table (personal_id uuid, nome text, vinculo_id uuid, estudios text[], foto_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with ligados as (
    select v.personal_id, v.id as vinculo_id, null::text as estudio
      from public.vinculos v
     where v.aluno_id = auth.uid() and v.situacao = 'ativo'
    union all
    select t.professor_id, null, e.nome
      from public.estudio_alunos ea
      join public.turma_alunos ta on ta.estudio_aluno_id = ea.id
      join public.turmas t on t.id = ta.turma_id and t.ativa and t.professor_id is not null
      join public.estudios e on e.id = t.estudio_id
     where ea.aluno_id = auth.uid() and ea.situacao = 'ativo'
  )
  select p.id, p.nome_completo,
         (array_agg(l.vinculo_id) filter (where l.vinculo_id is not null))[1],
         coalesce(array_agg(distinct l.estudio) filter (where l.estudio is not null), '{}'),
         (select f.id from public.personal_fotos f where f.personal_id = p.id and f.principal)
    from ligados l
    join public.personais p on p.id = l.personal_id
   group by p.id, p.nome_completo
   order by bool_or(l.vinculo_id is not null) desc, p.nome_completo
$$;

create function public.pode_ver_professor(p_personal uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_personal = auth.uid(), false)
      or exists (select 1 from public.professores_do_aluno() x where x.personal_id = p_personal)
$$;

-- A data de nascimento só volta para o próprio professor; o aluno recebe a idade.
create function public.perfil_do_professor(p_personal uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'nome', p.nome_completo,
           'cref', p.cref || '/' || p.cref_uf,
           'descricao', coalesce(pp.descricao, ''),
           'especializacoes', to_jsonb(coalesce(pp.especializacoes, '{}'::text[])),
           'formacao', coalesce(pp.formacao, ''),
           'cursos', coalesce(pp.cursos, ''),
           'idade', extract(year from age(public.hoje_brasilia(), pp.nascimento))::integer,
           'nascimento', case when p.id = auth.uid() then pp.nascimento end,
           'principal', (select f.id from public.personal_fotos f where f.personal_id = p.id and f.principal),
           'fotos', coalesce((select jsonb_agg(f.id order by f.criada_em, f.id) from public.personal_fotos f
                               where f.personal_id = p.id and not f.principal), '[]'::jsonb))
    from public.personais p
    left join public.personal_perfis pp on pp.personal_id = p.id
   where p.id = p_personal and public.pode_ver_professor(p_personal)
$$;

create function public.salvar_perfil_do_professor(p_descricao text, p_especializacoes text[], p_formacao text, p_cursos text, p_nascimento date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_esp text[];
begin
  if not exists (select 1 from public.personais where id = auth.uid()) then
    raise exception 'Só o professor edita o próprio perfil.';
  end if;
  if greatest(char_length(coalesce(p_descricao, '')), char_length(coalesce(p_formacao, '')), char_length(coalesce(p_cursos, ''))) > 1000 then
    raise exception 'Cada texto do perfil pode ter até 1000 letras.';
  end if;
  select coalesce(array_agg(x.nome order by x.ordem), '{}') into v_esp
    from (select btrim(u.nome) as nome, min(u.ordem) as ordem
            from unnest(coalesce(p_especializacoes, '{}')) with ordinality as u (nome, ordem)
           where btrim(coalesce(u.nome, '')) <> '' group by btrim(u.nome)) x;
  if cardinality(v_esp) > 12 or exists (select 1 from unnest(v_esp) n where char_length(n) > 40) then
    raise exception 'Escolha até 12 especializações, com até 40 letras cada.';
  end if;
  if p_nascimento is not null and (p_nascimento < '1900-01-01' or p_nascimento > public.hoje_brasilia() - interval '18 years') then
    raise exception 'Confira a data de nascimento.';
  end if;
  insert into public.personal_perfis as pp (personal_id, descricao, especializacoes, formacao, cursos, nascimento)
  values (auth.uid(), btrim(coalesce(p_descricao, '')), v_esp, btrim(coalesce(p_formacao, '')), btrim(coalesce(p_cursos, '')), p_nascimento)
  on conflict (personal_id) do update
     set descricao = excluded.descricao, especializacoes = excluded.especializacoes, formacao = excluded.formacao,
         cursos = excluded.cursos, nascimento = excluded.nascimento, atualizado_em = now();
end
$$;

-- A foto chega em JPEG, já reduzida pelo aparelho. A principal nova substitui a antiga; as outras são até 6.
create function public.guardar_foto_do_professor(p_imagem text, p_principal boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_img bytea;
  v_id  uuid;
begin
  -- Trava a linha do professor: dois envios juntos não passam do limite.
  perform 1 from public.personais where id = auth.uid() for update;
  if not found then
    raise exception 'Só o professor edita o próprio perfil.';
  end if;
  if p_imagem is null or char_length(p_imagem) > 560000 then
    raise exception 'A foto ficou grande demais. Tente outra.';
  end if;
  begin
    v_img := decode(p_imagem, 'base64');
  exception when others then
    raise exception 'Não deu para ler a foto. Tente outra.';
  end;
  if octet_length(v_img) < 100 or substring(v_img from 1 for 3) <> '\xffd8ff'::bytea then
    raise exception 'Não deu para ler a foto. Tente outra.';
  end if;
  if octet_length(v_img) > 400000 then
    raise exception 'A foto ficou grande demais. Tente outra.';
  end if;
  if coalesce(p_principal, false) then
    delete from public.personal_fotos where personal_id = auth.uid() and principal;
  elsif (select count(*) from public.personal_fotos where personal_id = auth.uid() and not principal) >= 6 then
    raise exception 'O perfil aceita até 6 fotos. Apague uma para pôr outra.';
  end if;
  insert into public.personal_fotos (personal_id, principal, imagem)
  values (auth.uid(), coalesce(p_principal, false), v_img) returning id into v_id;
  return v_id;
end
$$;

create function public.apagar_foto_do_professor(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.personal_fotos where id = p_id and personal_id = auth.uid()
$$;

create function public.foto_do_professor(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(f.imagem, 'base64') from public.personal_fotos f where f.id = p_id and public.pode_ver_professor(f.personal_id)
$$;

revoke all on function public.professores_do_aluno() from public, anon;
revoke all on function public.pode_ver_professor(uuid) from public, anon, authenticated;
revoke all on function public.perfil_do_professor(uuid) from public, anon;
revoke all on function public.salvar_perfil_do_professor(text, text[], text, text, date) from public, anon;
revoke all on function public.guardar_foto_do_professor(text, boolean) from public, anon;
revoke all on function public.apagar_foto_do_professor(uuid) from public, anon;
revoke all on function public.foto_do_professor(uuid) from public, anon;
grant execute on function public.professores_do_aluno() to authenticated;
grant execute on function public.perfil_do_professor(uuid) to authenticated;
grant execute on function public.salvar_perfil_do_professor(text, text[], text, text, date) to authenticated;
grant execute on function public.guardar_foto_do_professor(text, boolean) to authenticated;
grant execute on function public.apagar_foto_do_professor(uuid) to authenticated;
grant execute on function public.foto_do_professor(uuid) to authenticated;

commit;
