import Link from "next/link";
import { sair } from "@/data/conta";
import { Icone, type NomeIcone } from "../Icone";
import { PilulaDasAbas } from "../PilulaDasAbas";
import { AbaCarregando } from "./AbaCarregando";
import type { Aba } from "./GestaoDoEstudio";
import { TopoDaArea } from "../TopoDaArea";
import { NavGrudada } from "../NavGrudada";

// Decisão 62: o painel da coordenação é só do estúdio (administração, financeiro e agenda),
// com o menu inteiro em verde-petróleo. No computador, uma coluna fixa à esquerda; no celular, uma faixa
// em cima com o nome da tela (decisão 182) e a barra de abas embaixo.
export const ABAS_DA_COORDENACAO: { valor: Aba; rotulo: string; curto: string; icone: NomeIcone }[] = [
  { valor: "agenda", rotulo: "Agenda", curto: "Agenda", icone: "calendario" },
  { valor: "equipe", rotulo: "Professores", curto: "Equipe", icone: "pessoas" },
  { valor: "alunos", rotulo: "Alunos", curto: "Alunos", icone: "usuario" },
  { valor: "financeiro", rotulo: "Financeiro", curto: "Financeiro", icone: "dinheiro" },
  { valor: "ajustes", rotulo: "Ajustes", curto: "Ajustes", icone: "filtros" },
  { valor: "formularios", rotulo: "Formulários", curto: "Formulários", icone: "prancheta" },
];

export function MenuDaCoordenacao({ estudioId, nome, aba, empresa }: { estudioId: string; nome: string; aba: Aba; empresa: boolean }) {
  const href = (a: Aba) => `/estudio/${estudioId}?aba=${a}`;
  // Conta empresarial: só "Sair". Personal que coordena: volta para a área dele.
  const saida = empresa ? (
    <form action={sair}>
      <button type="submit" className="rounded-full px-3 py-2 text-[15px] font-semibold text-on-estudio-2 hover:bg-white/10 hover:text-on-estudio">
        Sair
      </button>
    </form>
  ) : (
    <Link href="/agenda/conta" className="rounded-full px-3 py-2 text-[15px] font-semibold text-on-estudio-2 hover:bg-white/10 hover:text-on-estudio">
      Sair do painel
    </Link>
  );

  return (
    <>
      {/* Computador */}
      <nav aria-label="Coordenação" className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-1 bg-estudio-fundo px-3 py-6 text-on-estudio-2 lg:flex">
        <div className="mb-5 px-3">
          <p className="text-[13px] font-bold tracking-[0.06em] uppercase opacity-80">Coordenação</p>
          <p className="font-display text-[24px] leading-tight font-extrabold text-on-estudio">{nome}</p>
        </div>
        {ABAS_DA_COORDENACAO.map((a) => {
          const ativa = a.valor === aba;
          return (
            <Link
              key={a.valor}
              href={href(a.valor)}
              scroll={false}
              aria-current={ativa ? "page" : undefined}
              className={`relative flex items-center gap-3 rounded-full px-3 py-2.5 text-[15px] font-semibold ${
                ativa ? "bg-white/15 text-on-estudio" : "hover:bg-white/8 hover:text-on-estudio"
              }`}
            >
              <Icone nome={a.icone} className="size-6" />
              {a.rotulo}
              <AbaCarregando />
            </Link>
          );
        })}
        <div className="mt-auto">{saida}</div>
      </nav>

      {/* A faixa de cima: o nome da tela e, no celular, a saída (no computador ela fica na coluna). */}
      <div className={`mx-auto w-full ${aba === "agenda" ? "" : "max-w-6xl"}`}>
      <TopoDaArea
        sobre={`${nome} · Coordenação`}
        titulo={ABAS_DA_COORDENACAO.find((a) => a.valor === aba)?.rotulo}
        aoLado={<div className="self-start lg:hidden">{saida}</div>}
      />
      </div>

      {/* Celular: barra de abas */}
      <NavGrudada
        aria-label="Coordenação"
        className="barra-fixa barra-escura z-20 bg-estudio-fundo pb-[env(safe-area-inset-bottom)] text-on-estudio-2 lg:hidden"
      >
        <ul className="relative mx-auto grid max-w-lg grid-cols-6">
          {/* Decisão 147: a pílula desliza até a aba escolhida. */}
          <PilulaDasAbas indice={ABAS_DA_COORDENACAO.findIndex((a) => a.valor === aba)} total={ABAS_DA_COORDENACAO.length} chave="coordenacao" cor="clara" />
          {ABAS_DA_COORDENACAO.map((a) => {
            const ativa = a.valor === aba;
            return (
              <li key={a.valor} className="relative">
                <Link
                  href={href(a.valor)}
                  scroll={false}
                  aria-current={ativa ? "page" : undefined}
                  className={`flex min-h-[62px] flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[clamp(10px,2.85vw,12px)] ${
                    ativa ? "font-bold text-on-estudio" : "font-semibold"
                  }`}
                >
                  <span className="grid h-7 w-11 place-items-center">
                    <Icone nome={a.icone} className="size-6" />
                  </span>
                  {a.curto}
                  <AbaCarregando />
                </Link>
              </li>
            );
          })}
        </ul>
      </NavGrudada>
    </>
  );
}
