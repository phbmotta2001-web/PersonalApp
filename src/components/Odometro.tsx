"use client";

import { useEffect, useState } from "react";

/**
 * Decisão 157: número que roda como um odômetro (cada algarismo gira até o valor).
 * Na primeira vez gira a partir do zero; depois, a partir do último valor visto nesta sessão
 * (ex.: entrou um pagamento → o valor sobe do anterior para o novo).
 */
export function Odometro({ texto, chave }: { texto: string; /** Guarda o último valor visto. */ chave: string }) {
  const [inicio, setInicio] = useState<string | null>(null);
  const [rodou, setRodou] = useState(false);

  useEffect(() => {
    let antes = "";
    try {
      antes = sessionStorage.getItem(`odometro:${chave}`) ?? "";
      sessionStorage.setItem(`odometro:${chave}`, texto);
    } catch {}
    // Primeiro mostra o começo (sem animar); dois quadros depois, gira até o valor.
    let id = requestAnimationFrame(() => {
      setInicio(antes);
      setRodou(false);
      id = requestAnimationFrame(() => {
        id = requestAnimationFrame(() => setRodou(true));
      });
    });
    return () => cancelAnimationFrame(id);
  }, [texto, chave]);

  // Algarismos de antes, alinhados pela direita com os de agora.
  const antes = (inicio ?? "").replace(/\D/g, "");
  const total = texto.replace(/\D/g, "").length;
  let n = 0;

  return (
    <span aria-label={texto} role="text" className="inline-flex whitespace-nowrap">
      {[...texto].map((c, i) => {
        if (!/\d/.test(c)) {
          return (
            <span key={i} aria-hidden="true" className="inline-block h-[1.2em] leading-[1.2em] whitespace-pre">
              {c}
            </span>
          );
        }
        const pos = n++;
        const fim = Number(c);
        const deTras = total - 1 - pos;
        // Antes de carregar, fica no zero (o leitor de tela já lê o valor certo).
        const comeco = Number(antes[antes.length - 1 - deTras] ?? 0);
        const d = rodou ? fim : comeco;
        return (
          <span key={i} aria-hidden="true" className="inline-block h-[1.2em] overflow-hidden leading-[1.2em]">
            <span
              className="flex flex-col transition-transform ease-out motion-reduce:transition-none"
              style={{
                transform: `translateY(-${d * 10}%)`,
                transitionDuration: rodou ? `${900 + deTras * 120}ms` : "0ms",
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
