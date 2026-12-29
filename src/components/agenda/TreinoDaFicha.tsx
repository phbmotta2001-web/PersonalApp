import Link from "next/link";
import { diasDoTreinoEmTexto, type TreinoCompleto } from "@/lib/treino";
import { IniciarAulaComTreino } from "../ControlesDoTreino";
import { Icone } from "../Icone";
import { NovoTreino } from "./NovoTreino";

/**
 * Decisão 136: os treinos do aluno (Treino A, B…), cada um com os dias da semana em que é o da
 * aula, o que será trabalhado e o número de exercícios. O personal cria, abre e remove; o aluno vê.
 */
export function TreinoDaFicha({
  treino,
  base,
  quem,
  vinculoId,
  titulo,
}: {
  treino: TreinoCompleto;
  /** Endereço base do treino: ".../treino" (o número do treino vai no fim). */
  base: string;
  quem: "personal" | "aluno";
  /** Personal: para criar treino. */
  vinculoId?: string;
  /** Aluno com mais de um personal: o nome de quem montou. */
  titulo?: string;
}) {
  const semNada = (t: TreinoCompleto["treinos"][number]) => !t.foco && !(treino.exercicios[t.n]?.length ?? 0);
  // Decisão 183: treino ainda vazio não aparece para o aluno.
  const lista = [...treino.treinos].filter((t) => quem === "personal" || !semNada(t)).sort((a, b) => a.n - b.n);
  if (quem === "aluno" && lista.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4" aria-label={titulo ?? "Treinos"}>
      <div className="flex items-center gap-2">
        <Icone nome="estrela" className="size-[18px] text-brand" />
        <h3 className="flex-1 text-[17px] font-bold">{titulo ?? (quem === "aluno" ? "Seus treinos" : "Treinos")}</h3>
        {quem === "personal" && <span className="text-[13px] text-ink-3">o aluno vê no app</span>}
      </div>
      {lista.length === 0 ? (
        <p className="text-[15px] text-ink-3">Nenhum treino ainda. Crie o primeiro e escolha os dias da semana em que ele vale.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {lista.map((t) => {
            const n = treino.exercicios[t.n]?.length ?? 0;
            return (
              <li key={t.n} className="flex items-center gap-2">
                <Link href={`${base}/${t.n}`} className="flex min-w-0 flex-1 items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{t.nome}</span>
                    <span className="block text-[13px] font-semibold text-ink-3">{diasDoTreinoEmTexto(t.dias)}</span>
                    {quem === "personal" && semNada(t) && <span className="block text-[13px] font-semibold text-gold">vazio: o aluno ainda não vê</span>}
                    {(t.foco || n > 0) && (
                      <span className="block truncate text-[13px] text-ink-2">
                        {[t.foco, n > 0 && `${n} ${n === 1 ? "exercício" : "exercícios"}`].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </span>
                  <span className="text-ink-3" aria-hidden="true">
                    ›
                  </span>
                </Link>
                {/* Decisão 143: começa a aula agora com este treino. */}
                {quem === "personal" && vinculoId && <IniciarAulaComTreino vinculoId={vinculoId} treino={t.n} nome={t.nome} />}
              </li>
            );
          })}
        </ul>
      )}
      {quem === "personal" && vinculoId && lista.length < 20 && <NovoTreino vinculoId={vinculoId} base={base} vazio={lista.find(semNada)?.n} />}
    </section>
  );
}
