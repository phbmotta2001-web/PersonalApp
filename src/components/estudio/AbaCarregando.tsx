"use client";

import { useLinkStatus } from "next/link";

/** Decisão 182: a aba tocada acende na hora, enquanto a tela dela não chega. Fica dentro do <Link>. */
export function AbaCarregando() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`aba-carregando ${pending ? "indo" : ""}`} />;
}
