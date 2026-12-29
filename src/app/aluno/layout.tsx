import { Barlow, Barlow_Condensed } from "next/font/google";
import { BarraDoAluno } from "@/components/aluno/BarraDoAluno";

// Decisão 179: as letras do Início novo do aluno (as outras telas seguem com a Nunito).
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const condensada = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: "800" });

// Área do aluno: as telas daqui usam o azul-marinho no lugar do verde da marca (decisão 111).
// Decisão 147: a barra de baixo fica aqui (não recarrega entre as abas, a pílula desliza sem piscar).
export default function LayoutDoAluno({ children }: LayoutProps<"/aluno">) {
  return (
    <div className={`area-aluno ${barlow.variable} ${condensada.variable}`}>
      {children}
      <BarraDoAluno />
    </div>
  );
}
