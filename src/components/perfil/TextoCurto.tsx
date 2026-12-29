"use client";

import { useState } from "react";

/** Texto do perfil: mostra o começo e um "mais" quando é comprido. */
export function TextoCurto({ texto }: { texto: string }) {
  const [inteiro, setInteiro] = useState(false);
  const comprido = texto.length > 180 || texto.split("\n").length > 4;
  return (
    <div className="text-[17px] leading-snug">
      <p className={`break-words whitespace-pre-line ${comprido && !inteiro ? "line-clamp-4" : ""}`}>{texto}</p>
      {comprido && !inteiro && (
        <button type="button" onClick={() => setInteiro(true)} className="min-h-9 text-[15px] font-bold text-ink-3">
          mais
        </button>
      )}
    </div>
  );
}
