import type { GanhosDoMes, RecebidoPorFonte } from "@/data/ganhos";
import { centavosParaReais } from "@/lib/matricula";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
// Estúdios em laranja, roxo, rosa…: bem diferentes do verde (personal) e do azul (consultoria).
const CORES_DE_ESTUDIO = ["#d97a1f", "#7a4e9c", "#c2417a", "#8a6d1c", "#2a8f8f"];

/** "3,2 mil" / "R$ 850" — para caber em cima das colunas. */
function curto(centavos: number): string {
  const reais = centavos / 100;
  if (reais >= 1000) return `${(Math.round(reais / 100) / 10).toLocaleString("pt-BR")} mil`;
  return `R$ ${Math.round(reais)}`;
}

/** Cor de cada fonte: estúdios na ordem do nome, personal verde, consultoria azul. */
function coresDasFontes(chaves: string[], nomes: Map<string, string>): Map<string, string> {
  const estudios = [...new Set(chaves.filter((c) => c.startsWith("estudio:")))].sort((a, b) =>
    (nomes.get(a) ?? "").localeCompare(nomes.get(b) ?? "", "pt-BR"),
  );
  const cores = new Map<string, string>([
    ["personal", "var(--brand)"],
    ["online", "var(--info)"],
  ]);
  estudios.forEach((c, i) => cores.set(c, CORES_DE_ESTUDIO[i % CORES_DE_ESTUDIO.length]));
  return cores;
}

/** Fontes do mês (ganhos): estúdios, personal (com as avulsas) e consultoria. */
function fontesDoMes(ganhos: GanhosDoMes): { chave: string; nome: string; valor: number }[] {
  return [
    ...ganhos.estudios.map((e) => ({ chave: `estudio:${e.estudioId}`, nome: e.nome, valor: e.valor })),
    { chave: "personal", nome: "Personal", valor: ganhos.personal + ganhos.avulsas },
    { chave: "online", nome: "Consultoria", valor: ganhos.online },
  ].filter((f) => f.valor > 0);
}

/**
 * Decisão 164: "Recebido por mês" com uma coluna larga do total e, dentro dela, lado a lado,
 * uma coluna de cada fonte (cada estúdio, personal, consultoria). Só aparecem as fontes que o
 * profissional tem; com uma fonte só, fica só a coluna dela. Embaixo, a pizza das fontes de
 * renda do mês, com o valor e o percentual de cada uma.
 */
export function GraficosDeRenda({ recebido, ganhos, mesAtual }: { recebido: RecebidoPorFonte; ganhos: GanhosDoMes; mesAtual: string }) {
  const doMes = fontesDoMes(ganhos);
  const nomes = new Map([...recebido.fontes, ...doMes].map((f) => [f.chave, f.nome]));
  const cores = coresDasFontes([...recebido.fontes.map((f) => f.chave), ...doMes.map((f) => f.chave)], nomes);
  const maior = Math.max(1, ...recebido.meses.map((m) => m.total));
  const variasFontes = recebido.fontes.length > 1;

  return (
    <section className="order-1 flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4 lg:order-none" aria-label="Recebido por mês">
      <h2 className="text-[17px] font-semibold">Recebido por mês</h2>
      <div className="flex h-40 items-end gap-2 lg:h-56 lg:gap-4">
        {recebido.meses.map((m, i) => {
          const atual = i === recebido.meses.length - 1;
          const nomeDoMes = MESES[Number(m.mes.slice(5)) - 1];
          return (
            <div key={m.mes} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className={`text-[12px] tabular-nums ${atual ? "font-bold text-ink" : "text-ink-3"}`}>{m.total > 0 ? curto(m.total) : ""}</span>
              <div
                className={`flex w-full items-end gap-[2px] rounded-t-[7px] rounded-b-[3px] ${variasFontes ? "bg-surface-2 px-[3px] pt-[3px]" : ""}`}
                style={{ height: `${Math.max(3, Math.round((m.total / maior) * 100))}%` }}
                title={`${nomeDoMes}: ${centavosParaReais(m.total)}`}
              >
                {recebido.fontes.map((f) => {
                  const v = m.por[f.chave] ?? 0;
                  return (
                    <span
                      key={f.chave}
                      className="flex-1 rounded-t-[4px]"
                      style={{ height: m.total > 0 ? `${(v / m.total) * 100}%` : "0%", background: cores.get(f.chave), opacity: atual ? 1 : 0.75 }}
                      title={`${f.nome}: ${centavosParaReais(v)}`}
                    />
                  );
                })}
              </div>
              <span className={`text-[13px] ${atual ? "font-bold text-ink" : "text-ink-3"}`}>{nomeDoMes}</span>
            </div>
          );
        })}
      </div>
      {recebido.fontes.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2" aria-label="Legenda">
          {variasFontes && (
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-surface-2 ring-1 ring-line" aria-hidden="true" />
              Total
            </li>
          )}
          {recebido.fontes.map((f) => (
            <li key={f.chave} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px]" style={{ background: cores.get(f.chave) }} aria-hidden="true" />
              {f.nome}
            </li>
          ))}
        </ul>
      )}

      {doMes.length > 0 && <Pizza fontes={doMes} cores={cores} total={ganhos.total} mes={mesAtual} />}
    </section>
  );
}

function Pizza({ fontes, cores, total, mes }: { fontes: { chave: string; nome: string; valor: number }[]; cores: Map<string, string>; total: number; mes: string }) {
  const soma = fontes.reduce((s, f) => s + f.valor, 0) || 1;
  const R = 15.915; // circunferência 100: cada fatia é o próprio percentual
  // Início de cada fatia: a soma das fatias anteriores.
  const fatias = fontes.map((f, i) => ({
    ...f,
    p: (f.valor / soma) * 100,
    inicio: fontes.slice(0, i).reduce((s, g) => s + (g.valor / soma) * 100, 0),
  }));
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <h3 className="text-[15px] font-bold">Fontes de renda em {mes}</h3>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 42 42" className="size-24 shrink-0 -rotate-90" role="img" aria-label="Divisão da renda do mês por fonte">
          <circle cx="21" cy="21" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="9" />
          {fatias.map((f) => (
              <circle
                key={f.chave}
                cx="21"
                cy="21"
                r={R}
                fill="none"
                stroke={cores.get(f.chave)}
                strokeWidth="9"
                strokeDasharray={`${f.p} ${100 - f.p}`}
                strokeDashoffset={-f.inicio}
              />
          ))}
        </svg>
        <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
          {fontes.map((f) => (
            <li key={f.chave} className="flex items-start gap-2 text-[14px] leading-tight">
              <span className="mt-1 size-3 shrink-0 rounded-[3px]" style={{ background: cores.get(f.chave) }} aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold break-words">{f.nome}</span>
                <span className="text-[13px] text-ink-2 tabular-nums">
                  <b className="text-ink">{centavosParaReais(f.valor)}</b> · {Math.round((f.valor / soma) * 100)}%
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-[13px] text-ink-3">
        Total de {centavosParaReais(total)}, com o que já recebeu e o que ainda vai receber neste mês.
      </p>
    </div>
  );
}
