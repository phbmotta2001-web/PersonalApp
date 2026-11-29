"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { alunosParaReposicao, marcarReposicaoPelaEquipe, type AlunoParaReposicao } from "@/data/estudio";
import { Aviso } from "../Formulario";

const CHIP = "min-h-9 rounded-full border px-3 text-[13.5px] font-semibold";

/**
 * Decisão 127: na aula do estúdio (tocada na agenda), a equipe marca a reposição de um aluno aqui.
 * A lista mostra quem tem reposição da modalidade e quantas, com o filtro Meus alunos / Todos.
 */
export function ReposicaoNaAula({ aulaId, livres }: { aulaId: string; livres: number }) {
  const router = useRouter();
  const [lista, setLista] = useState<AlunoParaReposicao[] | null>(null);
  const [soMeus, setSoMeus] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  const abrir = () =>
    iniciar(async () => {
      setErro(null);
      setFeito(null);
      const l = await alunosParaReposicao(aulaId);
      setSoMeus(l.some((a) => a.meu));
      setLista(l);
    });

  if (livres <= 0 && !feito) return null;

  if (!lista)
    return (
      <div className="flex flex-col gap-1">
        {feito && <p className="text-[14.5px] font-semibold text-ok">{feito}</p>}
        {livres > 0 && (
          <button
            type="button"
            disabled={ocupado}
            onClick={abrir}
            className="flex min-h-12 items-center justify-center rounded-[14px] border-2 border-estudio bg-surface text-[15px] font-bold text-estudio"
          >
            {ocupado ? "Carregando…" : `Marcar reposição aqui (${livres} ${livres === 1 ? "vaga" : "vagas"}) ›`}
          </button>
        )}
      </div>
    );

  const temMeus = lista.some((a) => a.meu);
  const mostrar = soMeus && temMeus ? lista.filter((a) => a.meu) : lista;

  return (
    <section className="flex flex-col gap-2 rounded-[16px] border-2 border-estudio bg-surface p-3" aria-label="Marcar reposição">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[15.5px] font-extrabold">Quem vai repor aqui?</h2>
        <button type="button" onClick={() => setLista(null)} className="text-[14px] font-semibold text-ink-3">
          Fechar
        </button>
      </div>
      {temMeus && (
        <div className="flex gap-1.5" role="group" aria-label="Filtro">
          {[
            { v: true, t: "Meus alunos" },
            { v: false, t: "Todos" },
          ].map((o) => (
            <button
              key={o.t}
              type="button"
              aria-pressed={soMeus === o.v}
              onClick={() => setSoMeus(o.v)}
              className={`${CHIP} ${soMeus === o.v ? "border-estudio bg-estudio text-white dark:bg-estudio-fundo" : "border-line bg-surface text-ink-2"}`}
            >
              {o.t}
            </button>
          ))}
        </div>
      )}
      {mostrar.length === 0 ? (
        <p className="text-[14.5px] text-ink-2">Nenhum aluno com reposição desta modalidade para usar.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {mostrar.map((a) => (
            <li key={a.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{a.nome}</span>
                <span className="block text-[13px] font-semibold text-estudio">
                  {a.reposicoes} {a.reposicoes === 1 ? "reposição" : "reposições"}
                </span>
              </span>
              <button
                type="button"
                disabled={ocupado}
                onClick={() =>
                  iniciar(async () => {
                    setErro(null);
                    const r = await marcarReposicaoPelaEquipe(aulaId, a.id);
                    if (!r.ok) return setErro(r.erro);
                    setLista(null);
                    setFeito(`${a.nome.split(" ")[0]} vai repor nesta aula.`);
                    router.refresh();
                  })
                }
                className="shrink-0 rounded-[10px] bg-estudio px-3 py-1.5 text-[14px] font-bold text-white dark:bg-estudio-fundo"
              >
                Marcar
              </button>
            </li>
          ))}
        </ul>
      )}
      <Aviso>{erro}</Aviso>
    </section>
  );
}
