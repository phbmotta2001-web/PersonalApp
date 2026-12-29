import Link from "next/link";
import { AtivarNotificacoes } from "@/components/AtivarNotificacoes";
import { Icone } from "@/components/Icone";
import { InstalarApp } from "@/components/InstalarApp";
import type { AulaDeTurma, MeuEstudio } from "@/data/estudio";
import { PRIMEIRO_ACESSO } from "@/data/exigir-personal";
import { emBrasilia } from "@/lib/expediente";
import { TopoDaArea } from "../TopoDaArea";
import { EstudioNoInicio } from "./EstudioNoInicio";

/**
 * Início de quem só trabalha no estúdio (entrou pelo convite e não fez o cadastro de personal):
 * o que tem hoje no estúdio e, como opção, criar o cadastro de personal para os alunos de fora.
 */
export function InicioDoSoEstudio({
  nome,
  estudios,
  aulasHoje,
  agora,
  emAndamento,
  experimentais,
  semana,
}: {
  nome: string;
  estudios: MeuEstudio[];
  aulasHoje: AulaDeTurma[];
  agora: Date;
  /** A caixa "Aula em andamento" (decisão 87), quando há aula agora. */
  emAndamento?: React.ReactNode;
  /** Experimentais concluídas esperando a coordenação (decisão 93). */
  experimentais?: React.ReactNode;
  /** Decisão 188: a semana aberta, só no computador. */
  semana?: React.ReactNode;
}) {
  const doDia = aulasHoje.filter((a) => !a.cancelada && Date.parse(a.fim) > agora.getTime());
  const proxima = doDia[0];
  const depois = doDia.slice(1);
  return (
    <>
    <TopoDaArea titulo={`Olá, ${nome.split(" ")[0]}`} sub={estudios.map((e) => e.nome).join(" · ")} />
    <div className="flex flex-col gap-4 px-[18px] pt-4 pb-28 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start lg:gap-x-6 lg:px-8 lg:pt-6 lg:pb-12">

      {/* Decisão 108: o que precisa do professor fica em cima. */}
      <div className="flex flex-col gap-4 empty:hidden lg:col-span-2">
      {emAndamento}
      {experimentais}
      </div>

      <div className="flex flex-col gap-4">
      {proxima && (
        <Link href={`/agenda/turma/${proxima.id}`} className="flex items-center gap-4 rounded-[24px] bg-deep p-5 text-on-deep">
          <span className="letra shrink-0 text-[64px] leading-[0.9] tracking-[0.07em]">{emBrasilia(proxima.inicio).hora}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-lime">Próxima aula</span>
            <span className="letra block text-[26px] leading-tight break-words">{proxima.modalidade}</span>
            {!proxima.turno && (
              <span className="block text-[15px] text-on-deep-2">
                {proxima.alunos} de {proxima.vagas} alunos
              </span>
            )}
          </span>
        </Link>
      )}

      <section className="flex flex-col gap-2" aria-label="Hoje">
        <h2>{proxima ? "Ainda hoje" : "Hoje"}</h2>
        {depois.length === 0 ? (
          <p className="text-ink-3">Nada mais no estúdio hoje.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {depois.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/agenda/turma/${a.id}`}
                  className="flex items-center gap-3 rounded-full border-l-[3px] border-estudio bg-estudio-soft px-3 py-2.5 text-estudio"
                >
                  <span className="w-12 shrink-0 text-[15px] font-extrabold">{emBrasilia(a.inicio).hora}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">
                      {a.turno ? "Turno" : "Turma"} {a.modalidade}
                    </span>
                    <span className="block truncate text-[13px] opacity-85">
                      até {emBrasilia(a.fim).hora}
                      {!a.turno && ` · ${a.alunos}/${a.vagas} alunos`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/agenda/calendario" className="flex min-h-11 items-center text-[15px] font-semibold text-brand lg:hidden">
          Ver a semana ›
        </Link>
      </section>
      </div>

      <div className="flex flex-col gap-4">
      <EstudioNoInicio estudios={estudios} aulasHoje={aulasHoje} agora={agora} />
      <InstalarApp />
      <AtivarNotificacoes texto="Receba os avisos do estúdio no celular." />

      <Link
        href={PRIMEIRO_ACESSO}
        className="flex items-center gap-3.5 rounded-[24px] border-2 border-dashed border-brand/50 bg-brand-soft/40 p-4 hover:border-brand"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-brand-ink">
          <Icone nome="mais" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Criar o meu cadastro de personal</span>
          <span className="block text-[15px] text-ink-2">
            Incluso gratuitamente com o plano TEAM. Opcional: para agendar e cobrar seus alunos de fora do estúdio.
          </span>
        </span>
      </Link>
      </div>
      {semana && <div className="hidden lg:contents">{semana}</div>}
    </div>
    </>
  );
}
