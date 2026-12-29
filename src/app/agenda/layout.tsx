import { BarraDoPersonal } from "@/components/agenda/BarraDoPersonal";
import { TrilhoDoPersonal } from "@/components/agenda/TrilhoDoPersonal";
import { LETRAS } from "@/components/letras";

// Área do personal (visual da decisão 182: .area-nova, no globals.css): no computador, o trilho de abas à esquerda e o conteúdo ao lado.
export default function LayoutDaAgenda({ children }: LayoutProps<"/agenda">) {
  return (
    <div className={`area-nova ${LETRAS} lg:pl-[88px]`}>
      <TrilhoDoPersonal />
      {children}
      {/* Decisão 147: a barra de baixo fica aqui (não recarrega entre as abas, a pílula desliza sem piscar). */}
      <BarraDoPersonal />
    </div>
  );
}
