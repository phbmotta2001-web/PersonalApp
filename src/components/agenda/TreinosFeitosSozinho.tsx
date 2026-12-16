import { dataCurta, emBrasilia } from "@/lib/expediente";
import type { TreinoFeitoSozinho } from "@/data/treino";
import { tempoDeTreino } from "@/lib/treino";

/** Decisão 150: na ficha, os últimos treinos que o aluno fez sozinho pelo app. */
export function TreinosFeitosSozinho({ lista, total }: { lista: TreinoFeitoSozinho[]; total: (treino: number) => number }) {
  if (lista.length === 0) return null;
  return (
    <section className="flex flex-col gap-1 rounded-[24px] border border-line bg-surface px-4 py-3" aria-label="Treinou sozinho">
      <h3 className="pb-1 text-[17px] font-semibold">Treinou sozinho</h3>
      <ul className="flex flex-col divide-y divide-line">
        {lista.slice(0, 5).map((t) => {
          const n = total(t.treino);
          return (
            <li key={t.id} className="flex items-center gap-2 py-2 text-[15px]">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{t.nome}</span>
                <span className="block text-[13px] text-ink-3">
                  {dataCurta(emBrasilia(t.iniciado).data)} às {emBrasilia(t.iniciado).hora}
                  {` · ${t.feitos}${n > 0 ? ` de ${n}` : ""} ${t.feitos === 1 ? "exercício feito" : "exercícios feitos"}`}
                </span>
              </span>
              <span className="text-[15px] font-bold tabular-nums">
                {t.aberto ? "treinando" : t.encerrado ? tempoDeTreino(Date.parse(t.encerrado) - Date.parse(t.iniciado)) : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
