import { LETRAS } from "@/components/letras";

/** Decisão 183: a aula aberta pela coordenação com o mesmo visual das outras telas do estúdio. */
export default function LayoutDaAula({ children }: { children: React.ReactNode }) {
  return <div className={`area-nova ${LETRAS} flex flex-1 flex-col`}>{children}</div>;
}
