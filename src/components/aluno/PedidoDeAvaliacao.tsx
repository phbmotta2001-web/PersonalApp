"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { marcarAvaliacaoEnviada } from "@/data/avaliacoes";
import { Icone } from "../Icone";

/**
 * Decisão 143: o pedido de avaliação do personal no "Precisa de você" do aluno, com o que ele
 * pediu. Sai quando o aluno registra a avaliação no app ou marca "Já enviei".
 */
export function PedidoDeAvaliacaoNoInicio({ vinculoId, personal, texto }: { vinculoId: string; personal: string; texto: string | null }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <div className="flex flex-col gap-3 rounded-[20px] border-2 border-gold bg-gold-soft p-4">
      <div className="flex items-start gap-3">
        <Icone nome="estrela" className="mt-0.5 size-5 shrink-0 text-gold" />
        <p className="min-w-0 flex-1 text-[15px]">
          <strong className="text-gold">{personal} pediu sua avaliação física</strong>
          <span className="block whitespace-pre-line text-ink-2">{texto ?? "Registre seu peso e suas medidas"}</span>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link href={`/aluno/personal/${vinculoId}`} className="flex min-h-11 items-center justify-center rounded-[12px] bg-brand text-[15px] font-bold text-brand-ink">
          Registrar no app
        </Link>
        <BotaoJaEnviei vinculoId={vinculoId} ocupado={ocupado} iniciar={iniciar} setErro={setErro} depois={() => router.refresh()} />
      </div>
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}

/** "Já enviei": o pedido sai do aluno e o personal é avisado. */
export function JaEnviei({ vinculoId }: { vinculoId: string }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <BotaoJaEnviei vinculoId={vinculoId} ocupado={ocupado} iniciar={iniciar} setErro={setErro} depois={() => router.refresh()} />
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}

function BotaoJaEnviei({
  vinculoId,
  ocupado,
  iniciar,
  setErro,
  depois,
}: {
  vinculoId: string;
  ocupado: boolean;
  iniciar: (f: () => Promise<void>) => void;
  setErro: (e: string | null) => void;
  depois: () => void;
}) {
  return (
    <button
      type="button"
      disabled={ocupado}
      onClick={() =>
        iniciar(async () => {
          setErro(null);
          const r = await marcarAvaliacaoEnviada(vinculoId);
          if (!r.ok) return setErro(r.erro);
          depois();
        })
      }
      className="min-h-11 rounded-[12px] border border-line bg-surface px-3 text-[15px] font-bold text-ink disabled:opacity-60"
    >
      {ocupado ? "Marcando…" : "Já enviei"}
    </button>
  );
}
