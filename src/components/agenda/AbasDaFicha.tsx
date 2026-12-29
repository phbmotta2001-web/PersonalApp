"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Decisão 175: a ficha do aluno em abas. A aba fica no endereço ("?aba=treinos"), para o botão de
 * voltar cair na mesma aba; trocar de aba não empilha telas nem carrega a página de novo.
 */
export function AbasDaFicha({ abas }: { abas: { valor: string; rotulo: string; alerta?: boolean; emColunas?: boolean; conteudo: ReactNode }[] }) {
  const pedida = useSearchParams().get("aba");
  const atual = abas.some((a) => a.valor === pedida) ? pedida : abas[0].valor;
  const ir = (valor: string) => window.history.replaceState(null, "", valor === abas[0].valor ? window.location.pathname : `?aba=${valor}`);
  return (
    <>
      <div className="grid grid-cols-12 gap-y-1 rounded-[24px] border border-line bg-surface p-1 xl:flex" role="tablist" aria-label="Partes da ficha">
        {abas.map((a, i) => (
          <button
            key={a.valor}
            type="button"
            role="tab"
            id={`aba-${a.valor}`}
            aria-selected={a.valor === atual}
            aria-controls={`painel-${a.valor}`}
            onClick={() => ir(a.valor)}
            // Sete abas em duas linhas: quatro em cima (nomes curtos) e três embaixo.
            className={`${i < 4 ? "col-span-3" : "col-span-4"} flex min-h-11 items-center justify-center gap-1 rounded-full text-[14px] xl:flex-auto xl:px-2 font-bold ${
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
        <div key={a.valor} role="tabpanel" id={`painel-${a.valor}`} aria-labelledby={`aba-${a.valor}`} className={a.valor === atual ? `flex flex-col gap-5 ${a.emColunas ? "lg:grid lg:grid-cols-2 lg:items-start lg:gap-3" : ""}` : "hidden"}>
          {a.conteudo}
        </div>
      ))}
    </>
  );
}
