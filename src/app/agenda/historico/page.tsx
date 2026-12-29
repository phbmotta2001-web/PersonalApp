import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarioDoMes, mesValido, paraCalendario, somarMes } from "@/components/agenda/CalendarioDoMes";
import { FiltroAluno } from "@/components/agenda/FiltroAluno";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { listarMeusAlunos } from "@/data/convites";
import { exigirPersonal } from "@/data/exigir-personal";
import { listarAulas } from "@/data/matriculas";
import { CATEGORIAS_HISTORICO, ROTULO_ORIGEM, type OrigemAula } from "@/lib/aula";
import { maiuscula } from "@/lib/formato";
import { agoraEmBrasilia, diaDaSemana, emBrasilia, instante, nomeDoDia } from "@/lib/expediente";

export const metadata: Metadata = {
  title: "Calendário de aulas",
};

// Até quantos meses à frente dá para ver (as aulas fixas existem por 8 semanas).
const MESES_A_FRENTE = 2;
const dataValida = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);

export default function PaginaCalendario({ searchParams }: PageProps<"/agenda/historico">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-2xl">
      <Cabecalho titulo="Calendário de aulas">
        <BotaoVoltar reserva="/agenda/alunos" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/agenda/historico">["searchParams"] }) {
  await exigirPersonal("/agenda/historico");
  const { mes: pedido, aluno, dia: diaPedido } = await searchParams;
  const hoje = agoraEmBrasilia().data;
  const esteMes = hoje.slice(0, 7);
  const ultimoMes = somarMes(esteMes, MESES_A_FRENTE);
  const mes = mesValido(pedido) && pedido <= ultimoMes ? pedido : esteMes;
  const filtro = typeof aluno === "string" ? aluno : "";
  const primeiroDia = `${mes}-01`;
  const proximoMes = `${somarMes(mes, 1)}-01`;
  const dia =
    dataValida(diaPedido) && diaPedido.startsWith(mes) ? diaPedido : hoje.startsWith(mes) ? hoje : primeiroDia;

  const [aulas, todos] = await Promise.all([
    listarAulas(instante(primeiroDia, 0).toISOString(), instante(proximoMes, 0).toISOString()),
    listarMeusAlunos(),
  ]);
  const doCalendario = paraCalendario(aulas, new Date(), filtro);

  const doDia = (d: string) => doCalendario.filter((a) => emBrasilia(a.inicio).data === d);
  const contagem = Object.fromEntries(
    CATEGORIAS_HISTORICO.map((c) => [c.valor, doCalendario.filter((a) => a.passou && a.categoria === c.valor).length]),
  );
  const marcadas = doCalendario.filter((a) => !a.passou && a.categoria === null).length;


  const alunos = todos.filter((a) => a.situacao === "ativo" || a.vinculoId === filtro);
  const nomeDoMes = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const link = (m: string, d?: string) =>
    `/agenda/historico?mes=${m}${filtro ? `&aluno=${filtro}` : ""}${d ? `&dia=${d}` : ""}`;
  const listaDoDia = doDia(dia);

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-2 pb-6">
      <div className="flex items-center gap-2">
        <Link
          href={link(somarMes(mes, -1))}
          aria-label="Mês anterior"
          className="grid size-9 place-items-center rounded-full border border-line bg-surface"
        >
          ‹
        </Link>
        <h2 className="flex-1 text-center text-[17px] font-semibold">{maiuscula(nomeDoMes)}</h2>
        {mes < ultimoMes ? (
          <Link
            href={link(somarMes(mes, 1))}
            aria-label="Próximo mês"
            className="grid size-9 place-items-center rounded-full border border-line bg-surface"
          >
            ›
          </Link>
        ) : (
          <span className="size-9" />
        )}
      </div>

      <FiltroAluno alunos={alunos.map((a) => ({ vinculoId: a.vinculoId, nome: a.nome }))} atual={filtro} mes={mes} />

      <CalendarioDoMes mes={mes} dia={dia} hoje={hoje} aulas={doCalendario} linkDoDia={(d) => link(mes, d)} />

      <section className="flex flex-wrap gap-x-3 gap-y-1.5 text-[13px] text-ink-2" aria-label="Legenda">
        {CATEGORIAS_HISTORICO.map((c) => (
          <span key={c.valor} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-full ${c.ponto}`} aria-hidden="true" />
            {c.rotulo} <strong className="tabular-nums">{contagem[c.valor]}</strong>
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border border-brand" aria-hidden="true" />
          Marcadas <strong className="tabular-nums">{marcadas}</strong>
        </span>
      </section>
      <p className="-mt-2 text-[13px] text-ink-3">
        Perdidas = faltas e cancelamentos em cima da hora. Aula que passou sem marcação conta como dada.
      </p>

      <section className="flex flex-col gap-2" aria-label="Aulas do dia escolhido">
        <h3 className="text-[17px] font-bold">
          {dia === hoje ? "Hoje" : nomeDoDia(diaDaSemana(dia))}{" "}
          <span className="font-normal text-ink-3">
            {dia.slice(8, 10)}/{dia.slice(5, 7)}
          </span>
        </h3>
        {listaDoDia.length === 0 ? (
          <p className="rounded-[16px] border border-dashed border-line p-3 text-[15px] text-ink-3">Nenhuma aula neste dia.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {listaDoDia.map((a) => {
              const cat = a.categoria ? CATEGORIAS_HISTORICO.find((c) => c.valor === a.categoria)! : null;
              const etiqueta = !cat
                ? a.situacao === "pendente"
                  ? "Aguardando"
                  : "Marcada"
                : cat.valor === "dada"
                  ? "Dada"
                  : cat.valor === "reposicao"
                    ? "Reposição"
                    : cat.valor === "cancelada"
                      ? "Cancelada"
                      : a.situacao === "falta"
                        ? "Falta"
                        : "Em cima da hora";
              return (
                <li key={a.id}>
                  <Link
                    href={`/agenda/aula/${a.id}`}
                    className="flex items-center gap-3 rounded-full border border-line bg-surface px-3 py-2.5"
                  >
                    <span
                      className={`h-9 w-1.5 shrink-0 rounded-full ${cat ? cat.ponto : "border border-brand"}`}
                      aria-hidden="true"
                    />
                    <span className="w-12 shrink-0 text-[15px] font-bold tabular-nums">{emBrasilia(a.inicio).hora}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{a.nome}</span>
                      {a.origem !== "fixa" && (
                        <span className="block text-[13px] text-ink-3">{ROTULO_ORIGEM[a.origem as OrigemAula]}</span>
                      )}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[13px] font-bold ${cat ? cat.etiqueta : "bg-brand-soft text-brand"}`}
                    >
                      {etiqueta}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
