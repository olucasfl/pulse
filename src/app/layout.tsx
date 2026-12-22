import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SwRegister } from "@/components/sw-register";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Pulse",
  description: "O pulso do seu dia: vídeos, podcasts, notícias e conversas escolhidos para a sua rotina.",
  icons: { apple: "/icons/apple-touch-icon.png" },
  openGraph: { title: "Pulse", description: "O pulso do seu dia.", images: [{ url: "/brand/pulse-og.png", width: 1200, height: 630 }], locale: "pt_BR", type: "website" },
  twitter: { card: "summary_large_image", images: ["/brand/pulse-og.png"] },
  appleWebApp: { capable: true, title: "Pulse", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f6f3ec" }, { media: "(prefers-color-scheme: dark)", color: "#121110" }] };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
