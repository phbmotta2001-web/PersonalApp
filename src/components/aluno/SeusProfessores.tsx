import Link from "next/link";
import { Avatar, corPorId } from "@/components/Avatar";
import type { ProfessorDoAluno } from "@/lib/perfil-professor";
import { juntarComE } from "@/lib/formato";

/** Decisões 177 e 179: os professores do aluno, em lista; tocar abre o perfil. `conversa`: link do WhatsApp por vínculo. */
export function SeusProfessores({ lista, conversa }: { lista: ProfessorDoAluno[]; conversa: Record<string, string> }) {
  if (!lista.length) return null;
  return (
    <section aria-label={lista.length > 1 ? "Seus professores" : "Seu professor"} className="divide-y divide-white/20 border-t border-white/20">
      {lista.map((p) => (
        <div key={p.id} className="py-4">
          <div className="flex items-center gap-3.5">
            <Link href={`/aluno/professor/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
              <Avatar nome={p.nome} cor={corPorId(p.id)} foto={p.fotoId} tamanho="medio" />
              <span className="min-w-0">
                <span className="block text-[17px] font-bold break-words">{p.nome}</span>
                <span className="block text-[15px] text-claro">{juntarComE([...(p.vinculoId ? ["Seu personal"] : []), ...p.estudios])}</span>
              </span>
            </Link>
            {p.vinculoId && conversa[p.vinculoId] && (
              <a href={conversa[p.vinculoId]} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center font-bold text-lime">
                Conversar
              </a>
            )}
          </div>
          {p.vinculoId && (
            <Link href={`/aluno/personal/${p.vinculoId}`} className="mt-2 flex min-h-11 items-center text-[17px] font-semibold">
              <span className="flex-1">Aulas, pagamentos e evolução</span>
              <span aria-hidden="true">›</span>
            </Link>
          )}
        </div>
      ))}
    </section>
  );
}
