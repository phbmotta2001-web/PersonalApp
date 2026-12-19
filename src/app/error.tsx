"use client";

import Link from "next/link";
import { useEffect } from "react";

// Quando algo falha (internet caiu no meio de um salvamento, por exemplo), mostra uma tela em
// português com o caminho de volta, no lugar da tela de erro padrão.
export default function TelaDeErro({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // Código curto do erro (o mesmo que aparece no registro do servidor), para achar a falha pelo print.
  const codigo = (error as { digest?: string } | null)?.digest;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <p className="font-display text-[24px] leading-tight font-extrabold">Algo não deu certo</p>
      <p className="text-[15px] text-ink-2">Confira sua internet e tente de novo. Se acabou de salvar algo, confira se ficou salvo.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="min-h-12 w-full rounded-full bg-brand text-[15px] font-bold text-brand-ink"
      >
        Tentar de novo
      </button>
      <Link href="/" className="text-[15px] font-semibold text-brand">
        Voltar para o início
      </Link>
      {codigo && <p className="text-[12px] text-ink-3 select-all">Código do erro: {codigo}</p>}
    </div>
  );
}
