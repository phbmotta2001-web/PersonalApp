"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A abertura do app ainda cobre a tela? Ela dura uns 4,3 s desde que a página abriu; depois
 * disso (ou se a animação dela já terminou) nunca cobre. No iPhone o estilo calculado não
 * mostra que ela sumiu, por isso vale o relógio e o estado da animação.
 */
function aberturaCobrindo(): boolean {
  if (performance.now() > 4600) return false;
  const el = document.querySelector(".abertura");
  if (!el || getComputedStyle(el).display === "none") return false;
  const animacoes = typeof el.getAnimations === "function" ? el.getAnimations() : null;
  if (animacoes && animacoes.length > 0 && animacoes.every((a) => a.playState === "finished")) return false;
  return true;
}

/**
 * Decisão 157: número que gira como um odômetro (cada algarismo roda até o valor).
 * Decisão 158: só começa quando o número está de fato na tela (depois da abertura do app e com
 * o cartão visível) e gira a partir do zero toda vez que a tela abre. Se o valor muda com a
 * tela aberta (ex.: entrou um pagamento), gira do valor anterior para o novo.
 * Decisão 159: o número aparece já no zero e vai crescendo da direita para a esquerda: o
 * algarismo da direita começa a girar primeiro e cada um à esquerda começa um pouco depois.
 */
/** Quanto dura o giro de um texto (o último algarismo da esquerda termina por último). */
export function duracaoDoGiro(texto: string): number {
  return 900 + Math.max(0, texto.replace(/\D/g, "").length - 1) * 60;
}

export function Odometro({
  texto,
  aoGirar,
}: {
  texto: string;
  /** Decisão 162: avisa quando começa a girar (ex.: a barra de progresso anda junto). */
  aoGirar?: () => void;
}) {
  const caixa = useRef<HTMLSpanElement>(null);
  const avisar = useRef(aoGirar);
  useEffect(() => {
    avisar.current = aoGirar;
  }, [aoGirar]);
  // espera: no zero, esperando aparecer · parado: no valor de partida · gira: rodando até o valor.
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
      // Um instante depois (o navegador desenha a partida), gira. Temporizador e não quadro de
      // animação: quadros podem ficar pausados e o número ficaria invisível.
      quadro = window.setTimeout(() => {
        if (cancelado) return;
        setFase("gira");
        avisar.current?.();
      }, 30);
    };

    // O valor mudou com a tela aberta: gira do anterior para o novo.
    if (anterior.current !== null) {
      const partida = anterior.current;
      anterior.current = texto;
      if (partida !== texto) girar(partida);
      return () => {
        cancelado = true;
        clearTimeout(quadro);
      };
    }
    anterior.current = texto;

    let visivel = false;
    let forcar = false;
    const tentar = () => {
      if (cancelado) return;
      if (!forcar && (!visivel || aberturaCobrindo() || document.visibilityState !== "visible")) {
        relogio = setTimeout(tentar, 50);
        return;
      }
      observador?.disconnect();
      // Decisão 161: gira na hora (o zero fica o mínimo possível na tela).
      girar("");
    };
    if (typeof IntersectionObserver === "undefined") {
      visivel = true;
    } else {
      observador = new IntersectionObserver((e) => {
        visivel = e.some((x) => x.isIntersecting);
      });
      observador.observe(el);
    }
    // Segurança: se algo não responder, gira de qualquer jeito em até 6 segundos.
    const limite = setTimeout(() => {
      forcar = true;
    }, 6000);
    relogio = setTimeout(tentar, 16);
    return () => {
      cancelado = true;
      // Ainda não girou (ex.: a tela saiu antes): na próxima vez começa do zero.
      if (!comecou.current) anterior.current = null;
      clearTimeout(relogio);
      clearTimeout(limite);
      clearTimeout(quadro);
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
      className="inline-flex whitespace-nowrap"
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
                // Decisão 161: mais suave e mais rápido (desacelera devagar no fim).
                transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)",
                willChange: "transform",
                // Da direita para a esquerda: cada algarismo começa um pouco depois do que está à direita dele.
                transitionDuration: fase === "gira" ? "900ms" : "0ms",
                transitionDelay: fase === "gira" ? `${deTras * 60}ms` : "0ms",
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
