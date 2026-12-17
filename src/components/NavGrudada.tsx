"use client";

import { useRef, type ComponentProps } from "react";
import { useGrudarNoFundo } from "./useGrudarNoFundo";

/** Decisão 154: a barra de baixo (nav), sempre no fundo da parte visível da tela. */
export function NavGrudada(props: ComponentProps<"nav">) {
  const ref = useRef<HTMLElement>(null);
  useGrudarNoFundo(ref);
  return <nav ref={ref} {...props} />;
}
