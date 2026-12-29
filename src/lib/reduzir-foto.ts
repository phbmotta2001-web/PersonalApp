// Reduz a foto no aparelho antes de enviar: JPEG de até 1200 px e 300 KB, em base64.
// Redesenhar também tira os dados escondidos da foto (como o lugar em que foi feita).

const LADO = 1200;
const MAXIMO = 300_000;

export async function reduzirFoto(arquivo: File): Promise<string> {
  const endereco = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = endereco;
    await img.decode();
    for (let lado = LADO; ; lado = Math.round(lado * 0.8)) {
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const tela = document.createElement("canvas");
      tela.width = Math.max(1, Math.round(img.naturalWidth * escala));
      tela.height = Math.max(1, Math.round(img.naturalHeight * escala));
      const c = tela.getContext("2d");
      if (!c) throw new Error("sem canvas");
      c.fillStyle = "#fff";
      c.fillRect(0, 0, tela.width, tela.height);
      c.drawImage(img, 0, 0, tela.width, tela.height);
      const base64 = tela.toDataURL("image/jpeg", 0.8).split(",")[1] ?? "";
      if (base64.length * 0.75 <= MAXIMO || lado < 300) return base64;
    }
  } finally {
    URL.revokeObjectURL(endereco);
  }
}
