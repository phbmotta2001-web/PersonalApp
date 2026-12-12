"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmar } from "@/components/Confirmacao";
import { removerReposicaoDoAluno } from "@/data/aulas";
import { dataCurta } from "@/lib/expediente";
import { Aviso } from "../Formulario";
import { Icone } from "../Icone";

/** Decisão 145: as reposições do aluno particular, cada uma com um "x" (o personal combinou outra coisa). */
export function ReposicoesDoAluno({ lista }: { lista: { id: string; validoAte: string }[] }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  if (lista.length === 0) return null;
  return (
    <section className="flex flex-col gap-1 rounded-[24px] border border-line bg-surface px-4 py-3" aria-label="Reposições para marcar">
      <h3 className="pb-1 text-[17px] font-semibold">Reposições para marcar</h3>
      <ul className="flex flex-col divide-y divide-line">
        {lista.map((r, i) => (
          <li key={r.id} className="flex items-center gap-2 py-1.5 text-[15px]">
            <span className="flex-1">
              Reposição {i + 1} <span className="text-ink-3">· vale até {dataCurta(r.validoAte)}</span>
            </span>
            <button
              type="button"
              disabled={removendo !== null}
              aria-label={`Remover a reposição ${i + 1}`}
              onClick={async () => {
                setErro(null);
                if (!(await confirmar("Remover esta reposição? O aluno não vai mais poder marcar esta aula.", { botao: "Remover", perigo: true }))) return;
                setRemovendo(r.id);
                iniciar(async () => {
                  const x = await removerReposicaoDoAluno(r.id);
                  setRemovendo(null);
                  if (!x.ok) return setErro(x.erro);
                  router.refresh();
                });
              }}
              className="grid size-10 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-bad disabled:opacity-50"
            >
              <Icone nome="fechar" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <Aviso>{erro}</Aviso>
    </section>
  );
}
