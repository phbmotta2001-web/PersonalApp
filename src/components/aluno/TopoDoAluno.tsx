import { BotaoVoltar } from "../BotaoVoltar";

/** Decisão 181: a faixa limão com o nome da tela, de ponta a ponta. `voltar`: endereço reserva da seta (telas de dentro). */
export function TopoDoAluno({ titulo, voltar }: { titulo: string; voltar?: string }) {
  return (
    <header className={`topo-aluno relative flex items-center gap-1 ${voltar ? "min-h-20 py-3 pr-[18px] pl-2" : "px-[18px] pt-7 pb-4 lg:px-8"}`}>
      <svg viewBox="500 525 360 355" aria-hidden="true" className="absolute top-1 right-0 w-36 fill-[#b3dc50]">
        <circle cx="680" cy="555" r="26" />
        <path d="M503 800L575 680A105 105 0 0 1 785 680L857 800Z" />
        <circle cx="680" cy="845" r="32" />
      </svg>
      {voltar && <BotaoVoltar reserva={voltar} className="relative" />}
      <h1 className={`letra relative min-w-0 leading-[0.95] break-words ${voltar ? "text-[34px]" : "text-[60px]"}`}>{titulo}</h1>
    </header>
  );
}
