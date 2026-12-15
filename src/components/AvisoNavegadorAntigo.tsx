// Decisão 146: o app precisa de um navegador de 2023 para cima (Safari do iOS 16.4, Chrome 111).
// Num mais antigo a tela aparece, mas os botões não funcionam (e o formulário volta em branco).
// Este teste roda antes do app, direto do servidor, e só mostra o aviso nesses navegadores.
const SCRIPT = `try{new RegExp("(?<=a)b");if(![].findLast||!window.structuredClone)throw 0}catch(e){document.documentElement.classList.add("navegador-antigo")}`;

export function AvisoNavegadorAntigo() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      <div className="aviso-navegador-antigo" role="alert">
        <b>Seu navegador está desatualizado e o P-Bell não vai funcionar nele.</b> No iPhone, atualize em Ajustes › Geral › Atualização de
        Software. No Android, atualize o Chrome na Play Store e abra o link por ele.
      </div>
    </>
  );
}
