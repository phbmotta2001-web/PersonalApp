"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarTreino } from "@/data/treino";

/** Decisão 136: cria o próximo treino (Treino A, B…) e abre para montar. */
export function NovoTreino({ vinculoId, base, vazio }: { vinculoId: string; base: string; /** Decisão 183: um treino criado e ainda sem nada: abre ele, em vez de criar outro. */ vazio?: number }) {
  const router = useRouter();
  const [pendente, criar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() =>
          criar(async () => {
            if (vazio != null) return router.push(`${base}/${vazio}`);
            const r = await criarTreino(vinculoId, "", []);
            if (!r.ok || r.treino == null) return setErro(r.ok ? "Não foi possível criar o treino." : r.erro);
            router.push(`${base}/${r.treino}`);
          })
        }
        className="min-h-11 rounded-full border border-dashed border-brand text-[15px] font-bold text-brand disabled:opacity-60"
      >
        {pendente ? "Criando…" : "+ Novo treino"}
      </button>
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}
