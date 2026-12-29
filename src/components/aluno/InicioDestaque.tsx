import Link from "next/link";
import { DIAS } from "@/lib/expediente";

// Decisão 179: o visual novo do Início do aluno (letra grande, limão e verde, sem cartão em volta de tudo).

export interface ProximaAula {
  /** "Hoje", "Amanhã", "Quarta, 30/12", "Começa em 25 min" */
  dia: string;
  /** "18:30" */
  hora: string;
  titulo: string;
  local: string | null;
  acoes: { rotulo: string; href: string }[];
}

const FAIXA = "bg-lime text-[#12261b]";
const DENTRO = "mx-auto w-full max-w-md px-5 lg:max-w-5xl lg:px-8";

export function FaixaDoTopo({ nome, data }: { nome: string; data: string }) {
  return (
    <header className={FAIXA}>
      <div className={`${DENTRO} flex justify-between pt-5 pb-1 text-[17px] lg:items-baseline lg:pt-7 lg:pb-6 font-semibold`}>
        <h1 className="inicio-texto lg:text-[22px]">Bora, {nome}</h1>
        <p>{data}</p>
      </div>
    </header>
  );
}

function Fundo({ children, rotulo }: { children: React.ReactNode; rotulo: string }) {
  return (
    <section className={`${FAIXA} relative overflow-hidden lg:rounded-[6px]`} style={{ marginTop: -1 }} aria-label={rotulo}>
      <div className={`${DENTRO} relative pt-6 pb-6`}>
        {/* O sino do símbolo do P-Bell, bem grande, saindo da tela. */}
        <svg viewBox="500 525 360 355" aria-hidden="true" className="absolute -top-4 -right-20 w-[330px] fill-[#b3dc50]">
          <circle cx="680" cy="555" r="26" />
          <path d="M503 800L575 680A105 105 0 0 1 785 680L857 800Z" />
          <circle cx="680" cy="845" r="32" />
        </svg>
        <div className="relative">{children}</div>
      </div>
    </section>
  );
}

export function DestaqueDaAula({ aula }: { aula: ProximaAula }) {
  const [h, m] = aula.hora.split(":");
  return (
    <Fundo rotulo="Próxima aula">
      <p className="letra text-[40px] leading-none">{aula.dia}</p>
      <p className="letra -ml-1 flex items-baseline gap-2 leading-[0.86]" aria-label={`às ${aula.hora}`}>
        <span className="text-[190px] tracking-[0.03em]">{Number(h)}</span>
        <span className="text-[76px]">h{m !== "00" && m}</span>
      </p>
      <p className="letra mt-3 text-[30px] leading-[1.05] break-words">{aula.titulo}</p>
      {aula.local && <p className="mt-1 text-[17px]">{aula.local}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[17px] font-bold">
        {aula.acoes.map((a, i) => (
          <Link
            key={a.rotulo}
            href={a.href}
            className={i === 0 ? "flex min-h-13 items-center bg-[#12261b] px-7 text-white active:opacity-80" : "flex min-h-13 items-center underline decoration-2 underline-offset-[6px]"}
          >
            {a.rotulo}
          </Link>
        ))}
      </div>
    </Fundo>
  );
}

export function DestaqueSemAula({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <Fundo rotulo="Próxima aula">
      <p className="letra pt-24 text-[60px] leading-[0.9]">{titulo}</p>
      <p className="mt-4 max-w-[34ch] text-[17px]">{texto}</p>
    </Fundo>
  );
}

export type DiaDaSemanaDoAluno = "treinou" | "marcada" | null;

/** Dom a Sáb desta semana: cheio = teve aula ou treinou, contorno = aula marcada, limão = hoje. */
export function SemanaDoAluno({ hoje, dias }: { hoje: number; dias: DiaDaSemanaDoAluno[] }) {
  return (
    <ol className="flex gap-1.5" aria-label="Sua semana">
      {DIAS.map((d) => {
        const tipo = dias[d.valor];
        const eHoje = d.valor === hoje;
        return (
          <li key={d.valor} aria-current={eHoje ? "date" : undefined} className={`flex-1 text-center text-[15px] ${eHoje ? "font-bold text-lime" : "text-claro"}`}>
            <span
              aria-hidden="true"
              className={`mb-1.5 block h-2.5 ${tipo === "treinou" ? (eHoje ? "bg-lime" : "bg-white") : tipo === "marcada" ? `border-2 ${eHoje ? "border-lime" : "border-white"}` : "bg-white/15"}`}
            />
            {d.curto}
            {tipo && <span className="sr-only">: {tipo === "treinou" ? "teve aula" : "aula marcada"}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function NumerosDoAluno({ lista }: { lista: { valor: string; texto: string }[] }) {
  if (!lista.length) return null;
  return (
    <dl className="grid grid-cols-2 gap-5">
      {lista.map((n) => (
        <div key={n.texto} className="flex flex-col-reverse justify-end">
          <dt className="text-[17px] leading-snug break-words text-claro">{n.texto}</dt>
          <dd className="letra text-[60px] leading-[0.95]">{n.valor}</dd>
        </div>
      ))}
    </dl>
  );
}
