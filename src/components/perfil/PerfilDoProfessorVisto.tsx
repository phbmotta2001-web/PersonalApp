import { Avatar, corPorId } from "@/components/Avatar";
import { enderecoDaFoto, linhas, perfilVazio, type PerfilDoProfessor } from "@/lib/perfil-professor";

/** Decisão 177: o perfil do professor como o aluno vê. `children`: os botões do aluno. */
export function PerfilDoProfessorVisto({ perfil: p, id, children }: { perfil: PerfilDoProfessor; id: string; children?: React.ReactNode }) {
  const detalhes = [p.idade != null && `${p.idade} anos`, p.cref && `CREF ${p.cref}`].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col items-center gap-1 text-center">
        <Avatar nome={p.nome} cor={corPorId(id)} tamanho="enorme" foto={p.principal} />
        <h2 className="mt-2 font-display text-[24px] leading-tight font-extrabold">{p.nome}</h2>
        {detalhes && <p className="text-[15px] text-ink-2">{detalhes}</p>}
      </header>
      {children}
      {p.especializacoes.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-2" aria-label="Especializações">
          {p.especializacoes.map((e) => (
            <li key={e} className="rounded-full bg-brand-soft px-3 py-1.5 text-[15px] font-semibold text-brand">
              {e}
            </li>
          ))}
        </ul>
      )}
      {p.descricao && (
        <section className="rounded-[24px] border border-line bg-surface p-4" aria-label="Sobre">
          <h3 className="mb-1 text-[17px] font-bold">Sobre</h3>
          <p className="text-[15px] break-words whitespace-pre-line text-ink-2">{p.descricao}</p>
        </section>
      )}
      {p.fotos.length > 0 && (
        <ul className="-mx-[18px] flex snap-x gap-3 overflow-x-auto px-[18px] pb-1" aria-label="Fotos" tabIndex={0}>
          {p.fotos.map((f, i) => (
            <li key={f} className="w-60 shrink-0 snap-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login, já reduzida */}
              <img src={enderecoDaFoto(f)} alt={`Foto ${i + 1} de ${p.nome}`} loading="lazy" className="aspect-[4/5] w-full rounded-[24px] bg-surface-2 object-cover" />
            </li>
          ))}
        </ul>
      )}
      <Lista titulo="Formação" itens={linhas(p.formacao)} />
      <Lista titulo="Cursos" itens={linhas(p.cursos)} />
      {perfilVazio(p) && <p className="text-center text-[15px] text-ink-3">{p.nome.split(" ")[0]} ainda não preencheu o perfil.</p>}
    </div>
  );
}

function Lista({ titulo, itens }: { titulo: string; itens: string[] }) {
  if (!itens.length) return null;
  return (
    <section className="rounded-[24px] border border-line bg-surface p-4" aria-label={titulo}>
      <h3 className="mb-1 text-[17px] font-bold">{titulo}</h3>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] break-words text-ink-2 marker:text-brand">
        {itens.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </section>
  );
}
