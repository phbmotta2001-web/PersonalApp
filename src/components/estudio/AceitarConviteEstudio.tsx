"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { aceitarConviteEstudio, aceitarConviteEstudioPeloFormulario } from "@/data/estudio";
import { Aviso, ESTILO_BOTAO_PRINCIPAL } from "../Formulario";

export function AceitarConviteEstudio({ codigo }: { codigo: string }) {
  const router = useRouter();
  // Decisão 146: tocado antes de o app carregar (ou num navegador antigo), vai direto ao servidor.
  const [erroSemJs, acaoSemJs] = useActionState(aceitarConviteEstudioPeloFormulario, null);
  const [erro, setErro] = useState<string | null>(erroSemJs);
  const [ocupado, iniciar] = useTransition();
  return (
    <form
      action={acaoSemJs}
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await aceitarConviteEstudio(codigo);
          if (!r.ok) return setErro(r.erro);
          router.replace(`/agenda/estudio/${r.id}`);
          router.refresh();
        });
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="codigo" value={codigo} />
      <Aviso>{erro}</Aviso>
      <button type="submit" disabled={ocupado} className={ESTILO_BOTAO_PRINCIPAL}>
        {ocupado ? "Entrando…" : "Entrar na equipe"}
      </button>
    </form>
  );
}
