"use client";

import { useEffect, useState } from "react";

/**
 * Decisão 138: o aviso de que deu certo aparece embaixo, por cima da tela, e some sozinho
 * (mais tempo para textos longos). Tocar fecha.
 */
export function AvisoFlutuante({ children }: { children: React.ReactNode }) {
  const [visivel, setVisivel] = useState(true);
  const tamanho = typeof children === "string" ? children.length : 60;
  useEffect(() => {
    const t = setTimeout(() => setVisivel(false), Math.max(3500, tamanho * 70));
    return () => clearTimeout(t);
  }, [tamanho]);
  if (!visivel) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-[55] flex justify-center px-4 lg:bottom-6">
      <button
        type="button"
        role="status"
        onClick={() => setVisivel(false)}
        className="aviso-flutuante pointer-events-auto flex max-w-md items-start gap-2.5 rounded-[12px] bg-ink px-4 py-3 text-left text-[15px] font-semibold text-app shadow-lg"
      >
        <span aria-hidden="true" className="mt-px text-ok">
          ✓
        </span>
        <span>{children}</span>
      </button>
    </div>
  );
}
