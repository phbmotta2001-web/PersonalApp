import { Barlow, Barlow_Condensed } from "next/font/google";

// Decisões 179, 181 e 182: as letras do visual novo (aluno, professor e coordenação).
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const condensada = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: "800" });

export const LETRAS = `${barlow.variable} ${condensada.variable}`;
