"use client";

import { useEffect, useState } from "react";
import { tempoDeTreino } from "@/lib/treino";

/**
 * Decisão 150: cronômetro do treino, contando desde que ele começou (em qualquer "Iniciar treino":
 * do aluno, do personal ou da aula em andamento). Com "ate", mostra o tempo parado.
 */
export function Cronometro({ desde, ate, claro = false }: { desde: string; ate?: string | null; claro?: boolean }) {
  const inicio = Date.parse(desde);
  const fim = ate ? Date.parse(ate) : null;
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    if (fim != null) return;
    const passo = () => setAgora(Date.now());
    const primeiro = window.setTimeout(passo, 0);
    const t = window.setInterval(passo, 1000);
    return () => {
      window.clearTimeout(primeiro);
      window.clearInterval(t);
    };
  }, [fim]);
  const ms = fim != null ? fim - inicio : agora == null ? null : agora - inicio;
  return (
    <div
      className={`flex items-center gap-3 rounded-[20px] px-4 py-3 ${claro ? "bg-surface-2 text-ink" : "bg-on-deep/12"}`}
      role="timer"
      aria-label="Tempo de treino"
    >
      <span className={`text-[15px] font-bold ${claro ? "text-ink-3" : "text-on-deep-2"}`}>Tempo de treino</span>
      <span className="ml-auto font-display text-[32px] leading-none font-extrabold tabular-nums">{ms == null ? "–:––" : tempoDeTreino(ms)}</span>
    </div>
  );
}
