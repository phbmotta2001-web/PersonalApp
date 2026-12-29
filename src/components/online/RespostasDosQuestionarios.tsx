import type { Checkin } from "@/data/questionarios";
import { emBrasilia } from "@/lib/expediente";
import { textoDaResposta, type Pergunta } from "@/lib/questionario";

const quando = (iso: string) => {
  const { data, hora } = emBrasilia(iso);
  return `${data.slice(8, 10)}/${data.slice(5, 7)} às ${hora}`;
};

/** A evolução das notas e as respostas dos questionários (acompanhamento online e ficha do aluno). */
export function RespostasDosQuestionarios({ respondidos, primeiro }: { respondidos: Checkin[]; primeiro: string }) {
  return (
    <>
      <Evolucao respondidos={respondidos} />
      <section className="flex flex-col gap-2" aria-label="Respostas">
        <h2 className="text-[17px] font-semibold">Respostas</h2>
        {respondidos.length === 0 ? (
          <p className="text-[15px] text-ink-3">{primeiro} ainda não respondeu nenhum questionário.</p>
        ) : (
          respondidos.map((c) => (
            <details key={c.id} className="rounded-[16px] border border-line bg-surface p-3">
              <summary className="cursor-pointer text-[15px] font-bold">
                {c.titulo} <span className="font-normal text-ink-3">· respondido em {quando(c.respondidoEm!)}</span>
              </summary>
              <dl className="mt-3 flex flex-col gap-2 text-[15px]">
                {c.perguntas.map((q) => (
                  <div key={q.id}>
                    <dt className="text-[13px] text-ink-3">{q.texto}</dt>
                    <dd className="font-semibold whitespace-pre-line">{textoDaResposta(q, c.respostas?.[q.id])}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ))
        )}
      </section>
    </>
  );
}

/** Evolução das perguntas de nota e número nas últimas respostas (mais antiga à esquerda). */
function Evolucao({ respondidos }: { respondidos: Checkin[] }) {
  const ultimos = respondidos.slice(0, 8).reverse();
  if (ultimos.length < 2) return null;
  const perguntas = new Map<string, Pergunta>();
  for (const c of ultimos) for (const q of c.perguntas) if (q.tipo === "nota" || q.tipo === "numero") perguntas.set(q.id, q);
  if (perguntas.size === 0) return null;

  return (
    <section className="flex flex-col gap-3" aria-label="Evolução">
      <h2 className="text-[17px] font-semibold">Evolução</h2>
      {[...perguntas.values()].map((q) => {
        const valores = ultimos.map((c) => {
          const v = c.respostas?.[q.id];
          return typeof v === "number" ? v : null;
        });
        const maximo = q.tipo === "nota" ? 10 : Math.max(1, ...valores.map((v) => v ?? 0));
        return (
          <div key={q.id} className="rounded-[16px] border border-line bg-surface p-3">
            <p className="text-[13px] text-ink-2">{q.texto}</p>
            <div className="mt-2 flex h-16 items-end gap-1.5">
              {valores.map((v, i) => (
                <div key={i} className="flex flex-1 flex-col items-center justify-end gap-0.5">
                  <span className="text-[11.5px] font-bold tabular-nums">{v == null ? "–" : String(v).replace(".", ",")}</span>
                  <span
                    className="w-full rounded-t-[4px] bg-info"
                    style={{ height: `${v == null ? 0 : Math.max(6, (v / maximo) * 44)}px` }}
                    aria-hidden="true"
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
