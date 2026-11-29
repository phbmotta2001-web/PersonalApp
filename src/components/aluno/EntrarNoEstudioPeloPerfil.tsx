"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { aceitarConviteDoAluno, entrarPeloLinkDeAlunos } from "@/data/aluno-estudio";
import { ESTILO_BOTAO_PRINCIPAL } from "../Formulario";

/**
 * Decisão 127: cadastro e convite do estúdio numa coisa só. Com o perfil completo, este botão já
 * liga a conta ao estúdio (sem voltar ao convite). Se der erro, leva ao convite, que explica.
 */
export function EntrarNoEstudioPeloPerfil({ voltar, codigo, geral }: { voltar: string; codigo: string; geral: boolean }) {
  const router = useRouter();
  const [erro, setErro] = useState(false);
  const [ocupado, iniciar] = useTransition();
  return (
    <button
      type="button"
      disabled={ocupado}
      onClick={() =>
        iniciar(async () => {
          const r = await (geral ? entrarPeloLinkDeAlunos : aceitarConviteDoAluno)(codigo);
          if (!r.ok) {
            setErro(true);
            return router.push(voltar);
          }
          router.replace(`/aluno/estudio/${r.estudio}`);
          router.refresh();
        })
      }
      className={ESTILO_BOTAO_PRINCIPAL}
    >
      {ocupado ? "Entrando…" : erro ? "Abrindo o convite…" : "Perfil completo: entrar no estúdio"}
    </button>
  );
}
