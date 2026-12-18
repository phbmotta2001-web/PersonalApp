"use client";

import { useState } from "react";
import { centavosParaReais } from "@/lib/matricula";
import { duracaoDoGiro, Odometro } from "../Odometro";

/**
 * Decisão 162: no Financeiro, "Recebido no mês" mostra o recebido sobre o total do mês
 * (recebido + a receber) e, em cima, uma barra que enche junto com o giro dos números.
 */
export function RecebidoDoMes({ recebido, total }: { recebido: number; total: number }) {
  const [girando, setGirando] = useState(false);
  const texto = centavosParaReais(recebido);
  const parte = total > 0 ? Math.min(1, recebido / total) : 0;
  return (
    <div className="col-span-2 flex flex-col gap-2 rounded-[24px] border border-line bg-surface px-4 py-3.5 lg:col-span-3">
      <span className="text-[13px] text-ink-3">Recebido no mês</span>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-label="Recebido do total do mês"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(parte * 100)}
      >
        <div
          className="h-full rounded-full bg-ok"
          style={{
            width: `${(girando ? parte : 0) * 100}%`,
            transitionProperty: "width",
            transitionDuration: girando ? `${duracaoDoGiro(texto)}ms` : "0ms",
            transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)",
          }}
        />
      </div>
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="font-display text-[30px] leading-tight font-extrabold text-ok tabular-nums">
          <Odometro texto={texto} aoGirar={() => setGirando(true)} />
        </span>
        <span className="text-[17px] font-bold text-ink-3 tabular-nums">/ {centavosParaReais(total).replace(/^R\$\s?/, "")}</span>
      </p>
    </div>
  );
}
