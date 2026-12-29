"use client";

import { useEffect, useState } from "react";
import { LETRAS } from "./letras";

// Decisão 138: a confirmação do próprio app (folha que sobe de baixo), no lugar da janela
// cinza do celular. Em qualquer tela: `if (!(await confirmar("Pergunta? Explicação."))) return;`

interface Pedido {
  titulo: string;
  texto: string;
  botao: string;
  perigo: boolean;
  /** Decisão 151: segunda opção (pergunta com duas respostas). */
  outro?: string;
  responder: (sim: boolean | "outro") => void;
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
      if (abrir) abrir({ titulo, texto, botao: opcoes.botao ?? "Confirmar", perigo: opcoes.perigo ?? false, responder: (r) => responder(r === true) });
      else responder(window.confirm(pergunta));
    }, 0),
  );
}

/**
 * Decisão 151: pergunta com duas respostas. Devolve 0 (primeira), 1 (segunda) ou null (voltou).
 */
export function escolher(titulo: string, texto: string, opcoes: [string, string]): Promise<0 | 1 | null> {
  if (!abrir) return Promise.resolve(window.confirm(`${titulo}\n\nOK: ${opcoes[0]}\nCancelar: ${opcoes[1]}`) ? 0 : 1);
  return new Promise((resolver) =>
    setTimeout(() => {
      if (!abrir) return resolver(null);
      abrir({ titulo, texto, botao: opcoes[0], outro: opcoes[1], perigo: false, responder: (r) => resolver(r === "outro" ? 1 : r ? 0 : null) });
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
  function responder(sim: boolean | "outro") {
    pedido?.responder(sim);
    setPedido(null);
  }
  return (
    <div className={`folha-de-confirmacao ${LETRAS} fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center`} onClick={() => responder(false)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={pedido.titulo}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-2 rounded-t-[24px] bg-surface p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-[24px]"
      >
        <h2 className="text-[20px] leading-snug font-extrabold">{pedido.titulo}</h2>
        {pedido.texto && <p className="text-[15px] text-ink-2">{pedido.texto}</p>}
        <button
          type="button"
          autoFocus
          onClick={() => responder(true)}
          className={`mt-2 min-h-12 rounded-full text-[17px] font-bold ${pedido.perigo ? "bg-bad text-white" : "bg-brand text-brand-ink"}`}
        >
          {pedido.botao}
        </button>
        {pedido.outro && (
          <button type="button" onClick={() => responder("outro")} className="min-h-12 rounded-full border border-line text-[17px] font-bold">
            {pedido.outro}
          </button>
        )}
        <button type="button" onClick={() => responder(false)} className="min-h-11 text-[15px] font-semibold text-ink-2">
          Voltar
        </button>
      </div>
    </div>
  );
}
