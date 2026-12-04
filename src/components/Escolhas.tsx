"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DIAS, agoraEmBrasilia, dataCurta, diaDaSemana, minParaHora, somarDias } from "@/lib/expediente";

// Decisão 138: escolhas por toque, no lugar dos menus e do calendário do celular.
// Hora: um campo que abre uma folha (de baixo para cima) com os horários em botões.
// Data: atalhos (Hoje, Amanhã…) e um calendário do próprio app.

const CAMPO =
  "flex min-h-[48px] items-center justify-between gap-2 rounded-[14px] border border-line bg-surface px-3.5 text-left text-[16px] tabular-nums text-ink";
const CHIP = "min-h-10 rounded-full border px-3.5 text-[15px] font-semibold tabular-nums";
const chipTom = (ativo: boolean) => (ativo ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-ink-2");

/** Folha que sobe de baixo, por cima da tela (fecha tocando fora ou em "Fechar"). */
export function Folha({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [fechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={fechar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col gap-3 rounded-t-[24px] bg-surface p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-[24px]"
      >
        <div className="flex items-center gap-2">
          <h2 className="flex-1 text-[18px] font-extrabold">{titulo}</h2>
          <button type="button" onClick={fechar} className="text-[15px] font-semibold text-ink-3">
            Fechar
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/**
 * Campo de hora: mostra a hora escolhida; ao tocar, abre os horários em botões.
 * `opcoes` em minutos desde a meia-noite (1440 aparece como 24:00).
 */
export function CampoDeHora({
  valor,
  opcoes,
  mudar,
  rotulo,
  vazio = "Escolher",
  compacto = false,
}: {
  valor: number | null;
  opcoes: number[];
  mudar: (m: number) => void;
  /** Título da folha e nome do campo para leitores de tela. */
  rotulo: string;
  vazio?: string;
  /** Na mesma linha de outros campos (ex.: "07:00 às 12:00"). */
  compacto?: boolean;
}) {
  return (
    <CampoDeOpcao
      rotulo={rotulo}
      vazio={vazio}
      compacto={compacto}
      valor={valor}
      mudar={mudar}
      opcoes={opcoes.map((m) => ({ valor: m, texto: m === 1440 ? "24:00" : minParaHora(m) }))}
    />
  );
}

/** Campo que abre uma folha com as opções em botões (4 por linha; com detalhe, 2 por linha). */
export function CampoDeOpcao<T extends string | number>({
  valor,
  opcoes,
  mudar,
  rotulo,
  vazio = "Escolher",
  compacto = false,
}: {
  valor: T | null;
  opcoes: { valor: T; texto: string; detalhe?: string; desligado?: boolean }[];
  mudar: (v: T) => void;
  rotulo: string;
  vazio?: string;
  compacto?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const atual = opcoes.find((o) => o.valor === valor);
  const largo = opcoes.some((o) => o.detalhe);
  return (
    <>
      <button
        type="button"
        aria-label={`${rotulo}: ${atual ? atual.texto : vazio}`}
        onClick={() => setAberto(true)}
        className={`${CAMPO} ${compacto ? "w-[108px]" : "w-full"}`}
      >
        <span className={`truncate ${atual ? "" : "text-ink-3"}`}>{atual ? (atual.detalhe ? `${atual.texto} · ${atual.detalhe}` : atual.texto) : vazio}</span>
        <span aria-hidden="true" className="text-ink-3">
          ›
        </span>
      </button>
      {aberto && (
        <Folha titulo={rotulo} fechar={() => setAberto(false)}>
          {opcoes.length === 0 ? (
            <p className="text-[15px] text-ink-3">Nenhuma opção disponível.</p>
          ) : (
            <div className={`grid gap-2 ${largo ? "grid-cols-2" : "grid-cols-4"}`}>
              {opcoes.map((o) => (
                <BotaoDaFolha
                  key={String(o.valor)}
                  marcado={o.valor === valor}
                  desligado={o.desligado}
                  onClick={() => {
                    mudar(o.valor);
                    setAberto(false);
                  }}
                >
                  <span className="block text-[16px] font-bold tabular-nums">{o.texto}</span>
                  {o.detalhe && <span className="block truncate text-[13px] font-semibold opacity-80">{o.detalhe}</span>}
                </BotaoDaFolha>
              ))}
            </div>
          )}
        </Folha>
      )}
    </>
  );
}

/** Botão da folha; o escolhido aparece no meio da tela ao abrir. */
function BotaoDaFolha({ marcado, desligado, onClick, children }: { marcado: boolean; desligado?: boolean; onClick: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (marcado) ref.current?.scrollIntoView({ block: "center" });
  }, [marcado]);
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={marcado}
      disabled={desligado}
      onClick={onClick}
      className={`min-h-12 rounded-[12px] border px-2 py-1.5 disabled:opacity-35 ${marcado ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-ink"}`}
    >
      {children}
    </button>
  );
}

/** Poucas opções lado a lado (duração, antecedência…): toque para escolher. */
export function EscolhaEmBotoes<T extends string | number>({
  valor,
  opcoes,
  mudar,
  rotulo,
}: {
  valor: T;
  opcoes: { valor: T; texto: string; desligado?: boolean }[];
  mudar: (v: T) => void;
  rotulo: string;
}) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-1.5">
      {opcoes.map((o) => (
        <button
          key={String(o.valor)}
          type="button"
          aria-pressed={o.valor === valor}
          disabled={o.desligado}
          onClick={() => mudar(o.valor)}
          className={`${CHIP} ${chipTom(o.valor === valor)} disabled:opacity-35`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/** A data de hoje, só no aparelho (no servidor fica vazia; o app completa ao abrir). */
const nada = () => () => {};
function useHoje() {
  return useSyncExternalStore(nada, () => agoraEmBrasilia().data, () => "");
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const valida = (d: string, min?: string, max?: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && (!min || d >= min) && (!max || d <= max);
const ultimoDoMes = (d: string) => somarDias(proximoMes(d), -1);
function proximoMes(d: string) {
  const [a, m] = d.split("-").map(Number);
  return m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
}
/** O mesmo dia no mês seguinte (31/01 → 28/02). */
function mesDepois(d: string) {
  const prox = proximoMes(d);
  const dia = Math.min(Number(d.slice(8)), Number(ultimoDoMes(prox).slice(8)));
  return `${prox.slice(0, 8)}${String(dia).padStart(2, "0")}`;
}
function mesAnterior(d: string) {
  const [a, m] = d.split("-").map(Number);
  return m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, "0")}-01`;
}

/**
 * Campo de data: atalhos (Hoje, Amanhã ou Ontem) e "Outra data", que abre um calendário do app.
 * Com `depoisDe` (o início de um período), os atalhos viram "1 semana", "2 semanas" e "1 mês".
 */
export function CampoDeData({
  valor,
  mudar,
  min,
  max,
  rotulo,
  depoisDe,
  desligado = false,
}: {
  /** "AAAA-MM-DD" ou "". */
  valor: string;
  mudar: (d: string) => void;
  min?: string;
  max?: string;
  rotulo: string;
  depoisDe?: string;
  /** Só mostra a data (não dá para mudar). */
  desligado?: boolean;
}) {
  const hoje = useHoje();
  const [aberto, setAberto] = useState(false);
  const atalhos: { texto: string; data: string }[] = !hoje
    ? []
    : depoisDe
    ? valida(depoisDe)
      ? [
          { texto: "1 semana", data: somarDias(depoisDe, 6) },
          { texto: "2 semanas", data: somarDias(depoisDe, 13) },
          { texto: "1 mês", data: somarDias(mesDepois(depoisDe), -1) },
        ]
      : []
    : max && max <= hoje
      ? [
          { texto: "Hoje", data: hoje },
          { texto: "Ontem", data: somarDias(hoje, -1) },
        ]
      : [
          { texto: "Hoje", data: hoje },
          { texto: "Amanhã", data: somarDias(hoje, 1) },
        ];
  const usaveis = hoje ? atalhos.filter((a) => valida(a.data, min, max)) : [];
  const deAtalho = usaveis.some((a) => a.data === valor);
  const outra = !!valor && !deAtalho;
  const nomeDaData = (d: string) => `${DIAS[diaDaSemana(d)].curto} ${dataCurta(d)}`;

  if (desligado) return <p className="flex min-h-[48px] items-center text-[16px] text-ink-2">{valida(valor) ? `${nomeDaData(valor)}/${valor.slice(0, 4)}` : "—"}</p>;
  return (
    <>
      <div role="group" aria-label={rotulo} className="flex flex-wrap gap-1.5">
        {usaveis.map((a) => (
          <button key={a.texto} type="button" aria-pressed={valor === a.data} onClick={() => mudar(a.data)} className={`${CHIP} ${chipTom(valor === a.data)}`}>
            {a.texto}
          </button>
        ))}
        <button type="button" aria-pressed={outra} onClick={() => setAberto(true)} className={`${CHIP} ${chipTom(outra)}`}>
          {outra ? nomeDaData(valor) : "Outra data"}
        </button>
      </div>
      {deAtalho && <span className="text-[13px] font-semibold text-ink-3">{nomeDaData(valor)}</span>}
      {aberto && (
        <Folha titulo={rotulo} fechar={() => setAberto(false)}>
          <Calendario
            valor={valor}
            hoje={hoje}
            min={min}
            max={max}
            mudar={(d) => {
              mudar(d);
              setAberto(false);
            }}
          />
        </Folha>
      )}
    </>
  );
}

/** Calendário de um mês, com setas para os outros meses. */
function Calendario({ valor, hoje, min, max, mudar }: { valor: string; hoje: string; min?: string; max?: string; mudar: (d: string) => void }) {
  const [mes, setMes] = useState(() => `${(valida(valor) ? valor : valida(min ?? "") && (min ?? "") > hoje ? min! : hoje).slice(0, 8)}01`);
  const fim = ultimoDoMes(mes);
  const vazios = diaDaSemana(mes);
  const dias = Array.from({ length: Number(fim.slice(8)) }, (_, i) => somarDias(mes, i));
  const podeVoltar = !min || ultimoDoMes(mesAnterior(mes)) >= min;
  const podeAvancar = !max || proximoMes(mes) <= max;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button type="button" disabled={!podeVoltar} onClick={() => setMes(mesAnterior(mes))} className="grid size-10 place-items-center rounded-full border border-line font-bold disabled:opacity-30" aria-label="Mês anterior">
          ‹
        </button>
        <span className="flex-1 text-center text-[16px] font-bold">
          {MESES[Number(mes.slice(5, 7)) - 1]} de {mes.slice(0, 4)}
        </span>
        <button type="button" disabled={!podeAvancar} onClick={() => setMes(proximoMes(mes))} className="grid size-10 place-items-center rounded-full border border-line font-bold disabled:opacity-30" aria-label="Próximo mês">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {DIAS.map((d) => (
          <span key={d.valor} className="text-[12.5px] font-bold text-ink-3">
            {d.curto.slice(0, 1)}
          </span>
        ))}
        {Array.from({ length: vazios }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {dias.map((d) => {
          const ok = valida(d, min, max);
          const marcado = d === valor;
          return (
            <button
              key={d}
              type="button"
              disabled={!ok}
              aria-pressed={marcado}
              aria-label={`${DIAS[diaDaSemana(d)].nome}, ${dataCurta(d)}`}
              onClick={() => mudar(d)}
              className={`grid aspect-square place-items-center rounded-full text-[15.5px] font-semibold tabular-nums disabled:opacity-25 ${
                marcado ? "bg-brand text-brand-ink" : d === hoje ? "border border-brand text-brand" : "text-ink"
              }`}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
