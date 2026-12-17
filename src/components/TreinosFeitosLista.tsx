"use client";

import { useState } from "react";
import type { TreinoFeito } from "@/data/treino";
import { curtoDoDia, dataCurta, diaDaSemana, emBrasilia, somarDias } from "@/lib/expediente";

export const ROTULO_SENSACAO = { leve: "Leve", ok: "Na medida", pesado: "Pesado" } as const;

/** "58 min" / "1h 12" */
export function duracaoCurta(min: number): string {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}`;
}

function quando(iso: string, hoje: string): string {
  const d = emBrasilia(iso).data;
  if (d === hoje) return "Hoje";
  if (d === somarDias(hoje, -1)) return "Ontem";
  return `${curtoDoDia(diaDaSemana(d))}, ${dataCurta(d)}`;
}

/**
 * Decisão 155: treinos feitos (aulas e treinos feitos sozinho), com tempo, exercícios e como foi.
 * Aluno e personal veem a mesma lista. Começa com 5 e tem "Ver mais".
 */
export function TreinosFeitosLista({
  itens,
  hoje,
  quem,
  titulo,
}: {
  itens: (TreinoFeito & { personal?: string })[];
  hoje: string;
  /** Aluno: "Aula com Pedro". Personal: "Aula". */
  quem: "aluno" | "personal";
  titulo?: string;
}) {
  const [todos, setTodos] = useState(false);
  if (itens.length === 0) return null;
  const visiveis = todos ? itens : itens.slice(0, 5);
  return (
    <section className="flex flex-col rounded-[24px] border border-line bg-surface px-4 py-1" aria-label={titulo ?? "Treinos feitos"}>
      {titulo && <h3 className="pt-2 pb-1 text-[17px] font-semibold">{titulo}</h3>}
      <ul className="flex flex-col divide-y divide-line">
        {visiveis.map((t) => (
          <li key={t.id} className="flex flex-col gap-0.5 py-3">
            <div className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold">
                {[t.nome, t.foco].filter(Boolean).join(" · ") || "Treino"}
              </span>
              <span className="shrink-0 text-[15px] font-bold tabular-nums">{duracaoCurta(t.minutos)}</span>
            </div>
            <span className="text-[13px] text-ink-3">
              {[
                quando(t.quando, hoje),
                t.tipo === "aula" ? (quem === "aluno" && t.personal ? `Aula com ${t.personal}` : "Aula") : "Sozinho",
                t.feitos > 0 ? `${t.feitos}${t.total > 0 ? ` de ${t.total}` : ""} ${t.feitos === 1 && !t.total ? "exercício" : "exercícios"}` : null,
                t.sensacao ? ROTULO_SENSACAO[t.sensacao] : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {t.dor && <span className="text-[13px] font-semibold text-bad">“{t.dor}”</span>}
          </li>
        ))}
      </ul>
      {itens.length > 5 && (
        <button type="button" onClick={() => setTodos(!todos)} className="min-h-11 border-t border-line text-[15px] font-bold text-brand">
          {todos ? "Ver menos" : "Ver mais"}
        </button>
      )}
    </section>
  );
}
