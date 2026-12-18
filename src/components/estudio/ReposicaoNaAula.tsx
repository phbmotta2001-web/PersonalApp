"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { alunosParaReposicao, marcarReposicaoPelaEquipe, type AlunoParaReposicao } from "@/data/estudio";
import { Aviso } from "../Formulario";

const CHIP = "min-h-9 rounded-full border px-3 text-[13px] font-semibold";

/**
 * Decisão 127: na aula do estúdio (tocada na agenda), a equipe marca a reposição de um aluno aqui.
 * A lista mostra quem tem reposição da modalidade e quantas, com o filtro Meus alunos / Todos.
 * Decisão 156: também quem não tem reposição (exceção), no filtro "Sem reposição".
 */
export function ReposicaoNaAula({ aulaId, livres }: { aulaId: string; livres: number }) {
  const router = useRouter();
  const [lista, setLista] = useState<AlunoParaReposicao[] | null>(null);
  const [soMeus, setSoMeus] = useState(true);
  const [comReposicao, setComReposicao] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  const abrir = () =>
    iniciar(async () => {
      setErro(null);
      setFeito(null);
      const l = await alunosParaReposicao(aulaId);
      setSoMeus(l.some((a) => a.meu));
      setComReposicao(l.some((a) => a.reposicoes > 0));
      setLista(l);
    });

  if (livres <= 0 && !feito) return null;

  if (!lista)
    return (
      <div className="flex flex-col gap-1">
        {feito && <p className="text-[15px] font-semibold text-ok">{feito}</p>}
        {livres > 0 && (
          <button
            type="button"
            disabled={ocupado}
            onClick={abrir}
            className="flex min-h-12 items-center justify-center rounded-full border-2 border-estudio bg-surface text-[15px] font-bold text-estudio"
          >
            {ocupado ? "Carregando…" : `Marcar reposição aqui (${livres} ${livres === 1 ? "vaga" : "vagas"}) ›`}
          </button>
        )}
      </div>
    );

  const temMeus = lista.some((a) => a.meu);
  const mostrar = (soMeus && temMeus ? lista.filter((a) => a.meu) : lista).filter((a) => (a.reposicoes > 0) === comReposicao);
  const chip = (ativo: boolean) => `${CHIP} ${ativo ? "border-estudio bg-estudio text-white dark:bg-estudio-fundo" : "border-line bg-surface text-ink-2"}`;

  return (
    <section className="flex flex-col gap-2 rounded-[16px] border-2 border-estudio bg-surface p-3" aria-label="Marcar reposição">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[15px] font-extrabold">Quem vai repor aqui?</h2>
        <button type="button" onClick={() => setLista(null)} className="text-[15px] font-semibold text-ink-3">
          Fechar
        </button>
      </div>
      <div className="flex gap-1.5" role="group" aria-label="Reposição">
        {[
          { v: true, t: "Com reposição" },
          { v: false, t: "Sem reposição" },
        ].map((o) => (
          <button key={o.t} type="button" aria-pressed={comReposicao === o.v} onClick={() => setComReposicao(o.v)} className={chip(comReposicao === o.v)}>
            {o.t}
          </button>
        ))}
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
              className={chip(soMeus === o.v)}
            >
              {o.t}
            </button>
          ))}
        </div>
      )}
      {mostrar.length === 0 ? (
        <p className="text-[15px] text-ink-2">{comReposicao ? "Nenhum aluno com reposição desta modalidade para usar." : "Nenhum outro aluno para encaixar."}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {mostrar.map((a) => (
            <li key={a.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{a.nome}</span>
                <span className={`block text-[13px] font-semibold ${a.reposicoes > 0 ? "text-estudio" : "text-ink-3"}`}>
                  {a.reposicoes > 0 ? `${a.reposicoes} ${a.reposicoes === 1 ? "reposição" : "reposições"}` : "Sem reposição: entra como exceção"}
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
                className="shrink-0 rounded-full bg-estudio px-3 py-1.5 text-[15px] font-bold text-white dark:bg-estudio-fundo"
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
