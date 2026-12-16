import { BarraDoAluno } from "@/components/aluno/BarraDoAluno";

// Área do aluno: as telas daqui usam o azul-marinho no lugar do verde da marca (decisão 111).
// Decisão 147: a barra de baixo fica aqui (não recarrega entre as abas, a pílula desliza sem piscar).
export default function LayoutDoAluno({ children }: LayoutProps<"/aluno">) {
  return (
    <div className="area-aluno">
      {children}
      <BarraDoAluno />
    </div>
  );
}
