"use client";

import { useEffect, type RefObject } from "react";

/**
 * Decisão 154: no iPhone, depois que o teclado fecha (ex.: carga e repetições no treino), a parte
 * visível da tela e a "tela de referência" das barras fixas ficam desencontradas, e a barra de
 * baixo flutua no meio. Aqui a barra acompanha o fundo da parte visível da tela o tempo todo.
 */
export function useGrudarNoFundo(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let quadro = 0;
    const ajustar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        // Com zoom de pinça, deixa como está (a barra volta ao normal ao tirar o zoom).
        const diferenca = vv.scale > 1.01 ? 0 : Math.round(vv.offsetTop + vv.height - window.innerHeight);
        el.style.transform = `translate3d(0, ${diferenca}px, 0)`;
      });
    };
    ajustar();
    vv.addEventListener("resize", ajustar);
    vv.addEventListener("scroll", ajustar);
    window.addEventListener("scroll", ajustar, { passive: true });
    window.addEventListener("resize", ajustar);
    window.addEventListener("focusout", ajustar);
    return () => {
      cancelAnimationFrame(quadro);
      vv.removeEventListener("resize", ajustar);
      vv.removeEventListener("scroll", ajustar);
      window.removeEventListener("scroll", ajustar);
      window.removeEventListener("resize", ajustar);
      window.removeEventListener("focusout", ajustar);
    };
  }, [ref]);
}
