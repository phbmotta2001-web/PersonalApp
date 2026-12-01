"use client";

import { useState } from "react";
import { sugestoesDeNome } from "@/lib/treino";

/**
 * Decisão 130: o nome do exercício continua livre; ao digitar, aparecem os nomes que o personal
 * já usa nas fichas. Tocar num deles escreve o nome igual (é o nome que liga os dias).
 */
export function NomeDoExercicio({
  rotulo,
  valor,
  nomes,
  aoMudar,
  className,
}: {
  rotulo: string;
  valor: string;
  nomes: string[];
  aoMudar: (nome: string) => void;
  className: string;
}) {
  const [aberto, setAberto] = useState(false);
  const sugestoes = aberto ? sugestoesDeNome(valor, nomes) : [];
  return (
    <div
      className="relative min-w-0 flex-1"
      onBlur={(e) => {
        // Passar com o teclado para uma sugestão não fecha a lista.
        if (!e.currentTarget.contains(e.relatedTarget)) setAberto(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setAberto(false);
      }}
    >
      <input
        aria-label={rotulo}
        value={valor}
        maxLength={80}
        autoComplete="off"
        onChange={(e) => {
          setAberto(true);
          aoMudar(e.target.value);
        }}
        placeholder="Ex.: supino reto"
        className={`${className} w-full`}
      />
      {sugestoes.length > 0 && (
        <ul
          aria-label="Nomes que você já usa"
          className="absolute inset-x-0 top-full z-20 mt-1 flex flex-col overflow-hidden rounded-[12px] border border-line bg-surface shadow-lg"
        >
          {sugestoes.map((nome) => (
            <li key={nome} className="border-b border-line last:border-b-0">
              <button
                type="button"
                // Sem isto, o campo perde o foco e a lista some antes do toque.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  aoMudar(nome);
                  setAberto(false);
                }}
                className="min-h-11 w-full px-3 py-2 text-left text-[15px] font-semibold break-words hover:bg-surface-2"
              >
                {nome}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
