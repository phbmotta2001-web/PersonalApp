"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { darReposicaoDaFalta } from "@/data/estudio";
import { Interruptor } from "../Interruptor";

/**
 * Decisão 156: na falta de um aluno, o professor ou a coordenação ligam ou desligam a reposição
 * (exceções: avisou no prazo mas ninguém marcou, ou avisou em cima da hora e o estúdio quer dar).
 */
export function ReposicaoDaFalta({ aulaId, alunoId, ganhou }: { aulaId: string; alunoId: string; ganhou: boolean }) {
  const router = useRouter();
  const [ligado, setLigado] = useState(ganhou);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <div className="flex w-full flex-col gap-1">
      <Interruptor
        ligado={ligado}
        ocupado={ocupado}
        cor="bg-estudio"
        titulo="Dar reposição"
        texto={ligado ? "Ganha uma reposição por esta falta." : "Esta falta não dá reposição."}
        mudar={(v) =>
          iniciar(async () => {
            setErro(null);
            const r = await darReposicaoDaFalta(aulaId, alunoId, v);
            if (!r.ok) return setErro(r.erro);
            setLigado(v);
            router.refresh();
          })
        }
      />
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}
