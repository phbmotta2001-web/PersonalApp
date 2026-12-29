"use client";

import { CampoDeData, CampoDeHora } from "@/components/Escolhas";
import { confirmar } from "@/components/Confirmacao";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  descontarAula,
  desistirRemarcacao,
  livresNoDia,
  turmaNoHorario,
  manterAula,
  marcarAula,
  pedirRemarcacao,
  remarcarAula,
  responderPedido,
  sugerirHorario,
  type DetalheDaAula,
} from "@/data/aulas";
import {
  avisouComAntecedencia,
  COR_SITUACAO,
  naoAcontece,
  ROTULO_ORIGEM,
  ROTULO_SITUACAO,
  situacaoEfetiva,
  textoDeHoras,
} from "@/lib/aula";
import { emBrasilia, minParaHora, opcoesDeHora } from "@/lib/expediente";
import { centavosParaReais, textoDaAula } from "@/lib/matricula";
import { Aviso, ESTILO_BOTAO_PRINCIPAL, ESTILO_BOTAO_SECUNDARIO, ESTILO_CAIXA } from "../Formulario";
import { Icone } from "../Icone";
import { Interruptor } from "../Interruptor";

type Painel = null | "cancelar" | "remarcar";

/** Uma aula: o que aconteceu com ela (dada, falta, cancelada) e remarcar. */
export function AcoesDaAula({
  aula,
  antecedenciaH,
  agora,
}: {
  aula: DetalheDaAula;
  antecedenciaH: number;
  /** Instante (ISO) em que a página foi montada no servidor. */
  agora: string;
}) {
  const router = useRouter();
  const [painel, setPainel] = useState<Painel>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  const efetiva = situacaoEfetiva(aula.situacao, aula.fim, new Date(agora));
  const jaComecou = Date.parse(aula.inicio) <= Date.parse(agora);
  const marcadaAMao = aula.situacao !== "agendada" && aula.situacao !== "confirmada";
  const duracao = Math.round((Date.parse(aula.fim) - Date.parse(aula.inicio)) / 60_000);
  const primeiro = aula.nome.split(" ")[0];
  // Pedido de remarcação que o personal fez e o aluno ainda não respondeu.
  const meuPedido =
    aula.remarcadaPara?.situacao === "pendente" && aula.remarcadaPara.propostaPor === "personal" ? aula.remarcadaPara : null;
  const decidir = aula.recusaRemarcacao && !jaComecou && (aula.situacao === "agendada" || aula.situacao === "confirmada");

  const executar = (acao: () => Promise<{ ok: boolean; erro?: string }>, depois?: () => void) =>
    iniciar(async () => {
      setErro(null);
      try {
        const r = await acao();
        if (!r.ok) return setErro(r.erro ?? "Não foi possível salvar.");
        setPainel(null);
        depois?.();
        router.refresh();
      } catch {
        setErro("Não foi possível salvar agora. Confira sua internet.");
      }
    });

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-2 pb-6">
      <section className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-ink-3">{ROTULO_ORIGEM[aula.origem]}</p>
            {aula.vinculoId ? (
              <Link href={`/agenda/alunos/${aula.vinculoId}`} className="text-[20px] font-extrabold hover:text-brand">
                {aula.nome}
              </Link>
            ) : (
              <p className="text-[20px] font-extrabold">{aula.nome}</p>
            )}
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-bold ${COR_SITUACAO[efetiva]}`}>
            {ROTULO_SITUACAO[efetiva].split(" (")[0]}
          </span>
        </div>
        <p className={`text-[17px] font-semibold ${naoAcontece(efetiva) ? "text-ink-3 line-through" : ""}`}>
          {textoDaAula(aula.inicio, aula.local)}
        </p>
        <p className="text-[13px] text-ink-3">
          {emBrasilia(aula.inicio).hora} às {emBrasilia(aula.fim).hora} · {duracao} min
        </p>
        {efetiva !== aula.situacao && efetiva === "realizada" && (
          <p className="text-[13px] text-ink-3">Passou sem marcação, então conta como dada.</p>
        )}
        {aula.situacao === "cancelada_com_aviso" && (
          <p className="text-[13px] text-ink-3">
            {aula.porFeriado
              ? "Cancelada sozinha: feriado em que você não trabalha."
              : `Cancelada ${aula.canceladaPor === "personal" ? "por você" : "pelo aluno, com antecedência"}.`}{" "}
            {primeiro} ganhou uma reposição{jaComecou ? "." : ", guardada até o horário desta aula passar."}
          </p>
        )}
        {aula.situacao === "cancelada_em_cima" && !aula.descontada && (
          <p className="text-[13px] text-ink-3">Cancelada {aula.canceladaPor === "personal" ? "por você" : "pelo aluno em cima da hora"}: conta como dada, sem reposição.</p>
        )}
        {/* Decisão 166: aula descontada na próxima mensalidade. */}
        {aula.descontada != null && (aula.situacao === "cancelada_com_aviso" || aula.situacao === "cancelada_em_cima") && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-[15px] font-semibold text-ok">{centavosParaReais(aula.descontada)} de desconto na próxima mensalidade.</p>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => executar(() => descontarAula(aula.id, false))}
              className="text-[13px] font-semibold text-ink-3 underline disabled:opacity-60"
            >
              Desfazer desconto
            </button>
          </div>
        )}
        {aula.remarcadaPara && !meuPedido && (
          <Link href={`/agenda/aula/${aula.remarcadaPara.id}`} className="text-[15px] font-semibold text-brand">
            {aula.situacao === "remarcada" ? "Remarcada para" : "Pedido de troca para"}{" "}
            {textoDaAula(aula.remarcadaPara.inicio, null)} ›
          </Link>
        )}
        {aula.remarcadaDe && (
          <Link href={`/agenda/aula/${aula.remarcadaDe.id}`} className="text-[13px] text-ink-3">
            {aula.situacao === "pendente" ? "Pedido para trocar a aula de" : "Remarcada de"}{" "}
            {textoDaAula(aula.remarcadaDe.inicio, null)}
          </Link>
        )}
      </section>

      <Aviso>{erro}</Aviso>

      {meuPedido && (
        <section className="flex flex-col gap-2 rounded-[24px] bg-gold-soft p-4 text-gold">
          <p className="text-[15px]">
            Você pediu para remarcar para <strong>{textoDaAula(meuPedido.inicio, null)}</strong>. Aguardando {primeiro}{" "}
            responder; até lá, a aula continua neste horário.
          </p>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => executar(() => desistirRemarcacao(meuPedido.id))}
            className="self-start text-[15px] font-bold underline"
          >
            Desistir do pedido
          </button>
        </section>
      )}

      {decidir && (
        <section className="flex flex-col gap-3 rounded-[24px] border-2 border-gold bg-gold-soft p-4">
          <p className="text-[15px] text-gold">
            <strong>{primeiro} não aceitou remarcar.</strong> A aula continua marcada neste horário. O que você prefere?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={ocupado}
              onClick={() => executar(() => marcarAula(aula.id, "cancelada_com_aviso", "personal"))}
              className="flex min-h-12 items-center justify-center rounded-full bg-bad px-3 text-[15px] font-bold text-white disabled:opacity-60"
            >
              Cancelar aula
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => executar(() => manterAula(aula.id))}
              className={ESTILO_BOTAO_SECUNDARIO}
            >
              Manter aula
            </button>
          </div>
          <p className="text-[13px] text-gold">Cancelando, {primeiro} ganha uma reposição e é avisado.</p>
        </section>
      )}

      {aula.situacao === "pendente" &&
        (aula.propostaPor === "personal" ? (
          <p className="rounded-[16px] bg-gold-soft p-3 text-[15px] text-gold">
            Você sugeriu este horário. Aguardando {primeiro} aceitar ou recusar. Sem resposta, o pedido expira 2 horas antes.
          </p>
        ) : (
          <Pedido
            aula={aula}
            ocupado={ocupado}
            onAceitar={() => executar(() => responderPedido(aula.id, true))}
            onRecusar={(motivo) => executar(() => responderPedido(aula.id, false, motivo))}
            onSugerir={(data, inicioMin) => executar(() => sugerirHorario(aula.id, data, inicioMin))}
            duracao={duracao}
          />
        ))}

      {aula.situacao === "recusada" && (
        <p className="rounded-[16px] bg-surface-2 p-3 text-[15px] text-ink-2">
          Pedido recusado{aula.resposta ? `: ${aula.resposta}` : "."} O horário ficou livre e, se era reposição, ela voltou para{" "}
          {primeiro}.
        </p>
      )}

      {!["remarcada", "pendente", "recusada"].includes(aula.situacao) && (
        <>
          {/* Aula que já passou: só as exceções (falta) ou desfazer. */}
          {jaComecou && !marcadaAMao && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={ocupado}
                onClick={() => executar(() => marcarAula(aula.id, "falta"))}
                className={ESTILO_BOTAO_SECUNDARIO}
              >
                Marcar falta
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => executar(() => marcarAula(aula.id, "realizada"))}
                className={ESTILO_BOTAO_SECUNDARIO}
              >
                <Icone nome="certo" className="size-4" /> Confirmar dada
              </button>
            </div>
          )}

          {marcadaAMao && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => executar(() => marcarAula(aula.id, "agendada"))}
              className={ESTILO_BOTAO_SECUNDARIO}
            >
              {aula.situacao === "realizada" ? "Desfazer a confirmação" : `Desfazer (${jaComecou ? "volta a contar como dada" : "volta a ficar marcada"})`}
            </button>
          )}
          {/* Decisão 183: confirmou por engano: troca direto para falta. */}
          {jaComecou && aula.situacao === "realizada" && (
            <button type="button" disabled={ocupado} onClick={() => executar(() => marcarAula(aula.id, "falta"))} className={ESTILO_BOTAO_SECUNDARIO}>
              Na verdade, {primeiro} faltou
            </button>
          )}

          {!marcadaAMao && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPainel(painel === "cancelar" ? null : "cancelar")}
                aria-expanded={painel === "cancelar"}
                className={`${ESTILO_BOTAO_SECUNDARIO} ${painel === "cancelar" ? "border-ink" : ""}`}
              >
                {jaComecou ? "Foi cancelada" : "Cancelar"}
              </button>
              {!jaComecou && !meuPedido && (
                <button
                  type="button"
                  onClick={() => setPainel(painel === "remarcar" ? null : "remarcar")}
                  aria-expanded={painel === "remarcar"}
                  className={`${ESTILO_BOTAO_SECUNDARIO} ${painel === "remarcar" ? "border-ink" : ""}`}
                >
                  Remarcar
                </button>
              )}
            </div>
          )}

          {painel === "cancelar" && (
            <Cancelar
              aula={aula}
              antecedenciaH={antecedenciaH}
              agora={agora}
              ocupado={ocupado}
              onConfirmar={(situacao, por, descontar) =>
                executar(async () => {
                  const r = await marcarAula(aula.id, situacao, por);
                  return r.ok && descontar ? descontarAula(aula.id, true) : r;
                })
              }
            />
          )}
          {painel === "remarcar" && (
            <Remarcar
              aula={aula}
              duracao={duracao}
              ocupado={ocupado}
              podePedir={aula.alunoComApp}
              onConfirmar={(data, inicioMin, modo) =>
                  iniciar(async () => {
                      setErro(null);
                      try {
                        // Decisão 183: avisa se o horário escolhido bate com uma turma do estúdio.
                        const turma = await turmaNoHorario(data, inicioMin, duracao);
                        if (turma && !(await confirmar(`Você já tem aula nesse horário: ${turma}. Remarcar mesmo assim?`))) return;
                        if (modo === "pedir") {
                          const p = await pedirRemarcacao(aula.id, data, inicioMin);
                          if (!p.ok) return setErro(p.erro);
                          setPainel(null);
                          return router.refresh();
                        }
                        const r = await remarcarAula(aula.id, data, inicioMin);
                        if (!r.ok) return setErro(r.erro);
                        router.replace(`/agenda/calendario?dia=${data}`);
                        router.refresh();
                      } catch {
                        setErro("Não foi possível remarcar agora. Confira sua internet.");
                      }
                    })
              }
            />
          )}
        </>
      )}
    </div>
  );
}

function Cancelar({
  aula,
  antecedenciaH,
  agora,
  ocupado,
  onConfirmar,
}: {
  aula: DetalheDaAula;
  antecedenciaH: number;
  agora: string;
  ocupado: boolean;
  onConfirmar: (situacao: "cancelada_com_aviso" | "cancelada_em_cima", por: "aluno" | "personal", descontar: boolean) => void;
}) {
  const [por, setPor] = useState<"aluno" | "personal">("aluno");
  // Sugestão pelo relógio de agora; o personal corrige se o aviso chegou antes.
  const noPrazo = avisouComAntecedencia(aula.inicio, antecedenciaH, new Date(agora));
  // Decisão 156: "Dar reposição" vem ligado se o aluno avisou no prazo ou se foi você; dá para mudar (exceções).
  const [dar, setDar] = useState(noPrazo);
  // Decisão 166: no lugar da reposição, descontar a aula na próxima mensalidade.
  const [descontar, setDescontar] = useState(false);
  const primeiro = aula.nome.split(" ")[0];
  const prazo = textoDeHoras(antecedenciaH);

  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4">
      <p className="text-[15px] font-bold text-ink-2">Quem cancelou?</p>
      <div className="grid grid-cols-2 gap-2">
        {(["aluno", "personal"] as const).map((q) => (
          <button
            key={q}
            type="button"
            aria-pressed={por === q}
            onClick={() => {
              setPor(q);
              setDar(!descontar && (q === "personal" || noPrazo));
            }}
            className={`min-h-11 rounded-full border text-[15px] font-bold ${por === q ? "border-ink bg-ink text-app" : "border-line"}`}
          >
            {q === "aluno" ? primeiro : "Eu"}
          </button>
        ))}
      </div>

      <Interruptor
        ligado={dar}
        mudar={(v) => {
          setDar(v);
          if (v) setDescontar(false);
        }}
        titulo="Dar reposição"
        texto={
          dar
            ? `${primeiro} ganha uma reposição, válida até o próximo vencimento da mensalidade.`
            : por === "aluno" && !noPrazo
              ? `Avisou com menos de ${prazo}: conta como aula dada. Ligue se for uma exceção.`
              : "Sem reposição: conta como aula dada."
        }
      />

      {aula.valorDesconto != null && (
        <button
          type="button"
          aria-pressed={descontar}
          onClick={() => {
            setDescontar(!descontar);
            if (!descontar) setDar(false);
          }}
          className={`flex min-h-14 w-full flex-col items-center justify-center rounded-[20px] border-2 px-4 py-2 text-center ${
            descontar ? "border-ok bg-ok-soft text-ok" : "border-line bg-surface text-ink"
          }`}
        >
          <span className="flex items-center gap-2 text-[16px] font-extrabold">
            {descontar && <Icone nome="certo" className="size-4" />}
            Descontar na próxima mensalidade
          </span>
          <span className={`text-[13px] ${descontar ? "font-semibold" : "text-ink-3"}`}>
            {descontar
              ? `${centavosParaReais(aula.valorDesconto)} a menos na próxima mensalidade de ${primeiro}.`
              : `O valor de uma aula: ${centavosParaReais(aula.valorDesconto)}.`}
          </span>
        </button>
      )}

      <button
        type="button"
        disabled={ocupado}
        onClick={() => onConfirmar(dar ? "cancelada_com_aviso" : "cancelada_em_cima", por, descontar)}
        className="flex min-h-12 w-full items-center justify-center rounded-full bg-bad px-[18px] font-bold text-white disabled:opacity-60"
      >
        {ocupado ? "Salvando…" : "Confirmar cancelamento"}
      </button>
    </section>
  );
}

function Remarcar({
  aula,
  duracao,
  ocupado,
  onConfirmar,
  rotulo = "Remarcar para",
  podePedir = false,
}: {
  aula: DetalheDaAula;
  duracao: number;
  ocupado: boolean;
  onConfirmar: (data: string, inicioMin: number, modo: "pedir" | "direto") => void;
  /** Texto do botão antes da data: "Remarcar para", "Sugerir". */
  rotulo?: string;
  /** Aluno com app: dá para pedir a ele (decisão de 28/10/2026) ou remarcar direto. */
  podePedir?: boolean;
}) {
  const [modo, setModo] = useState<"pedir" | "direto">(podePedir ? "pedir" : "direto");
  const primeiro = aula.nome.split(" ")[0];
  const [data, setData] = useState(emBrasilia(aula.inicio).data);
  const [hora, setHora] = useState<number | null>(null);
  const [livres, setLivres] = useState<number[] | null>(null);

  useEffect(() => {
    let atual = true;
    livresNoDia(data, duracao, aula.id).then((l) => {
      if (atual) setLivres(l);
    });
    return () => {
      atual = false;
    };
  }, [data, duracao, aula.id]);

  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4">
      {podePedir && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Como remarcar">
            {(["pedir", "direto"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={modo === m}
                onClick={() => setModo(m)}
                className={`min-h-11 rounded-full border px-2 text-[15px] font-bold ${modo === m ? "border-ink bg-ink text-app" : "border-line"}`}
              >
                {m === "pedir" ? `Pedir a ${primeiro}` : "Já combinamos"}
              </button>
            ))}
          </div>
          <p className="text-[13px] text-ink-3">
            {modo === "pedir"
              ? `${primeiro} recebe o pedido e aceita ou recusa. Até lá, a aula fica no horário de agora.`
              : `A aula muda de horário agora. Use quando você já combinou com ${primeiro}.`}
          </p>
        </div>
      )}
      <label htmlFor="rem-data" className="text-[15px] font-bold text-ink-2">
        Para qual dia?
      </label>
      <CampoDeData rotulo="Para qual dia?" valor={data} mudar={(v) => {
          setData(v);
          setHora(null);
          setLivres(null);
        }} />
      <p className="text-[15px] font-bold text-ink-2">Seus horários livres</p>
      {livres === null ? (
        <p className="text-[13px] text-ink-3">Carregando…</p>
      ) : livres.length === 0 ? (
        <p className="text-[13px] text-ink-3">Nenhum horário livre neste dia. Escolha outro dia ou um horário abaixo.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {livres.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={hora === m}
              onClick={() => setHora(m)}
              className={`min-h-11 rounded-lg px-3 text-[15px] font-bold tabular-nums ${hora === m ? "bg-ink text-app" : "bg-brand-soft text-brand"}`}
            >
              {minParaHora(m)}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 text-[13px] text-ink-3">
        Outro horário:
        <CampoDeHora compacto rotulo="Outro horário" vazio="—" valor={hora} opcoes={opcoesDeHora(0, 1440 - duracao)} mudar={setHora} />
      </div>
      <button
        type="button"
        disabled={hora === null || ocupado}
        onClick={() => hora !== null && onConfirmar(data, hora, modo)}
        className={ESTILO_BOTAO_PRINCIPAL}
      >
        {ocupado
          ? "Enviando…"
          : hora === null
            ? "Escolha o horário"
            : `${modo === "pedir" ? "Pedir para" : rotulo} ${data.slice(8, 10)}/${data.slice(5, 7)} às ${minParaHora(hora)}`}
      </button>
    </section>
  );
}

/** Pedido do aluno: aceitar, recusar (com motivo) ou sugerir outro horário. */
function Pedido({
  aula,
  duracao,
  ocupado,
  onAceitar,
  onRecusar,
  onSugerir,
}: {
  aula: DetalheDaAula;
  duracao: number;
  ocupado: boolean;
  onAceitar: () => void;
  onRecusar: (motivo: string) => void;
  onSugerir: (data: string, inicioMin: number) => void;
}) {
  const [modo, setModo] = useState<null | "recusar" | "sugerir">(null);
  const [motivo, setMotivo] = useState("");
  const primeiro = aula.nome.split(" ")[0];
  const tipo = aula.remarcadaDe ? "remarcar a aula" : "uma reposição";

  return (
    <section className="flex flex-col gap-3 rounded-[24px] border-2 border-gold bg-surface p-4">
      <p className="text-[15px]">
        <strong>{primeiro}</strong> pediu {tipo} para este horário.
        {aula.remarcadaDe && " A aula original continua marcada até você aceitar."}
      </p>
      <p className="text-[13px] text-ink-3">Sem resposta, o pedido expira 2 horas antes do horário.</p>
      <button type="button" disabled={ocupado} onClick={onAceitar} className={ESTILO_BOTAO_PRINCIPAL}>
        <Icone nome="certo" className="size-4" /> {ocupado ? "Salvando…" : "Aceitar"}
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-expanded={modo === "sugerir"}
          onClick={() => setModo(modo === "sugerir" ? null : "sugerir")}
          className={`${ESTILO_BOTAO_SECUNDARIO} ${modo === "sugerir" ? "border-ink" : ""}`}
        >
          Sugerir outro
        </button>
        <button
          type="button"
          aria-expanded={modo === "recusar"}
          onClick={() => setModo(modo === "recusar" ? null : "recusar")}
          className={`${ESTILO_BOTAO_SECUNDARIO} text-bad ${modo === "recusar" ? "border-ink" : ""}`}
        >
          Recusar
        </button>
      </div>
      {modo === "sugerir" && <Remarcar aula={aula} duracao={duracao} ocupado={ocupado} onConfirmar={onSugerir} rotulo="Sugerir" />}
      {modo === "recusar" && (
        <div className="flex flex-col gap-2">
          <label htmlFor="motivo" className="text-[15px] font-bold text-ink-2">
            Motivo (opcional, {primeiro} vai ver)
          </label>
          <input
            id="motivo"
            value={motivo}
            maxLength={200}
            placeholder="Ex.: estou em outra aula longe daí nesse horário"
            onChange={(e) => setMotivo(e.target.value)}
            className={ESTILO_CAIXA}
          />
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onRecusar(motivo)}
            className="flex min-h-12 w-full items-center justify-center rounded-full bg-bad px-[18px] font-bold text-white disabled:opacity-60"
          >
            {ocupado ? "Salvando…" : "Recusar pedido"}
          </button>
          <p className="text-[13px] text-ink-3">{aula.remarcadaDe ? "A aula original continua marcada." : `A reposição volta para ${primeiro}.`}</p>
        </div>
      )}
    </section>
  );
}
