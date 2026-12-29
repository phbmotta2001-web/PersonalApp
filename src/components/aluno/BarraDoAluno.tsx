"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Icone, type NomeIcone } from "../Icone";
import { PilulaDasAbas } from "../PilulaDasAbas";
import { useTecladoAberto } from "../useTecladoAberto";
import { NavGrudada } from "../NavGrudada";

// Redesign "Foco no hoje" (22/10/2026): o aluno também tem abas embaixo, juntando
// todos os personais dele em cada uma.
const ABAS: { href: string; rotulo: string; icone: NomeIcone }[] = [
  { href: "/aluno", rotulo: "Início", icone: "casa" },
  { href: "/aluno/aulas", rotulo: "Aulas", icone: "calendario" },
  // Decisão 136: os treinos que o personal montou.
  { href: "/aluno/treinos", rotulo: "Treinos", icone: "estrela" },
  { href: "/aluno/pagamentos", rotulo: "Pagamentos", icone: "dinheiro" },
  { href: "/perfil", rotulo: "Perfil", icone: "usuario" },
];

// Decisão 147: as telas que mostram a barra (antes cada uma a desenhava; agora o layout).
const TELAS_COM_BARRA = /^\/(perfil|aluno(\/(aulas|pagamentos|treinos|estudio\/[^/]+|personal\/[^/]+(\/relatorio\/[^/]+)?))?)$/;

/** Barra fixa embaixo com as abas do aluno. */
export function BarraDoAluno() {
  return (
    <Suspense fallback={<Barra caminho="" />}>
      <BarraNoCaminho />
    </Suspense>
  );
}

function BarraNoCaminho() {
  return <Barra caminho={usePathname()} />;
}

function Barra({ caminho }: { caminho: string }) {
  const teclado = useTecladoAberto();
  const eAtiva = (href: string) =>
    href === "/aluno"
      ? caminho === "/aluno" || (caminho.startsWith("/aluno/personal") && !caminho.includes("/treino/"))
      : href === "/aluno/treinos"
        ? caminho.startsWith(href) || (caminho.startsWith("/aluno/personal") && caminho.includes("/treino/"))
        : caminho.startsWith(href);
  // Decisão 147: a pílula vai para a última aba tocada na hora e fica lá até a tela dela chegar,
  // mesmo com vários toques rápidos (as telas tocadas antes podem chegar no meio do caminho).
  const [toques, setToques] = useState<{ lista: string[]; em: string } | null>(null);
  const ultimo = toques?.lista[toques.lista.length - 1];
  // Chegou na última aba tocada: a fila acaba (assim o "voltar" do celular não fica preso nela).
  if (toques && ultimo && eAtiva(ultimo)) setToques(null);
  const pendente = !!toques && !!ultimo && !eAtiva(ultimo) && (caminho === toques.em || toques.lista.some(eAtiva));
  const indice = pendente ? ABAS.findIndex((a) => a.href === ultimo) : ABAS.findIndex((a) => eAtiva(a.href));
  const tocar = (href: string) => setToques(pendente && toques ? { em: toques.em, lista: [...toques.lista, href] } : { em: caminho, lista: [href] });
  // A barra fica no layout da área: some nos formulários, questionários e no treino do dia.
  if (caminho && !TELAS_COM_BARRA.test(caminho)) return null;
  return (
    <>
    {/* Decisão 187: no computador, as abas viram um trilho à esquerda, como o do professor. */}
    <nav aria-label="Principal" className="trilho-do-aluno fixed inset-y-0 left-0 z-20 hidden w-[96px] flex-col items-center gap-1.5 bg-[#0d2c21] py-5 text-[#c9e4d6] lg:flex">
      <Link href="/aluno" aria-label="P-Bell" className="letra mb-4 grid size-11 place-items-center rounded-[6px] bg-lime text-[24px] text-[#12261b]">
        P
      </Link>
      {ABAS.map((a, i) => (
        <Link
          key={a.href}
          href={a.href}
          onClick={() => tocar(a.href)}
          aria-current={i === indice ? "page" : undefined}
          className={`flex w-[84px] flex-col items-center gap-1 rounded-[6px] py-2.5 text-[13px] font-semibold ${
            i === indice ? "bg-white/12 text-white shadow-[inset_4px_0_0_#c8f06a]" : "hover:bg-white/8 hover:text-white"
          }`}
        >
          <Icone nome={a.icone} className="size-6" />
          {a.rotulo}
        </Link>
      ))}
    </nav>
    <NavGrudada
      aria-label="Principal"
      className={`${teclado ? "hidden" : ""} barra-do-aluno barra-fixa z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden`}
    >
      <ul className="relative mx-auto grid max-w-md grid-cols-5">
        <PilulaDasAbas indice={indice} total={ABAS.length} chave="aluno" />
        {ABAS.map((a, i) => {
          const ativa = i === indice;
          return (
            <li key={a.href} className="relative">
              <Link
                href={a.href}
                onClick={() => tocar(a.href)}
                aria-current={ativa ? "page" : undefined}
                className={`aba-macia flex min-h-[64px] flex-col items-center justify-center gap-1 pt-2.5 pb-2 text-[15px] ${
                  ativa ? "font-bold text-brand" : "font-semibold text-ink-3"
                }`}
              >
                <Icone nome={a.icone} className="size-7" />
                {a.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </NavGrudada>
    </>
  );
}
