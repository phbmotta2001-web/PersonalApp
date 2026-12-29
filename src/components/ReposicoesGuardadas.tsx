import { curtoDoDia, dataCurta, diaDaSemana, emBrasilia } from "@/lib/expediente";

/** "qui, 31/12 às 18:00" */
const quando = (iso: string) => {
  const { data, hora } = emBrasilia(iso);
  return `${curtoDoDia(diaDaSemana(data)).toLowerCase()}, ${dataCurta(data)} às ${hora}`;
};

/**
 * Decisão 173: reposições de aulas canceladas que ainda não chegaram na hora. Elas só podem ser
 * usadas depois do horário da aula perdida (decisão 148); até lá, aparecem aqui como guardadas.
 */
export function ReposicoesGuardadas({ lista }: { lista: { id: string; liberaEm: string }[] }) {
  if (lista.length === 0) return null;
  return (
    <section className="flex flex-col gap-1 rounded-[16px] bg-surface-2 px-3.5 py-3 text-[15px] text-ink-2" aria-label="Reposições guardadas">
      {lista.length === 1 ? (
        <p>
          <strong>1 reposição guardada:</strong> libera {quando(lista[0].liberaEm)}.
        </p>
      ) : (
        <>
          <p className="font-bold">{lista.length} reposições guardadas</p>
          <ul className="flex flex-col">
            {lista.map((r) => (
              <li key={r.id}>Libera {quando(r.liberaEm)}</li>
            ))}
          </ul>
        </>
      )}
      <p className="text-[13px] text-ink-3">Libera depois do horário da aula cancelada.</p>
    </section>
  );
}
