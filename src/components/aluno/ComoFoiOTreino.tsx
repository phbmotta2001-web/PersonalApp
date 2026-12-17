"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { responderComoFoi, type Sensacao } from "@/data/treino";
import { Icone } from "../Icone";

const OPCOES: { v: Sensacao; r: string }[] = [
  { v: "leve", r: "Leve" },
  { v: "ok", r: "Na medida" },
  { v: "pesado", r: "Pesado" },
];

/**
 * Decisão 155: "Como foi o treino?" — leve, na medida ou pesado, e dor ou desconforto (opcional).
 * Dor vai para o "Precisa de você" do personal, com notificação.
 */
export function ComoFoiOTreino({ alvo, claro = false, titulo = "Como foi o treino?" }: { alvo: { aula?: string; sessao?: string }; claro?: boolean; titulo?: string }) {
  const router = useRouter();
  const [sensacao, setSensacao] = useState<Sensacao | null>(null);
  const [dor, setDor] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [pendente, enviar] = useTransition();
  const caixa = claro ? "border border-line bg-surface" : "bg-on-deep/12";
  if (enviado)
    return (
      <p className={`flex items-center gap-2 rounded-[20px] p-4 text-[15px] font-bold ${caixa}`}>
        <Icone nome="certo" className="size-5" /> Obrigado! Seu personal vai ver.
      </p>
    );
  return (
    <div className={`flex flex-col gap-2 rounded-[20px] p-4 ${caixa}`}>
      <p className="text-[17px] font-extrabold">{titulo}</p>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Como foi">
        {OPCOES.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={sensacao === o.v}
            onClick={() => setSensacao(o.v)}
            className={`min-h-12 rounded-full text-[15px] font-bold ${
              sensacao === o.v ? (claro ? "bg-brand text-brand-ink" : "bg-on-deep text-deep") : claro ? "border border-line" : "border border-on-deep/30"
            }`}
          >
            {o.r}
          </button>
        ))}
      </div>
      <textarea
        rows={2}
        maxLength={300}
        value={dor}
        onChange={(e) => setDor(e.target.value)}
        aria-label="Dor ou desconforto (opcional)"
        placeholder="Sentiu alguma dor ou desconforto? (opcional)"
        className="rounded-[16px] bg-surface px-3 py-2 text-[15px] text-ink ring-1 ring-line outline-none"
      />
      {erro && <p className="text-[13px] font-semibold">{erro}</p>}
      <button
        type="button"
        disabled={pendente || !sensacao}
        onClick={() =>
          enviar(async () => {
            if (!sensacao) return;
            setErro(null);
            const r = await responderComoFoi(alvo, sensacao, dor);
            if (!r.ok) return setErro(r.erro);
            setEnviado(true);
            router.refresh();
          })
        }
        className={`min-h-12 rounded-full text-[15px] font-bold disabled:opacity-50 ${claro ? "bg-brand text-brand-ink" : "bg-on-deep text-deep"}`}
      >
        {pendente ? "Enviando…" : "Enviar"}
      </button>
    </div>
  );
}
