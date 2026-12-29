import { LETRAS } from "../letras";

// Decisões 179 e 181: as letras e as cores das telas do aluno (.area-aluno, no globals.css).
export function AreaDoAluno({ children }: { children: React.ReactNode }) {
  return <div className={`area-aluno ${LETRAS}`}>{children}</div>;
}
