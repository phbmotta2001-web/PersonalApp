import { Barlow, Barlow_Condensed } from "next/font/google";

// Decisões 179 e 181: as letras e as cores das telas do aluno (.area-aluno, no globals.css).
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const condensada = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: "800" });

export function AreaDoAluno({ children }: { children: React.ReactNode }) {
  return <div className={`area-aluno ${barlow.variable} ${condensada.variable}`}>{children}</div>;
}
