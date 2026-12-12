"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmarGanhoDoEstudio } from "@/data/ganhos";
import { centavosParaReais, reaisParaCentavos } from "@/lib/matricula";

/**
 * Decisão 145: o professor confirma o que recebeu do estúdio no mês. Abre com a previsão;
 * dá para mudar o valor antes de confirmar. Já confirmado: "Desfazer".
 */
export function ConfirmarGanhoDoEstudio({ estudioId, mes, previsao, pago }: { estudioId: string; mes: string; previsao: number; pago: boolean }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState(previsao > 0 ? centavosParaReais(previsao).replace("R$", "").trim() : "");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const fazer = (centavos: number | null) =>
    iniciar(async () => {
      setErro(null);
      const r = await confirmarGanhoDoEstudio(estudioId, mes, centavos);
      if (!r.ok) return setErro(r.erro);
      setAberto(false);
      router.refresh();
    });

  if (pago)
    return (
      <button type="button" disabled={ocupado} onClick={() => fazer(null)} className="text-[13px] font-semibold text-ink-3 underline">
        {ocupado ? "Desfazendo…" : "Desfazer"}
      </button>
    );
  if (!aberto)
    return (
      <button type="button" onClick={() => setAberto(true)} className="min-h-9 rounded-full border border-brand px-3 text-[13px] font-bold text-brand">
        Recebi
      </button>
    );
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label className="flex flex-1 items-center gap-1.5 rounded-[16px] border border-line bg-surface px-3 text-[15px] focus-within:border-brand">
          <span className="text-ink-3">R$</span>
          <input
            inputMode="decimal"
            autoFocus
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-label="Valor recebido"
            className="min-h-11 w-full bg-transparent font-bold tabular-nums outline-none"
          />
        </label>
        <button
          type="button"
          disabled={ocupado}
          onClick={() => {
            const c = reaisParaCentavos(valor);
            if (c == null || Number.isNaN(c)) return setErro("Escreva o valor, como 1.250,00.");
            fazer(c);
          }}
          className="min-h-11 rounded-full bg-brand px-4 text-[15px] font-bold text-brand-ink disabled:opacity-60"
        >
          {ocupado ? "Salvando…" : "Confirmar"}
        </button>
        <button type="button" onClick={() => setAberto(false)} className="min-h-11 px-1 text-[15px] font-semibold text-ink-3">
          Voltar
        </button>
      </div>
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}
