import { AvisoFlutuante } from "./AvisoFlutuante";
// Peças comuns dos formulários (cadastro, entrar, perfil, pedido).

export const ESTILO_CAIXA =
  "min-h-12 w-full rounded-[16px] border border-line bg-surface px-3.5 text-[17px] placeholder:text-ink-3 disabled:bg-surface-2 disabled:text-ink-3";

export const ESTILO_BOTAO_PRINCIPAL =
  "botao-macio flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-brand px-[18px] font-bold text-brand-ink hover:brightness-110 disabled:opacity-60 disabled:hover:brightness-100";

export const ESTILO_BOTAO_SECUNDARIO =
  "botao-macio-claro flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface px-[18px] font-bold hover:border-brand";

export function Campo({
  id,
  rotulo,
  opcional = false,
  ajuda,
  children,
}: {
  id: string;
  rotulo: string;
  opcional?: boolean;
  ajuda?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-[7px]">
      <label htmlFor={id} className="text-[15px] font-bold text-ink-2">
        {rotulo} {opcional && <span className="font-normal text-ink-3">(opcional)</span>}
      </label>
      {children}
      {ajuda && <p className="text-[13px] text-ink-3">{ajuda}</p>}
    </div>
  );
}

/** Mensagem de erro ou de sucesso, lida em voz alta por leitores de tela. */
export function Aviso({ tipo = "erro", fixo = false, children }: { tipo?: "erro" | "ok"; /** Fica na tela (não some). */ fixo?: boolean; children: React.ReactNode }) {
  if (!children) return null;
  // Decisão 138: "deu certo" aparece embaixo e some sozinho; o erro fica na tela.
  if (tipo === "ok" && !fixo) return <AvisoFlutuante key={typeof children === "string" ? children : undefined}>{children}</AvisoFlutuante>;
  return (
    <p
      role={tipo === "erro" ? "alert" : "status"}
      className={`rounded-[16px] px-3.5 py-2.5 text-[15px] ${
        tipo === "erro" ? "bg-bad/10 text-bad" : "bg-ok-soft text-ok"
      }`}
    >
      {children}
    </p>
  );
}

export function Carregando() {
  // Decisão 147: só aparece se a tela demorar (sem piscar o texto a cada troca de aba).
  return <p className="carregando-calmo px-[18px] py-6 text-[15px] text-ink-3">Carregando…</p>;
}

export function Cabecalho({ titulo, children }: { titulo: string; children?: React.ReactNode }) {
  return (
    <header className="cabecalho flex items-center gap-2.5 pt-3.5 pr-3.5 pb-2 pl-2">
      {children}
      <h1 className="text-[20px] font-semibold">{titulo}</h1>
    </header>
  );
}
