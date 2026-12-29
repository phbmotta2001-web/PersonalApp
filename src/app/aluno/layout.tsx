import { AreaDoAluno } from "@/components/aluno/AreaDoAluno";
import { BarraDoAluno } from "@/components/aluno/BarraDoAluno";

// Área do aluno: limão e verde, letra própria (decisão 181; antes azul-marinho, decisão 111).
// Decisão 147: a barra de baixo fica aqui (não recarrega entre as abas, a pílula desliza sem piscar).
export default function LayoutDoAluno({ children }: LayoutProps<"/aluno">) {
  return (
    <AreaDoAluno>
      {children}
      <BarraDoAluno />
    </AreaDoAluno>
  );
}
