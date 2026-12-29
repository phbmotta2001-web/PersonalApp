"use client";

import { Avatar, corPorId } from "@/components/Avatar";
import { Icone } from "@/components/Icone";
import { useFotoDoPerfil } from "./useFotoDoPerfil";

/** A foto do próprio perfil: tocar troca. */
export function FotoDoDono({ nome, id, foto }: { nome: string; id: string; foto: string | null }) {
  const { erro, ocupado, enviar } = useFotoDoPerfil();
  return (
    <div className="flex flex-col gap-1">
      <label className={`relative w-fit cursor-pointer rounded-full focus-within:ring-2 focus-within:ring-brand ${ocupado ? "animate-pulse" : ""}`}>
        <Avatar nome={nome} cor={corPorId(id)} tamanho="enorme" foto={foto} />
        <span className="absolute right-1 bottom-1 grid size-10 place-items-center rounded-full border-2 border-app bg-brand text-brand-ink">
          <Icone nome="camera" className="size-5" />
        </span>
        <input type="file" accept="image/*" disabled={ocupado} onChange={(e) => enviar(e, true)} className="sr-only" aria-label={foto ? "Trocar a foto de perfil" : "Pôr foto de perfil"} />
      </label>
      {erro && (
        <p role="alert" className="text-[13px] font-semibold text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}
