import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { Abertura } from "@/components/Abertura";
import { AvisoNavegadorAntigo } from "@/components/AvisoNavegadorAntigo";
import { RegistrarApp } from "@/components/RegistrarApp";
import { ConfirmacaoNaTela } from "@/components/Confirmacao";
import "./globals.css";

// Decisão 144: Nunito, de pontas arredondadas, em todo o app (textos, títulos e números).
const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "P-Bell", template: "%s · P-Bell" },
  description: "Agenda, alunos e cobranças do personal trainer num só lugar.",
  applicationName: "P-Bell",
  // iPhone: abre em tela cheia quando adicionado à tela de início.
  // startupImage: o iPhone mostra esta tela (a cor da abertura) em vez de preto até o app abrir.
  appleWebApp: {
    capable: true,
    title: "P-Bell",
    statusBarStyle: "default",
    startupImage: [
      { url: "/icones/abertura/1320x2868.png", media: "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/1290x2796.png", media: "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/1284x2778.png", media: "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/1242x2688.png", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/828x1792.png", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
      { url: "/icones/abertura/1242x2208.png", media: "(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/1206x2622.png", media: "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/1179x2556.png", media: "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/1170x2532.png", media: "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/1125x2436.png", media: "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
      { url: "/icones/abertura/750x1334.png", media: "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
      { url: "/icones/abertura/640x1136.png", media: "(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
    ],
  },
  icons: { apple: "/icones/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1c5a42" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1512" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${nunito.variable} h-full antialiased`}
      // O script da abertura põe uma classe aqui antes do React assumir.
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <Abertura />
        <AvisoNavegadorAntigo />
        {children}
        <RegistrarApp />
        <ConfirmacaoNaTela />
      </body>
    </html>
  );
}
