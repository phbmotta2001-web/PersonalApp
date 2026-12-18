"use client";

import { useEffect, useRef, useState } from "react";

/** A abertura do app ainda cobre a tela? */
function aberturaCobrindo(): boolean {
  const el = document.querySelector(".abertura");
  if (!el) return false;
  const s = getComputedStyle(el);
  return s.display !== "none" && s.visibility !== "hidden" && s.opacity !== "0";
}

/**
 * Decisão 157: número que gira como um odômetro (cada algarismo roda até o valor).
 * Decisão 158: só começa quando o número está de fato na tela (depois da abertura do app e com
 * o cartão visível) e gira a partir do zero toda vez que a tela abre. Antes de começar, o
 * número fica invisível (nada de "R$ 0,00" piscando). Se o valor muda com a tela aberta
 * (ex.: entrou um pagamento), gira do valor anterior para o novo.
 */
export function Odometro({ texto }: { texto: string }) {
  const caixa = useRef<HTMLSpanElement>(null);
  // espera: invisível, no zero · parado: visível no valor de partida · gira: rodando até o valor.
  const [fase, setFase] = useState<"espera" | "parado" | "gira">("espera");
  const [de, setDe] = useState("");
  const anterior = useRef<string | null>(null);
  const comecou = useRef(false);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    let cancelado = false;
    let quadro = 0;
    let relogio: ReturnType<typeof setTimeout> | undefined;
    let observador: IntersectionObserver | undefined;

    const girar = (partida: string) => {
      comecou.current = true;
      setDe(partida);
      setFase("parado");
      // Dois quadros: o navegador desenha a partida e só então gira.
      quadro = requestAnimationFrame(() => {
        quadro = requestAnimationFrame(() => {
          if (!cancelado) setFase("gira");
        });
      });
    };

    // O valor mudou com a tela aberta: gira do anterior para o novo.
    if (anterior.current !== null) {
      const partida = anterior.current;
      anterior.current = texto;
      if (partida !== texto) girar(partida);
      return () => {
        cancelado = true;
        cancelAnimationFrame(quadro);
      };
    }
    anterior.current = texto;

    let visivel = false;
    const tentar = () => {
      if (cancelado) return;
      if (!visivel || aberturaCobrindo() || document.visibilityState !== "visible") {
        relogio = setTimeout(tentar, 150);
        return;
      }
      observador?.disconnect();
      // Uma pausa curta para a tela assentar antes de girar.
      relogio = setTimeout(() => !cancelado && girar(""), 250);
    };
    if (typeof IntersectionObserver === "undefined") {
      visivel = true;
    } else {
      observador = new IntersectionObserver((e) => {
        visivel = e.some((x) => x.isIntersecting);
      });
      observador.observe(el);
    }
    // Segurança: se algo não responder, mostra o valor em até 8 segundos.
    const limite = setTimeout(() => {
      if (!cancelado) {
        visivel = true;
        observador?.disconnect();
      }
    }, 8000);
    relogio = setTimeout(tentar, 50);
    return () => {
      cancelado = true;
      // Ainda não girou (ex.: a tela saiu antes): na próxima vez começa do zero.
      if (!comecou.current) anterior.current = null;
      clearTimeout(relogio);
      clearTimeout(limite);
      cancelAnimationFrame(quadro);
      observador?.disconnect();
    };
  }, [texto]);

  // Algarismos de partida, alinhados pela direita com os de agora.
  const partida = de.replace(/\D/g, "");
  const total = texto.replace(/\D/g, "").length;
  let n = 0;

  return (
    <span
      ref={caixa}
      aria-label={texto}
      role="text"
      className={`inline-flex whitespace-nowrap transition-opacity duration-300 ${fase === "espera" ? "opacity-0" : "opacity-100"}`}
    >
      {[...texto].map((c, i) => {
        if (!/\d/.test(c)) {
          return (
            <span key={i} aria-hidden="true" className="inline-block h-[1.2em] leading-[1.2em] whitespace-pre">
              {c}
            </span>
          );
        }
        const pos = n++;
        const deTras = total - 1 - pos;
        const d = fase === "gira" ? Number(c) : Number(partida[partida.length - 1 - deTras] ?? 0);
        return (
          <span key={i} aria-hidden="true" className="inline-block h-[1.2em] overflow-hidden leading-[1.2em]">
            <span
              className="flex flex-col"
              style={{
                transform: `translateY(-${d * 10}%)`,
                transitionProperty: "transform",
                transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                // Os da direita giram mais tempo (como num odômetro): o número assenta da esquerda para a direita.
                transitionDuration: fase === "gira" ? `${1400 + pos * 180}ms` : "0ms",
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => (
                <span key={x} className="h-[1.2em]">
                  {x}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
