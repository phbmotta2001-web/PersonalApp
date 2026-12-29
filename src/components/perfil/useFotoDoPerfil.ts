"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmar } from "@/components/Confirmacao";
import type { Resposta } from "@/data/conta";
import { apagarFotoDeProfessor, guardarFotoDeProfessor } from "@/data/perfil-professor";
import { reduzirFoto } from "@/lib/reduzir-foto";

/** Pôr e apagar fotos do próprio perfil (salva na hora). */
export function useFotoDoPerfil() {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const agir = (fazer: () => Promise<Resposta>) =>
    iniciar(async () => {
      setErro(null);
      try {
        const r = await fazer();
        if (!r.ok) return setErro(r.erro);
        router.refresh();
      } catch {
        setErro("Não deu certo com essa foto. Confira sua internet ou tente outra.");
      }
    });
  return {
    erro,
    ocupado,
    enviar: (e: React.ChangeEvent<HTMLInputElement>, principal: boolean) => {
      const arquivo = e.target.files?.[0];
      e.target.value = "";
      if (arquivo) agir(async () => guardarFotoDeProfessor(await reduzirFoto(arquivo), principal));
    },
    apagar: async (id: string) => {
      if (await confirmar("Apagar esta foto?", { botao: "Apagar", perigo: true })) agir(() => apagarFotoDeProfessor(id));
    },
  };
}
