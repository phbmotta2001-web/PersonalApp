import Link from "next/link";
import { Avatar, corPorId } from "@/components/Avatar";
import { Icone } from "@/components/Icone";
import { enderecoDaFoto, linhas, mesDoAno, type HistoriaComProfessor, type PerfilDoProfessor } from "@/lib/perfil-professor";
import { FotoDoDono } from "./FotoDoDono";
import { GradeDeFotos } from "./GradeDeFotos";
import { TextoCurto } from "./TextoCurto";

/**
 * Decisão 178: o perfil do professor como página de rede social (capa, foto, números, botões,
 * texto curto e grade de fotos). `dono`: o próprio professor, que vê a mesma página e edita nela.
 */
export function PaginaDePerfil({
  perfil: p,
  id,
  papel,
  historia,
  dono = false,
  noAlto,
  children,
}: {
  perfil: PerfilDoProfessor;
  id: string;
  /** "Seu personal", "Estúdio X"… */
  papel?: string;
  historia?: HistoriaComProfessor | null;
  dono?: boolean;
  /** Botões por cima da capa (voltar, configurações). */
  noAlto?: React.ReactNode;
  /** Botões principais, lado a lado. */
  children?: React.ReactNode;
}) {
  const formacao = linhas(p.formacao);
  const cursos = linhas(p.cursos);
  const detalhes = [papel, p.idade != null && `${p.idade} anos`, p.cref && `CREF ${p.cref}`].filter(Boolean).join(" · ");
  return (
    <article className="flex flex-col pb-28 lg:pb-12">
      <div className="relative h-36 overflow-hidden bg-gradient-to-br from-brand to-deep lg:h-48 lg:rounded-[6px]">
        {p.principal && (
          // eslint-disable-next-line @next/next/no-img-element -- a própria foto, desfocada, vira a capa
          <img src={enderecoDaFoto(p.principal)} alt="" className="size-full scale-125 object-cover opacity-70 blur-xl" />
        )}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">{noAlto}</div>
      </div>

      <div className="flex flex-col gap-4 px-[18px]">
        <header className="flex flex-col gap-2">
          <div className="relative -mt-16 flex items-end justify-between gap-4">
            <div className="shrink-0 rounded-full border-4 border-app bg-app">
              {dono ? <FotoDoDono nome={p.nome} id={id} foto={p.principal} /> : <Avatar nome={p.nome} cor={corPorId(id)} tamanho="enorme" foto={p.principal} />}
            </div>
            {historia && (historia.aulas > 0 || historia.desde) && (
              <dl className="flex flex-1 justify-evenly pb-1 text-center">
                {historia.aulas > 0 && <Numero valor={String(historia.aulas)} rotulo={historia.aulas === 1 ? "aula juntos" : "aulas juntos"} />}
                {historia.desde && <Numero valor={mesDoAno(historia.desde)} rotulo="juntos desde" />}
              </dl>
            )}
          </div>
          <div>
            <h1 className="font-display text-[28px] leading-tight font-extrabold">{p.nome}</h1>
            {detalhes && <p className="text-[15px] text-ink-3">{detalhes}</p>}
          </div>
        </header>

        {children && <div className="flex gap-2 *:flex-1">{children}</div>}

        {p.descricao ? (
          <TextoCurto texto={p.descricao} />
        ) : (
          dono && (
            <Link href="/agenda/perfil/editar" className="rounded-[24px] border border-dashed border-line p-4 text-[15px] text-ink-3">
              <strong className="block text-[17px] text-brand">Apresente-se aos seus alunos</strong>
              Conte quem você é e como trabalha.
            </Link>
          )
        )}

        {p.especializacoes.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Especializações">
            {p.especializacoes.map((e) => (
              <li key={e} className="rounded-full bg-brand-soft px-3 py-1 text-[15px] font-semibold text-brand">
                {e}
              </li>
            ))}
          </ul>
        )}

        {formacao.length + cursos.length > 0 && (
          <details className="group rounded-[24px] border border-line bg-surface px-4">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-[15px] font-bold [&::-webkit-details-marker]:hidden">
              <Icone nome="estrela" className="size-5 text-brand" />
              <span className="flex-1">{[formacao.length > 0 && "Formação", cursos.length > 0 && "Cursos"].filter(Boolean).join(" e ").replace(" Cursos", " cursos")}</span>
              <span className="text-ink-3 transition-transform group-open:rotate-90" aria-hidden="true">
                ›
              </span>
            </summary>
            <ul className="flex flex-col gap-1.5 pb-4 text-[15px] break-words text-ink-2">
              {[...formacao, ...cursos].map((t, i) => (
                <li key={i} className={i < formacao.length ? "font-semibold text-ink" : ""}>
                  {t}
                </li>
              ))}
            </ul>
          </details>
        )}

        <GradeDeFotos fotos={p.fotos} nome={p.nome} dono={dono} />
      </div>
    </article>
  );
}

function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[13px] text-ink-3">{rotulo}</dt>
      <dd className="font-display text-[22px] leading-tight font-extrabold">{valor}</dd>
    </div>
  );
}
