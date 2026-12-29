"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AulaNaAgendaDoEstudio, EstudioCompleto } from "@/data/estudio";
import { coresDaEquipe } from "@/lib/cores-professor";
import { emFaixas, escalaDaGrade, faixaDeHorarios, fimEmMinutos, minutoDe } from "@/lib/grade-da-semana";
import { DIAS, dataCurta, diaDaSemana, emBrasilia, minParaHora, somarDias } from "@/lib/expediente";
import { SeletorDaAgenda } from "./SeletorDaAgenda";

const fimDe = fimEmMinutos;

/**
 * Semana da coordenação (decisão 64): uma tabela com os dias lado a lado. O turno de cada
 * professor pinta os horários dele com a cor clara dele; cada aula mostra a modalidade,
 * quantos alunos vão e o professor. Ao lado, a legenda das cores.
 */
export function SemanaDoEstudio({
  estudio,
  aulas: todasAsAulas,
  segunda,
  hoje,
  base,
  meu,
  todos = false,
  permanente = false,
}: {
  estudio: EstudioCompleto;
  aulas: AulaNaAgendaDoEstudio[];
  segunda: string;
  hoje: string;
  /** Painel do professor (decisão 78): a página dele ("/agenda/estudio/…"); a aula abre a chamada. */
  base?: string;
  /** Decisão 120: na página do professor, só os horários dele (turnos e aulas), a não ser com "todos". */
  meu?: string | null;
  todos?: boolean;
  /** Decisão 174: os horários fixos de toda semana, sem datas; a turma tocada abre embaixo. */
  permanente?: boolean;
}) {
  const [tocada, setTocada] = useState<string | null>(null);
  useEffect(() => {
    if (tocada) document.getElementById("horario-fixo")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [tocada]);
  // Decisão 182: no celular a grade já abre no dia de hoje, não no domingo.
  const grade = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const g = grade.current;
    const dia = g?.querySelector<HTMLElement>("[data-hoje]");
    if (g && dia) g.scrollLeft = dia.offsetLeft - 48;
  }, []);
  const soMeus = !!meu && !todos;
  const aulas = soMeus ? todasAsAulas.filter((a) => a.professorId === meu) : todasAsAulas;
  const cores = coresDaEquipe(estudio.equipe);
  const nomeCurto = new Map(estudio.equipe.map((m) => [m.personalId, m.nome.split(" ")[0]]));
  const segundaDeHoje = somarDias(hoje, -diaDaSemana(hoje)); // domingo desta semana
  const consulta = (d: string, verTodos = todos, fixa = permanente) => {
    const p = [d === segundaDeHoje ? "" : `semana=${d}`, verTodos && meu ? "todos=1" : "", fixa ? "ver=fixa" : ""].filter(Boolean).join("&");
    return p ? `?${p}` : "";
  };
  const linkSemana = (d: string, fixa = permanente) =>
    base ? `${base}${consulta(d, todos, fixa)}` : `/estudio/${estudio.id}?aba=agenda${d === segundaDeHoje ? "" : `&semana=${d}`}${fixa ? "&ver=fixa" : ""}`;
  const linkDia = (d: string) => (base ? linkSemana(segunda) : `/estudio/${estudio.id}?aba=agenda&dia=${d}`);
  const linkAula = (id: string) => (base ? `/agenda/turma/${id}` : `/estudio/aula/${id}`);
  const definido = Object.keys(estudio.config.funcionamento).length > 0;

  const dias = DIAS.map((d, i) => {
    const data = somarDias(segunda, i);
    const doDia = aulas.filter((a) => emBrasilia(a.inicio).data === data);
    return { ...d, data, aberto: estudio.config.funcionamento[d.valor], doDia };
  }).filter((d) => !definido || d.aberto || d.doDia.length > 0);

  // Faixa de horários: do primeiro que abre ao último que fecha (e o que tiver de aula fora).
  const { de, ate, horas: todasAsHoras } = faixaDeHorarios(dias.map((d) => d.aberto), aulas);
  // Decisão 185: vendo só os horários dele, as horas em que o professor não dá aula encolhem.
  const { y, escondida, vazios } = escalaDaGrade(de, ate, aulas, soMeus);
  const horas = todasAsHoras.filter((h) => !escondida(h));
  const altura = y(ate);

  const ativas = aulas.filter((a) => !a.cancelada);
  const turmas = ativas.filter((a) => a.tipo === "turma");
  const vagas = turmas.reduce((s, a) => s + a.vagas, 0);
  const alunos = turmas.reduce((s, a) => s + Math.min(a.alunos, a.vagas), 0);
  const semProfessor = turmas.filter((a) => !a.professorId || !cores.has(a.professorId)).length;
  const fim = somarDias(segunda, 6);
  const sel = permanente ? (aulas.find((a) => a.id === tocada) ?? null) : null;

  const legenda = (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 lg:flex-col lg:gap-2.5" aria-label="Cores dos professores">
      {estudio.equipe.map((m) => {
        const c = cores.get(m.personalId)!;
        const n = turmas.filter((a) => a.professorId === m.personalId).length;
        return (
          <li key={m.personalId} className="flex items-center gap-2 text-[15px]">
            <span className="size-4 shrink-0 rounded-[5px] border-[1.5px]" style={{ background: c.aula, borderColor: c.forte }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{m.nome.split(" ").slice(0, 2).join(" ")}</span>
            <span className="text-[13px] text-ink-3">{n} aula{n === 1 ? "" : "s"}</span>
          </li>
        );
      })}
      <li className="flex items-center gap-2 text-[15px]">
        <span className="size-4 shrink-0 rounded-[5px] border-[1.5px] border-bad bg-bad/15" />
        <span className="font-semibold text-bad">Sem professor</span>
      </li>
      <li className="flex items-center gap-2 text-[15px]">
        <span className="grid size-4 shrink-0 place-items-center">
          <span className="size-2 rounded-full bg-info" />
        </span>
        <span className="font-semibold text-info">Lista de espera</span>
      </li>
      {/* Decisão 143: as cores dos nomes dos alunos. */}
      {!permanente && (
        <>
          <li className="flex items-center gap-2 text-[15px]">
            <span className="w-4 shrink-0 text-center text-[13px] font-bold text-info">Aa</span>
            <span className="font-bold text-info">Reposição</span>
          </li>
          <li className="flex items-center gap-2 text-[15px]">
            <span className="w-4 shrink-0 text-center text-[13px] text-gold italic">Aa</span>
            <span className="font-semibold text-gold italic">Matrícula pausada</span>
          </li>
        </>
      )}
    </ul>
  );

  return (
    <section className="flex flex-col gap-4" aria-label={permanente ? "Agenda permanente" : "Agenda da semana"}>
      <SeletorDaAgenda permanente={permanente} semana={linkSemana(segunda, false)} fixa={linkSemana(segunda, true)} />
      {!permanente && (
      <nav className="flex items-center gap-2" aria-label="Semana">
        <Link href={linkSemana(somarDias(segunda, -7))} scroll={false} replace className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface font-bold" aria-label="Semana anterior">
          ‹
        </Link>
        <h2 className="flex-1 text-center text-[17px] font-extrabold lg:w-44 lg:flex-none">
          {dataCurta(segunda)} a {dataCurta(fim)}
        </h2>
        <Link href={linkSemana(somarDias(segunda, 7))} scroll={false} replace className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface font-bold" aria-label="Próxima semana">
          ›
        </Link>
      </nav>
      )}

      {meu && base && (
        // Decisão 160: botão bem visível para abrir (ou fechar) a agenda completa do estúdio.
        <Link
          href={`${base}${consulta(segunda, !todos)}`}
          scroll={false}
          replace
          className={`flex min-h-12 items-center justify-center gap-2 rounded-full text-[16px] font-extrabold ${
            todos ? "border-2 border-estudio bg-surface text-estudio" : "bg-estudio text-white shadow-sm dark:bg-estudio-fundo"
          }`}
        >
          <span aria-hidden="true" className="text-[18px]">{todos ? "↙" : "↗"}</span>
          {todos ? "Ver só os meus horários" : "Ver agenda completa do estúdio"}
        </Link>
      )}

      <div className="grid grid-cols-3 divide-x divide-line rounded-[24px] border border-line bg-surface py-3">
        <Numero rotulo={soMeus ? "Minhas aulas" : permanente ? "Aulas por semana" : "Aulas na semana"} valor={String(turmas.length)} />
        <Numero rotulo="Alunos / vagas" valor={vagas ? `${alunos}/${vagas}` : "—"} />
        <Numero rotulo="Sem professor" valor={String(semProfessor)} alerta={semProfessor > 0} />
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_200px] lg:items-start">
        <div className="order-2 rounded-[16px] border border-line bg-surface p-3 lg:sticky lg:top-4">
          <p className="mb-2 text-[15px] font-bold">Professores</p>
          {legenda}
          <p className="mt-3 text-[13px] text-ink-3">
            {permanente
              ? "Toque numa turma para ver os alunos fixos e a lista de espera."
              : base
              ? "Toque numa aula para ver os alunos, fazer a chamada ou marcar uma reposição."
              : "Toque numa aula para marcar uma reposição; num dia, para ver por professor. Para criar ou mudar aulas, use “Editar” embaixo da agenda."}
          </p>
        </div>

        {soMeus && aulas.length === 0 ? (
          <p className="rounded-[24px] border border-line bg-surface p-4 text-[15px] text-ink-2">{permanente ? "Você não tem horários fixos neste estúdio." : "Você não tem aulas nesta semana."}</p>
        ) : (
        <div ref={grade} className="relative max-h-[calc(100dvh-120px)] isolate overflow-auto rounded-[24px] border border-line bg-surface">
          <div className="grid" style={{ gridTemplateColumns: `48px repeat(${dias.length}, minmax(104px, 1fr))` }}>
            <div className="sticky top-0 left-0 z-30 border-b border-line bg-surface" />
            {dias.map((d) => permanente ? (
              <div key={d.data} data-hoje={d.valor === diaDaSemana(hoje) || undefined} className="sticky top-0 z-20 border-b border-l border-line bg-surface py-2.5 text-center text-[14px] font-bold">
                {d.curto}
              </div>
            ) : (
              <Link
                key={d.data}
                href={linkDia(d.data)}
                data-hoje={d.data === hoje || undefined}
                // Decisão 165: na página do professor o dia leva à mesma semana; sem empilhar no "voltar".
                replace={!!base}
                className={`sticky top-0 z-20 flex flex-col items-center border-b border-l border-line bg-surface py-2 text-[13px] font-bold hover:bg-surface-2 ${d.data === hoje ? "text-brand" : "text-ink"}`}
              >
                <span>{d.curto}</span>
                <span className="text-[12px] font-semibold text-ink-3">{dataCurta(d.data)}</span>
              </Link>
            ))}

            <div className="sticky left-0 z-10 bg-surface" style={{ height: altura }}>
              {horas.map((h) => (
                <span key={h} className={`absolute right-1.5 text-[11.5px] text-ink-3 ${h === de ? "translate-y-0.5" : "-translate-y-1/2"}`} style={{ top: y(h) }}>
                  {minParaHora(h)}
                </span>
              ))}
            </div>

            {dias.map((d) => {
              const turnos = d.doDia.filter((a) => a.tipo === "turno" && !a.cancelada);
              const aulasDoDia = d.doDia.filter((a) => a.tipo === "turma");
              const faixaTurno = emFaixas(turnos, fimDe);
              const faixaAula = emFaixas(aulasDoDia, fimDe);
              return (
                <div key={d.data} className="relative border-l border-line" style={{ height: altura }}>
                  {/* Fechado e linhas das horas */}
                  {d.aberto && d.aberto.inicio > de && <div className="absolute inset-x-0 top-0 bg-surface-2" style={{ height: y(d.aberto.inicio) }} />}
                  {d.aberto && d.aberto.fim < ate && <div className="absolute inset-x-0 bottom-0 bg-surface-2" style={{ height: altura - y(d.aberto.fim) }} />}
                  {horas.map((h) => (
                    <div key={h} className="absolute inset-x-0 border-t border-line/60" style={{ top: y(h) }} />
                  ))}
                  {vazios.map((v) => (
                    <div key={v.de} className="absolute inset-x-0 bg-surface-2" style={{ top: y(v.de), height: y(v.ate) - y(v.de) }} />
                  ))}
                  {/* Turnos: o horário pintado com a cor clara do professor */}
                  {turnos.map((t) => {
                    const c = t.professorId ? cores.get(t.professorId) : undefined;
                    const ini = minutoDe(t.inicio);
                    const { faixa, total } = faixaTurno.get(t.id) ?? { faixa: 0, total: 1 };
                    return (
                      <Bloco
                        key={t.id}
                        href={linkAula(t.id)}
                        tocar={permanente ? () => setTocada(tocada === t.id ? null : t.id) : undefined}
                        title={`Turno ${t.modalidade}: ${nomeCurto.get(t.professorId ?? "") ?? "sem professor"}, ${emBrasilia(t.inicio).hora}–${emBrasilia(t.fim).hora}`}
                        className="absolute"
                        style={{
                          top: y(ini),
                          height: y(fimDe(t)) - y(ini),
                          left: `${(faixa / total) * 100}%`,
                          width: `${100 / total}%`,
                          background: c?.turno ?? "color-mix(in srgb, var(--bad) 10%, transparent)",
                          borderLeft: `3px solid ${c?.forte ?? "var(--bad)"}`,
                        }}
                      >
                        <span className="block truncate px-1 pt-0.5 text-[10.5px] font-bold text-ink-2">{nomeCurto.get(t.professorId ?? "") ?? "Sem professor"}</span>
                      </Bloco>
                    );
                  })}
                  {/* Aulas: modalidade, alunos e professor */}
                  {aulasDoDia.map((a) => {
                    const c = a.professorId ? cores.get(a.professorId) : undefined;
                    const ini = minutoDe(a.inicio);
                    const fimA = Math.max(ini + 30, fimDe(a));
                    const { faixa, total } = faixaAula.get(a.id) ?? { faixa: 0, total: 1 };
                    const cheia = a.alunos >= a.vagas;
                    return (
                      <Bloco
                        key={a.id}
                        href={linkAula(a.id)}
                        tocar={permanente ? () => setTocada(tocada === a.id ? null : a.id) : undefined}
                        title={`${emBrasilia(a.inicio).hora}–${emBrasilia(a.fim).hora} · ${a.modalidade} · ${a.alunos}/${a.vagas} alunos · ${nomeCurto.get(a.professorId ?? "") ?? "sem professor"}${a.nomes.length ? `
${a.nomes.join(", ")}` : ""}${a.fila.length ? `
Lista de espera: ${a.fila.join(", ")}` : ""}`}
                        className={`absolute z-[5] overflow-hidden rounded-[8px] border-l-[3px] px-1.5 py-0.5 text-[12px] leading-tight hover:brightness-95 ${
                          a.cancelada ? "text-ink-3 line-through" : "text-ink"
                        } ${tocada === a.id ? "ring-2 ring-brand" : ""}`}
                        style={{
                          top: y(ini) + 2,
                          height: y(fimA) - y(ini) - 4,
                          left: `calc(${(faixa / total) * 100}% + ${total > 1 ? 1 : 10}px)`,
                          width: `calc(${100 / total}% - ${total > 1 ? 2 : 13}px)`,
                          background: a.cancelada ? "var(--surface-2)" : (c?.aula ?? "color-mix(in srgb, var(--bad) 16%, var(--surface))"),
                          borderLeftColor: a.cancelada ? "var(--line)" : (c?.forte ?? "var(--bad)"),
                        }}
                      >
                        <span className="flex items-center gap-1">
                          <span className="min-w-0 flex-1 truncate font-bold">{a.modalidade}</span>
                          {a.extra && <span className="shrink-0 rounded-[4px] bg-ink px-1 text-[9.5px] font-extrabold tracking-wide text-app uppercase">extra</span>}
                          <span className={`shrink-0 font-extrabold tabular-nums ${cheia ? "text-gold" : ""}`}>
                            {a.alunos}/{a.vagas}
                          </span>
                        </span>
                        {a.cancelada ? (
                          <span className="block truncate text-[11.5px] font-semibold">Cancelada</span>
                        ) : (
                          // O professor numa etiqueta com a cor dele, para não parecer mais um aluno da lista.
                          <span
                            className="my-0.5 inline-block max-w-full truncate rounded-[5px] px-1.5 text-[11px] leading-[16px] font-extrabold text-white"
                            style={{ background: c?.forte ?? "var(--bad)" }}
                          >
                            {nomeCurto.get(a.professorId ?? "") ?? "Sem professor"}
                          </span>
                        )}
                        {!a.cancelada && a.fila.length > 0 && (
                          <span className="flex items-center gap-0.5 py-0.5" title={`Lista de espera: ${a.fila.join(", ")}`}>
                            {a.fila.slice(0, 5).map((_, k) => (
                              <span key={k} className="size-1.5 shrink-0 rounded-full bg-info" />
                            ))}
                            {a.fila.length > 5 && <span className="text-[10px] font-bold text-info">+{a.fila.length - 5}</span>}
                          </span>
                        )}
                        {!a.cancelada &&
                          a.quem.map((n, k) => (
                            // Decisão 143: reposição em azul; matrícula pausada (férias, trancada) em dourado.
                            <span key={k} className={`block truncate text-[10.5px] leading-[12px] ${n.tipo === "reposicao" ? "font-bold text-info" : n.tipo === "pausa" ? "text-gold italic" : "text-ink-2"}`}>
                              {n.nome}
                            </span>
                          ))}
                      </Bloco>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        )}
      </div>

      {sel && (
        <section id="horario-fixo" className="flex scroll-mb-28 flex-col gap-3 rounded-[24px] border-2 border-brand bg-surface p-4" aria-label="Horário fixo">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold tracking-[0.04em] text-ink-3 uppercase">Toda semana · {DIAS[diaDaSemana(emBrasilia(sel.inicio).data)].nome}</p>
              <p className="text-[17px] font-extrabold">
                {emBrasilia(sel.inicio).hora} às {emBrasilia(sel.fim).hora} · {sel.modalidade}
              </p>
              <p className="text-[15px] text-ink-2">
                {estudio.equipe.find((m) => m.personalId === sel.professorId)?.nome ?? "Sem professor"}
                {sel.tipo === "turma" && ` · ${sel.alunos} de ${sel.vagas} vagas ocupadas`}
              </p>
            </div>
            <button type="button" onClick={() => setTocada(null)} aria-label="Fechar" className="grid size-10 shrink-0 place-items-center rounded-full text-[20px] text-ink-3">
              ×
            </button>
          </div>
          {sel.tipo === "turma" &&
            (sel.nomes.length > 0 ? (
              <ul className="flex flex-col divide-y divide-line text-[15px]" aria-label="Alunos fixos">
                {sel.nomes.map((n, k) => (
                  <li key={k} className="py-2">
                    {n}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] text-ink-3">Nenhum aluno fixo neste horário.</p>
            ))}
          {sel.fila.length > 0 && (
            <p className="text-[15px] text-info">
              <strong>Lista de espera:</strong> {sel.fila.join(", ")}
            </p>
          )}
        </section>
      )}
    </section>
  );
}

/** Na semana, o bloco abre a aula; na agenda permanente, mostra o horário embaixo da grade. */
function Bloco({
  href,
  tocar,
  className,
  children,
  ...resto
}: {
  href: string;
  tocar?: () => void;
  title: string;
  className: string;
  style: React.CSSProperties;
  children: React.ReactNode;
}) {
  if (!tocar)
    return (
      <Link href={href} className={className} {...resto}>
        {children}
      </Link>
    );
  return (
    <button type="button" onClick={tocar} className={className} {...resto}>
      {/* O botão centraliza o texto; aqui ele começa no alto, como na semana. */}
      <span className="absolute inset-0 overflow-hidden px-1.5 py-0.5 text-left">{children}</span>
    </button>
  );
}

function Numero({ rotulo, valor, alerta = false }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="px-3">
      <p className={`letra text-[30px] leading-none tabular-nums ${alerta ? "text-bad" : ""}`}>{valor}</p>
      <p className="mt-0.5 text-[13px] text-ink-3">{rotulo}</p>
    </div>
  );
}
