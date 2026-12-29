"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Decisão 175: a ficha do aluno em abas. A aba fica no endereço ("?aba=treinos"), para o botão de
 * voltar cair na mesma aba; trocar de aba não empilha telas nem carrega a página de novo.
 */
export function AbasDaFicha({ abas }: { abas: { valor: string; rotulo: string; alerta?: boolean; conteudo: ReactNode }[] }) {
  const pedida = useSearchParams().get("aba");
  const atual = abas.some((a) => a.valor === pedida) ? pedida : abas[0].valor;
  const ir = (valor: string) => window.history.replaceState(null, "", valor === abas[0].valor ? window.location.pathname : `?aba=${valor}`);
  return (
    <>
      <div className="grid grid-cols-3 gap-1 rounded-[24px] border border-line bg-surface p-1" role="tablist" aria-label="Partes da ficha">
        {abas.map((a) => (
          <button
            key={a.valor}
            type="button"
            role="tab"
            id={`aba-${a.valor}`}
            aria-selected={a.valor === atual}
            aria-controls={`painel-${a.valor}`}
            onClick={() => ir(a.valor)}
            className={`flex min-h-11 items-center justify-center gap-1 rounded-full px-1 text-[14px] font-bold ${
              a.valor === atual ? "bg-brand text-brand-ink shadow-sm" : "text-ink-2"
            }`}
          >
            {a.rotulo}
            {a.alerta && <span className="size-2 shrink-0 rounded-full bg-bad" aria-label="precisa de atenção" />}
          </button>
        ))}
      </div>
      {abas.map((a) => (
        // As outras abas ficam escondidas (e não desmontadas): nada que foi digitado se perde.
        <div key={a.valor} role="tabpanel" id={`painel-${a.valor}`} aria-labelledby={`aba-${a.valor}`} className={a.valor === atual ? "flex flex-col gap-5" : "hidden"}>
          {a.conteudo}
        </div>
      ))}
    </>
  );
}
