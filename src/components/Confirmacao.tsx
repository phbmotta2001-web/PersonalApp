"use client";

import { useEffect, useState } from "react";

// Decisão 138: a confirmação do próprio app (folha que sobe de baixo), no lugar da janela
// cinza do celular. Em qualquer tela: `if (!(await confirmar("Pergunta? Explicação."))) return;`

interface Pedido {
  titulo: string;
  texto: string;
  botao: string;
  perigo: boolean;
  responder: (sim: boolean) => void;
}

let abrir: ((p: Pedido) => void) | null = null;

/**
 * Pergunta e espera a resposta. O texto até o primeiro "?" vira o título; o resto, a explicação.
 * Sem a tela montada (não deve acontecer), cai na janela do navegador.
 */
export function confirmar(pergunta: string, opcoes: { botao?: string; perigo?: boolean } = {}): Promise<boolean> {
  const i = pergunta.indexOf("?");
  const titulo = i >= 0 ? pergunta.slice(0, i + 1) : pergunta;
  const texto = i >= 0 ? pergunta.slice(i + 1).trim() : "";
  if (!abrir) return Promise.resolve(window.confirm(pergunta));
  // Abre fora da ação em andamento: chamada dentro de um startTransition, a folha só apareceria
  // quando a ação terminasse — e a ação espera a resposta (o botão parecia não funcionar).
  return new Promise((responder) =>
    setTimeout(() => {
      if (abrir) abrir({ titulo, texto, botao: opcoes.botao ?? "Confirmar", perigo: opcoes.perigo ?? false, responder });
      else responder(window.confirm(pergunta));
    }, 0),
  );
}

/** Fica no layout: mostra a confirmação pedida por `confirmar`. */
export function ConfirmacaoNaTela() {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  useEffect(() => {
    abrir = setPedido;
    return () => {
      abrir = null;
    };
  }, []);
  useEffect(() => {
    if (!pedido) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && responder(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });
  if (!pedido) return null;
  function responder(sim: boolean) {
    pedido?.responder(sim);
    setPedido(null);
  }
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => responder(false)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={pedido.titulo}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-2 rounded-t-[24px] bg-surface p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-[20px]"
      >
        <h2 className="text-[20px] leading-snug font-extrabold">{pedido.titulo}</h2>
        {pedido.texto && <p className="text-[15px] text-ink-2">{pedido.texto}</p>}
        <button
          type="button"
          autoFocus
          onClick={() => responder(true)}
          className={`mt-2 min-h-12 rounded-[12px] text-[17px] font-bold ${pedido.perigo ? "bg-bad text-white" : "bg-brand text-brand-ink"}`}
        >
          {pedido.botao}
        </button>
        <button type="button" onClick={() => responder(false)} className="min-h-11 text-[15px] font-semibold text-ink-2">
          Voltar
        </button>
      </div>
    </div>
  );
}
