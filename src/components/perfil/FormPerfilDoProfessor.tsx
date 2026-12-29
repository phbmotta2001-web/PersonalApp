"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CampoDataDeNascimento } from "@/components/CampoDataDeNascimento";
import { Chip } from "@/components/Chip";
import { Aviso, Campo, ESTILO_BOTAO_PRINCIPAL, ESTILO_CAIXA } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { salvarPerfilDeProfessor } from "@/data/perfil-professor";
import { ESPECIALIZACOES, MAXIMO_DE_ESPECIALIZACOES, type PerfilDoProfessor } from "@/lib/perfil-professor";

/** Decisões 177 e 178: os textos do perfil (as fotos mudam na própria página do perfil). */
export function FormPerfilDoProfessor({ perfil }: { perfil: PerfilDoProfessor }) {
  const router = useRouter();
  const [d, setD] = useState({
    descricao: perfil.descricao,
    especializacoes: perfil.especializacoes,
    formacao: perfil.formacao,
    cursos: perfil.cursos,
    nascimento: perfil.nascimento ?? "",
  });
  const [outra, setOutra] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const mudar = (parte: Partial<typeof d>) => setD((x) => ({ ...x, ...parte }));

  const alternar = (e: string) =>
    mudar({ especializacoes: d.especializacoes.includes(e) ? d.especializacoes.filter((x) => x !== e) : [...d.especializacoes, e] });
  const cheia = d.especializacoes.length >= MAXIMO_DE_ESPECIALIZACOES;
  /** As escolhidas mais a que está escrita em "Outra" (com a grafia da lista, se já existir nela). */
  const comAOutra = () => {
    const escrita = outra.trim();
    if (!escrita) return d.especializacoes;
    const igual = (x: string) => x.toLowerCase() === escrita.toLowerCase();
    if (d.especializacoes.some(igual)) return d.especializacoes;
    return [...d.especializacoes, ESPECIALIZACOES.find(igual) ?? escrita[0].toUpperCase() + escrita.slice(1)];
  };
  const incluirOutra = () => {
    if (cheia) return;
    mudar({ especializacoes: comAOutra() });
    setOutra("");
  };

  return (
    <div className="flex flex-col gap-5 px-[18px] pt-2 pb-28">
      <p className="flex items-center gap-1.5 text-[15px] text-ink-3">
        <Icone nome="cadeado" className="size-4 shrink-0" /> Só os seus alunos veem. Preencha o que quiser.
      </p>

      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          // Decisão 186: quem escreveu a especialização e foi direto em Salvar não perde o que escreveu.
          const especializacoes = comAOutra();
          if (especializacoes.length > MAXIMO_DE_ESPECIALIZACOES)
            return setErro(`São até ${MAXIMO_DE_ESPECIALIZACOES} especializações. Tire uma para incluir "${outra.trim()}".`);
          iniciar(async () => {
            setErro(null);
            try {
              const r = await salvarPerfilDeProfessor({ ...d, especializacoes });
              if (!r.ok) return setErro(r.erro);
              router.replace("/agenda/perfil");
              router.refresh();
            } catch {
              setErro("Não deu certo agora. Confira sua internet.");
            }
          });
        }}
      >
        <Campo id="descricao" rotulo="Sobre você">
          <textarea id="descricao" rows={4} maxLength={1000} value={d.descricao} onChange={(e) => mudar({ descricao: e.target.value })} placeholder="Como você trabalha, sua experiência…" className={`${ESTILO_CAIXA} py-3`} />
        </Campo>
        <div className="flex flex-col gap-2" role="group" aria-label="Especializações">
          <p className="text-[15px] font-bold text-ink-2">Especializações</p>
          <div className="flex flex-wrap gap-2">
            {[...ESPECIALIZACOES, ...d.especializacoes.filter((x) => !ESPECIALIZACOES.includes(x))].map((e) => (
              <Chip key={e} ativo={d.especializacoes.includes(e)} onClick={() => (d.especializacoes.includes(e) || !cheia) && alternar(e)}>
                {e}
              </Chip>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              aria-label="Outra especialização"
              value={outra}
              maxLength={40}
              placeholder="Outra"
              onChange={(e) => setOutra(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                incluirOutra();
              }}
              className={ESTILO_CAIXA}
            />
            <button type="button" disabled={!outra.trim() || cheia} onClick={incluirOutra} className="shrink-0 rounded-full border border-line bg-surface px-4 text-[15px] font-bold disabled:opacity-50">
              Incluir
            </button>
          </div>
          {cheia && <p className="text-[13px] text-ink-3">Você já escolheu {MAXIMO_DE_ESPECIALIZACOES}, o máximo.</p>}
        </div>
        <Campo id="formacao" rotulo="Formação" ajuda="Uma por linha.">
          <textarea id="formacao" rows={2} maxLength={1000} value={d.formacao} onChange={(e) => mudar({ formacao: e.target.value })} placeholder="Ex.: Educação Física, UFRJ" className={`${ESTILO_CAIXA} py-3`} />
        </Campo>
        <Campo id="cursos" rotulo="Cursos" ajuda="Um por linha.">
          <textarea id="cursos" rows={3} maxLength={1000} value={d.cursos} onChange={(e) => mudar({ cursos: e.target.value })} placeholder="Ex.: Treinamento funcional, 2024" className={`${ESTILO_CAIXA} py-3`} />
        </Campo>
        <Campo id="nascimento" rotulo="Data de nascimento" ajuda="O aluno vê só a idade.">
          <CampoDataDeNascimento id="nascimento" valor={d.nascimento} aoMudar={(nascimento) => mudar({ nascimento })} autoComplete="bday" className={ESTILO_CAIXA} />
        </Campo>
        <Aviso>{erro}</Aviso>
        <button type="submit" disabled={salvando} className={ESTILO_BOTAO_PRINCIPAL}>
          {salvando ? "Salvando…" : "Salvar"}
        </button>
      </form>
    </div>
  );
}
