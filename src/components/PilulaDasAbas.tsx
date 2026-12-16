"use client";

import { useLayoutEffect, useRef } from "react";

// Decisão 147: a pílula que desliza até a aba tocada (barras de baixo). Cada tela desenha a
// própria barra, então a posição anterior fica guardada aqui (só no celular, nunca no servidor)
// e a pílula nova começa onde a outra parou, deslizando até a aba atual.
const ultima: Record<string, number> = {};

export function PilulaDasAbas({ indice, total, chave, cor = "brand" }: { indice: number; total: number; chave: string; cor?: "brand" | "clara" }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || indice < 0) return;
    const de = ultima[chave];
    ultima[chave] = indice;
    if (de === undefined || de === indice) return;
    el.style.transition = "none";
    el.style.transform = `translateX(${de * 100}%)`;
    void el.getBoundingClientRect();
    el.style.transition = "";
    el.style.transform = `translateX(${indice * 100}%)`;
  }, [indice, chave]);
  if (indice < 0) return null;
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`pilula-aba ${cor === "clara" ? "pilula-aba-clara" : ""}`}
      style={{ width: `${100 / total}%`, transform: `translateX(${indice * 100}%)` }}
    >
      <span />
    </span>
  );
}
