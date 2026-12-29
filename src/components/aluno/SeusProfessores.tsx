import Link from "next/link";
import { Avatar, corPorId } from "@/components/Avatar";
import type { ProfessorDoAluno } from "@/lib/perfil-professor";
import { juntarComE } from "@/lib/formato";

/** Decisão 177: a caixa de cada professor do aluno; tocar abre o perfil. */
export function SeusProfessores({ lista }: { lista: ProfessorDoAluno[] }) {
  if (!lista.length) return null;
  const titulo = lista.length > 1 ? "Seus professores" : "Seu professor";
  return (
    <section className="flex flex-col gap-2" aria-label={titulo}>
      <h2 className="text-[13px] font-extrabold tracking-[0.06em] text-ink-3 uppercase">{titulo}</h2>
      {lista.map((p) => (
        <div key={p.id} className="flex flex-col rounded-[24px] border border-line bg-surface">
          <Link href={`/aluno/professor/${p.id}`} className="flex items-center gap-3 p-3.5">
            <Avatar nome={p.nome} cor={corPorId(p.id)} foto={p.fotoId} tamanho="medio" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] font-bold">{p.nome}</span>
              <span className="block text-[13px] text-ink-3">{juntarComE([...(p.vinculoId ? ["Personal"] : []), ...p.estudios])}</span>
              <span className="block text-[15px] font-semibold text-brand">Ver perfil</span>
            </span>
            <span className="text-ink-3" aria-hidden="true">›</span>
          </Link>
          {p.vinculoId && (
            <Link href={`/aluno/personal/${p.vinculoId}`} className="mx-3.5 flex min-h-11 items-center border-t border-line text-[15px] font-semibold text-ink-2">
              <span className="flex-1">Aulas, pagamentos e evolução</span>
              <span className="text-ink-3" aria-hidden="true">›</span>
            </Link>
          )}
        </div>
      ))}
    </section>
  );
}
