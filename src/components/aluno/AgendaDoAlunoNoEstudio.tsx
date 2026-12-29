"use client";

import { confirmar } from "@/components/Confirmacao";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  avisarFaltaNoEstudio,
  cancelarAvisoDeVaga,
  desfazerFaltaNoEstudio,
  entrarNaFila,
  entrarNaTurma,
  marcarReposicaoNoEstudio,
  pedirAvisoDeVaga,
  sairDaFila,
  sairDaTurma,
  type AulaNaAgendaDoAluno,
  type EstudioDoAluno,
  type FilaDoAluno,
  type ReposicaoDoAluno,
} from "@/data/aluno-estudio";
import { DIAS, dataCurta, diaDaSemana, emBrasilia, minParaHora, somarDias } from "@/lib/expediente";
import { PX_POR_MIN, emFaixas, faixaDeHorarios, fimEmMinutos, minutoDe } from "@/lib/grade-da-semana";
import { ESTILO_CAIXA } from "../Formulario";
import { Aviso } from "../Formulario";

const mesma = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Agenda do estúdio para o aluno: as turmas da semana com a ocupação (ex.: 4/5), sem nomes.
 * Decisão 132: na mesma grade dos professores; a turma tocada abre embaixo, com as ações.
 * Na turma dele: "Vou faltar" (com antecedência, ganha reposição). Em turma com vaga da mesma
 * modalidade: toque para repor. O professor é avisado; ninguém precisa responder.
 */
export function AgendaDoAlunoNoEstudio({
  estudio,
  aulas,
  reposicoes,
  inicio,
  hoje,
  agora,
  fila = [],
  avisos = [],
  permanente = false,
  abrir,
}: {
  estudio: EstudioDoAluno;
  aulas: AulaNaAgendaDoAluno[];
  reposicoes: ReposicaoDoAluno[];
  /** Decisão 94: as filas de espera do aluno neste estúdio. */
  fila?: FilaDoAluno[];
  /** Decisão 170: aulas em que pediu "me avise se abrir vaga neste dia". */
  avisos?: string[];
  /** Decisão 174: os horários fixos de toda semana: sem datas, só entrar, trocar, sair ou ir para a fila. */
  permanente?: boolean;
  /** Decisão 183: aula que já abre escolhida (o "Avisar falta" do Início). */
  abrir?: string;
  /** Primeiro dia mostrado ("AAAA-MM-DD"). */
  inicio: string;
  hoje: string;
  /** Agora, em milissegundos (vem do servidor). */
  agora: number;
}) {
  const router = useRouter();
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string; aula: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  // Aula tocada: mostra "Entrar na turma" embaixo dela.
  const [escolhida, setEscolhida] = useState<string | null>(abrir ?? null);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  const definido = Object.keys(estudio.funcionamento).length > 0;
  const creditoPara = (modalidade: string) => reposicoes.find((r) => mesma(r.modalidade, modalidade));
  // Decisão 94: as turmas do aluno (para trocar uma por outra) e a escolha "aumentar" ou "trocar".
  const rotulo = (a: AulaNaAgendaDoAluno) => `${DIAS[diaDaSemana(emBrasilia(a.inicio).data)].curto} ${emBrasilia(a.inicio).hora} · ${a.modalidade}`;
  // Decisão 169: "toda terça às 18:00": deixa claro que turma e fila são do horário fixo, não daquele dia.
  const todaSemana = (a: AulaNaAgendaDoAluno) => {
    const { data, hora } = emBrasilia(a.inicio);
    const d = diaDaSemana(data);
    return `${d === 0 || d === 6 ? "todo" : "toda"} ${DIAS[d].nome.toLowerCase()} às ${hora}`;
  };
  const minhasTurmas = [...new Map(aulas.filter((a) => a.minha === "fixa").map((a) => [a.turmaId, rotulo(a)])).entries()];
  const [trocar, setTrocar] = useState("");
  const naFila = (turmaId: string) => fila.find((x) => x.turmaId === turmaId);
  // A turma tocada abre embaixo da grade: rola até ela.
  useEffect(() => {
    if (escolhida) document.getElementById("turma-escolhida")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [escolhida]);

  const entrar = async (a: AulaNaAgendaDoAluno, daFila = false) => {
    const troca = daFila ? null : trocar || null;
    const nomeTroca = minhasTurmas.find(([id]) => id === troca)?.[1];
    if (
      !daFila &&
      !(await confirmar(
        `${nomeTroca ? `Trocar a turma de ${nomeTroca} pela de ${rotulo(a)}` : `Entrar na turma de ${rotulo(a)} toda semana`}? A mensalidade acompanha a partir da próxima.`,
      ))
    )
      return;
    agir(a.id, async () => {
      const r = await entrarNaTurma(a.turmaId, troca);
      if (!r.ok) return r;
      return {
        ok: true,
        texto: r.pendente
          ? "Pedido enviado. A vaga fica guardada para você até a coordenação responder."
          : "Pronto: você está na turma. A coordenação e o professor foram avisados.",
      };
    });
  };
  const esperar = async (a: AulaNaAgendaDoAluno) => {
    const nomeTroca = minhasTurmas.find(([id]) => id === trocar)?.[1];
    if (
      !(await confirmar(
        `Entrar na fila do horário fixo: ${a.modalidade}, ${todaSemana(a)}${nomeTroca ? `, no lugar de ${nomeTroca}` : ""}?${permanente ? "" : ` Não é só para o dia ${dataCurta(emBrasilia(a.inicio).data)}.`} Quando alguém sair da turma, você é avisado e decide se entra.`,
      ))
    )
      return;
    agir(a.id, async () => {
      const r = await entrarNaFila(a.turmaId, trocar || null);
      return r.ok ? { ok: true, texto: `Você é o ${r.posicao}º da fila do horário fixo, ${todaSemana(a)}. Quando abrir vaga, você é avisado e tem 24 h para entrar.` } : r;
    });
  };
  const desistirDaFila = async (a: AulaNaAgendaDoAluno) => {
    if (!(await confirmar(`Sair da fila do horário fixo, ${todaSemana(a)}?`, { perigo: true }))) return;
    agir(a.id, async () => {
      const r = await sairDaFila(a.turmaId);
      return r.ok ? { ok: true, texto: "Você saiu da fila." } : r;
    });
  };
  const largar = async (a: AulaNaAgendaDoAluno) => {
    if (!(await confirmar(`Sair da turma de ${rotulo(a)} toda semana? A mensalidade acompanha a partir da próxima.`, { perigo: true }))) return;
    agir(a.id, async () => {
      const r = await sairDaTurma(a.turmaId);
      if (!r.ok) return r;
      return {
        ok: true,
        texto: r.pendente ? "Pedido enviado. Você é avisado quando a coordenação responder." : "Você saiu da turma. A coordenação e o professor foram avisados.",
      };
    });
  };

  const agir = (aula: string, fazer: () => Promise<{ ok: true; texto: string } | { ok: false; erro: string }>) =>
    iniciar(async () => {
      const r = await fazer();
      setAviso(r.ok ? { tipo: "ok", texto: r.texto, aula } : { tipo: "erro", texto: r.erro, aula });
      if (r.ok) router.refresh();
    });

  const faltar = async (a: AulaNaAgendaDoAluno) => {
    const noPrazo = Date.parse(a.inicio) - agora >= estudio.faltaH * 3_600_000;
    const pergunta =
      a.minha === "reposicao"
        ? noPrazo
          ? "Desmarcar a reposição? Ela volta para você usar em outra aula."
          : `Faltam menos de ${estudio.faltaH} h: se desmarcar agora, você perde esta reposição. Desmarcar mesmo assim?`
        : noPrazo
          ? `Avisar que vai faltar? Você ganha uma reposição de ${a.modalidade} (vale ${estudio.validadeDias === 0 ? "até o fim do mês" : `${estudio.validadeDias} dias`}).`
          : `Faltam menos de ${estudio.faltaH} h: a falta é avisada ao professor, mas não gera reposição. Avisar mesmo assim?`;
    if (!(await confirmar(pergunta))) return;
    agir(a.id, async () => {
      const r = await avisarFaltaNoEstudio(a.id);
      if (!r.ok) return r;
      return {
        ok: true,
        texto: !r.fixo
          ? r.credito
            ? "Reposição desmarcada. Ela está livre de novo."
            : "Falta avisada."
          : r.credito
            ? `Falta avisada. Você ganhou uma reposição de ${a.modalidade}.`
            : "Falta avisada ao professor.",
      };
    });
  };

  const repor = (a: AulaNaAgendaDoAluno) => {
    const credito = creditoPara(a.modalidade);
    if (!credito)
      return setAviso({
        tipo: "erro",
        aula: a.id,
        texto: `Você não tem reposição de ${a.modalidade}. Avise a falta numa aula sua com ${estudio.faltaH} h de antecedência para ganhar uma.`,
      });
    if (Date.parse(a.inicio) - agora < estudio.marcarH * 3_600_000)
      return setAviso({ tipo: "erro", aula: a.id, texto: `Marque com pelo menos ${estudio.marcarH} h de antecedência.` });
    agir(a.id, async () => {
      const r = await marcarReposicaoNoEstudio(a.id);
      return r.ok ? { ok: true, texto: "Reposição marcada. O professor já foi avisado." } : r;
    });
  };

  // Decisão 132: a mesma grade dos professores e da coordenação (dias lado a lado, cada turma na
  // altura do horário), sem os nomes dos alunos: só as vagas ocupadas e o total de cada turma.
  const colunas = dias
    .map((d) => ({ data: d, nome: DIAS[diaDaSemana(d)], aberto: estudio.funcionamento[diaDaSemana(d)], doDia: aulas.filter((a) => emBrasilia(a.inicio).data === d) }))
    .filter((c) => !definido || c.aberto || c.doDia.length > 0);
  const { de, ate, altura, horas } = faixaDeHorarios(
    colunas.map((c) => c.aberto),
    aulas,
  );
  const sel = aulas.find((a) => a.id === escolhida) ?? null;
  const escolher = (id: string) => {
    setAviso(null);
    setEscolhida(escolhida === id ? null : id);
  };

  return (
    <>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-2" aria-label="Legenda">
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-[4px] border-[1.5px] border-estudio bg-estudio-soft" /> Sua aula
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-[4px] border-[1.5px] border-line bg-surface" /> Com vaga
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-[4px] border-[1.5px] border-gold bg-gold-soft" /> Lotada
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-info" /> Lista de espera
        </li>
      </ul>

      <div className="max-h-[calc(100dvh-120px)] isolate overflow-auto rounded-[24px] border border-line bg-surface">
        <div className="grid" style={{ gridTemplateColumns: `44px repeat(${colunas.length}, minmax(92px, 1fr))` }}>
          <div className="sticky top-0 left-0 z-30 border-b border-line bg-surface" />
          {colunas.map((c) => (
            <div
              key={c.data}
              className={`sticky top-0 z-20 flex flex-col items-center border-b border-l border-line bg-surface py-2 text-[13px] font-bold ${c.data === hoje ? "text-brand" : "text-ink"}`}
            >
              <span>{!permanente && c.data === hoje ? "Hoje" : c.nome.curto}</span>
              {!permanente && <span className="text-[12px] font-semibold text-ink-3">{dataCurta(c.data)}</span>}
            </div>
          ))}

          <div className="sticky left-0 z-10 bg-surface" style={{ height: altura }}>
            {horas.map((h) => (
              <span key={h} className={`absolute right-1.5 text-[11.5px] text-ink-3 ${h === de ? "translate-y-0.5" : "-translate-y-1/2"}`} style={{ top: (h - de) * PX_POR_MIN }}>
                {minParaHora(h)}
              </span>
            ))}
          </div>

          {colunas.map((c) => {
            const faixas = emFaixas(c.doDia, fimEmMinutos);
            return (
              <div key={c.data} className="relative border-l border-line" style={{ height: altura }}>
                {c.aberto && c.aberto.inicio > de && <div className="absolute inset-x-0 top-0 bg-surface-2" style={{ height: (c.aberto.inicio - de) * PX_POR_MIN }} />}
                {c.aberto && c.aberto.fim < ate && <div className="absolute inset-x-0 bottom-0 bg-surface-2" style={{ height: (ate - c.aberto.fim) * PX_POR_MIN }} />}
                {horas.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-line/60" style={{ top: (h - de) * PX_POR_MIN }} />
                ))}
                {c.doDia.map((a) => {
                  const ini = minutoDe(a.inicio);
                  const fimA = Math.max(ini + 30, fimEmMinutos(a));
                  const { faixa, total } = faixas.get(a.id) ?? { faixa: 0, total: 1 };
                  const passou = Date.parse(a.inicio) <= agora;
                  const lotada = a.ocupadas >= a.vagas;
                  const minha = a.minha !== null && !a.aviseiFalta;
                  const tom =
                    a.cancelada || passou
                      ? "border-line bg-surface-2 text-ink-3"
                      : minha
                        ? "border-estudio bg-estudio-soft text-estudio"
                        : lotada
                          ? "border-gold bg-gold-soft text-ink"
                          : "border-line bg-surface text-ink";
                  return (
                    <button
                      key={a.id}
                      type="button"
                      aria-pressed={escolhida === a.id}
                      aria-label={`${emBrasilia(a.inicio).hora}, ${a.modalidade}: ${a.ocupadas} de ${a.vagas} vagas ocupadas`}
                      onClick={() => escolher(a.id)}
                      className={`absolute z-[5] flex flex-col overflow-hidden rounded-[8px] border border-l-[3px] px-1.5 py-0.5 text-left text-[12px] leading-tight ${tom} ${
                        escolhida === a.id ? "ring-2 ring-brand" : ""
                      } ${a.cancelada ? "line-through" : ""}`}
                      style={{
                        top: (ini - de) * PX_POR_MIN + 2,
                        height: (fimA - ini) * PX_POR_MIN - 4,
                        left: `calc(${(faixa / total) * 100}% + ${total > 1 ? 1 : 4}px)`,
                        width: `calc(${100 / total}% - ${total > 1 ? 2 : 7}px)`,
                      }}
                    >
                      <span className="flex items-center gap-1">
                        <span className="min-w-0 flex-1 truncate font-bold">{a.modalidade}</span>
                        <span className={`shrink-0 font-extrabold tabular-nums ${lotada && !passou ? "text-gold" : ""}`}>
                          {a.ocupadas}/{a.vagas}
                        </span>
                      </span>
                      <span className="truncate text-[11px] font-semibold opacity-85">
                        {a.cancelada ? "Cancelada" : a.minha && a.aviseiFalta ? "Falta avisada" : a.minha === "reposicao" ? "Reposição" : (a.professor ?? "")}
                      </span>
                      {!a.cancelada && a.naFila > 0 && (
                        <span className="flex items-center gap-0.5 py-0.5" aria-hidden="true">
                          {Array.from({ length: Math.min(a.naFila, 5) }, (_, k) => (
                            <span key={k} className="size-1.5 shrink-0 rounded-full bg-info" />
                          ))}
                          {a.naFila > 5 && <span className="text-[10px] font-bold text-info">+{a.naFila - 5}</span>}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {sel ? (
        <TurmaEscolhida key={sel.id}>{detalhe(sel)}</TurmaEscolhida>
      ) : (
        <p className="text-[13px] text-ink-3">{permanente ? "Toque numa turma para entrar, trocar de horário ou ir para a lista de espera." : "Toque numa turma para ver as vagas, repor, avisar falta ou entrar na lista de espera."}</p>
      )}
    </>
  );

  function detalhe(a: AulaNaAgendaDoAluno) {
    const passou = Date.parse(a.inicio) <= agora;
    const lotada = a.ocupadas >= a.vagas;
    const minha = a.minha !== null;
    const podeRepor = !permanente && !minha && !passou && !lotada && !a.cancelada && !!creditoPara(a.modalidade);
    // Decisão 170: aula cheia e o aluno tem reposição que vale nesse dia: pede o aviso só dessa aula.
    const dataDela = emBrasilia(a.inicio).data;
    const podeAvisar =
      !permanente &&
      !minha &&
      lotada &&
      !a.cancelada &&
      Date.parse(a.inicio) - agora >= estudio.marcarH * 3_600_000 &&
      reposicoes.some((r) => mesma(r.modalidade, a.modalidade) && r.validoAte >= dataDela);
    const tocavel = !minha && !passou && !a.cancelada;
    const filaMinha = naFila(a.turmaId);
    const livres = Math.max(0, a.vagas - a.ocupadas);
    const situacao = a.cancelada
      ? "Cancelada"
      : a.minha === "fixa"
        ? a.aviseiFalta
          ? "Sua turma · falta avisada"
          : "Sua turma"
        : a.minha === "reposicao"
          ? a.aviseiFalta
            ? "Reposição · falta avisada"
            : "Sua reposição"
          : passou
            ? "Já aconteceu"
            : lotada
              ? "Lotada"
              : `${livres} ${livres === 1 ? "vaga livre" : "vagas livres"}`;
    return (
      <>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold tracking-[0.04em] text-ink-3 uppercase">
              {permanente ? `Toda semana · ${DIAS[diaDaSemana(emBrasilia(a.inicio).data)].nome}` : `${DIAS[diaDaSemana(emBrasilia(a.inicio).data)].nome} · ${dataCurta(emBrasilia(a.inicio).data)}`}
            </p>
            <p className="text-[17px] font-extrabold">
              {emBrasilia(a.inicio).hora} às {emBrasilia(a.fim).hora} · {a.modalidade}
            </p>
            <p className="text-[15px] text-ink-2">
              {[a.professor && `Com ${a.professor}`, `${a.ocupadas} de ${a.vagas} vagas ocupadas`].filter(Boolean).join(" · ")}
            </p>
            <p className={`mt-0.5 text-[15px] font-bold ${minha && !a.aviseiFalta ? "text-estudio" : lotada && !passou ? "text-gold" : "text-ink-2"}`}>
              {situacao}
              {a.naFila > 0 && !a.cancelada && <span className="font-semibold text-info"> · {a.naFila} na lista de espera</span>}
            </p>
          </div>
          <button type="button" onClick={() => setEscolhida(null)} aria-label="Fechar" className="grid size-10 shrink-0 place-items-center rounded-full text-[20px] text-ink-3">
            ×
          </button>
        </div>
        {tocavel && (
          <div className="flex flex-col gap-2">
            {podeRepor && (
              <>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => repor(a)}
                  className="min-h-11 rounded-full bg-brand px-3 text-[15px] font-bold text-brand-ink"
                >
                  {ocupado ? "Entrando…" : "Repor nesta aula"}
                </button>
                <span className="text-[13px] text-ink-3">Usa uma reposição de {a.modalidade}, só neste dia.</span>
              </>
            )}
            {podeAvisar && (
              <div className="flex flex-col gap-1.5 border-b border-line pb-3">
                <span className="text-[15px] font-bold text-ink-2">Só no dia {dataCurta(dataDela)}</span>
                {avisos.includes(a.id) ? (
                  <div className="flex flex-col gap-1.5 rounded-[16px] bg-brand-soft p-2.5 text-[13px]">
                    <span className="text-[15px] font-bold text-brand">Você será avisado se abrir vaga neste dia.</span>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() =>
                        agir(a.id, async () => {
                          const r = await cancelarAvisoDeVaga(a.id);
                          return r.ok ? { ok: true, texto: "Aviso cancelado." } : r;
                        })
                      }
                      className="min-h-10 self-start font-bold text-bad"
                    >
                      Não quero mais o aviso
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() =>
                        agir(a.id, async () => {
                          const r = await pedirAvisoDeVaga(a.id);
                          return r.ok ? { ok: true, texto: "Combinado. Se abrir vaga, você é avisado: quem marcar primeiro fica com ela." } : r;
                        })
                      }
                      className="min-h-11 rounded-full bg-brand px-3 text-[15px] font-bold text-brand-ink"
                    >
                      Me avise se abrir vaga neste dia
                    </button>
                    <span className="text-[13px] text-ink-3">Para usar sua reposição de {a.modalidade}. Quem marcar primeiro fica com a vaga.</span>
                  </>
                )}
              </div>
            )}
            {a.livres != null &&
              (filaMinha ? (
                <div className="flex flex-col gap-1.5 rounded-[16px] bg-info-soft p-2.5 text-[13px]">
                  {filaMinha.situacao === "oferecida" ? (
                    <>
                      <span className="font-bold text-info">
                        Abriu vaga para você, {todaSemana(a)}!
                        {filaMinha.expiraEm && ` Entre até ${dataCurta(emBrasilia(filaMinha.expiraEm).data)} às ${emBrasilia(filaMinha.expiraEm).hora}.`}
                      </span>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => entrar(a, true)}
                        className="min-h-11 rounded-full bg-brand px-3 text-[15px] font-bold text-brand-ink"
                      >
                        Entrar na turma
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-[15px] font-bold text-info">
                        Você é o {filaMinha.posicao}º da fila do horário fixo: {todaSemana(a)}.
                      </span>
                      <span className="text-ink-2">Vale para todas as semanas{permanente ? "" : `, não só para o dia ${dataCurta(emBrasilia(a.inicio).data)}`}.</span>
                    </>
                  )}
                  <button type="button" disabled={ocupado} onClick={() => desistirDaFila(a)} className="self-start font-bold text-bad">
                    Sair da fila
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[15px] font-bold text-ink-2">Horário fixo: {todaSemana(a)}</span>
                  {minhasTurmas.length > 0 && (
                    <select value={trocar} onChange={(e) => setTrocar(e.target.value)} className={ESTILO_CAIXA} aria-label="Aumentar ou trocar">
                      <option value="">Aumentar: mais esta turma</option>
                      {minhasTurmas.map(([id, nome]) => (
                        <option key={id} value={id}>
                          Trocar pela de {nome}
                        </option>
                      ))}
                    </select>
                  )}
                  {a.livres > 0 ? (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => entrar(a)}
                      className="min-h-11 rounded-full border border-brand bg-surface px-3 text-[15px] font-bold text-brand"
                    >
                      {trocar ? "Trocar de turma" : "Entrar nesta turma"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => esperar(a)}
                      className="min-h-11 rounded-full border border-info bg-surface px-3 text-[15px] font-bold text-info"
                    >
                      Entrar na fila do horário fixo
                    </button>
                  )}
                  {a.livres <= 0 && (
                    <span className="text-[13px] text-ink-3">
                      A turma está cheia. A fila é para ter este horário todas as semanas{permanente ? "" : `, não só no dia ${dataCurta(emBrasilia(a.inicio).data)}`}.
                    </span>
                  )}
                </div>
              ))}
          </div>
        )}
        {minha && !passou && !a.cancelada && (!permanente || minhasTurmas.length > 1) && (
          <div className="flex gap-3 text-[15px] font-semibold">
            {a.minha === "fixa" && minhasTurmas.length > 1 && (
              <button type="button" disabled={ocupado} onClick={() => largar(a)} className="order-last ml-auto min-h-10 text-ink-3">
                Sair desta turma
              </button>
            )}
            {permanente ? null : !a.aviseiFalta ? (
              <button type="button" disabled={ocupado} onClick={() => faltar(a)} className="min-h-10 text-bad">
                {a.minha === "reposicao" ? "Desmarcar reposição" : "Vou faltar"}
              </button>
            ) : (
              a.minha === "fixa" && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() =>
                    agir(a.id, async () => {
                      const r = await desfazerFaltaNoEstudio(a.id);
                      return r.ok ? { ok: true, texto: "Pronto: você continua na aula." } : r;
                    })
                  }
                  className="min-h-10 text-brand"
                >
                  Desfazer: vou à aula
                </button>
              )
            )}
          </div>
        )}
        {aviso?.aula === a.id && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      </>
    );
  }
}

/** Decisão 132: o que dá para fazer na turma tocada, embaixo da grade. */
function TurmaEscolhida({ children }: { children: React.ReactNode }) {
  return (
    <section id="turma-escolhida" className="flex scroll-mb-28 flex-col gap-3 rounded-[24px] border-2 border-brand bg-surface p-4" aria-label="Turma escolhida">
      {children}
    </section>
  );
}
