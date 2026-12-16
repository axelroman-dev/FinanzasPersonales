import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/shared/session-provider";
import { QueryProvider } from "@/components/shared/query-provider";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Finanzas Personales",
  description: "Gestión de finanzas personales con balance real",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Color de --background: barra del navegador en móvil
  themeColor: "#09090b",
  // La página ocupa toda la pantalla, también bajo la barra de estado y la de
  // navegación (app móvil) o el recorte de la pantalla, y deja ese espacio
  // con --safe-* (globals.css). El mismo build sirve a la web y a las apps
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className={`${inter.variable}`}>
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        <AuthProvider>
          <QueryProvider>{children}</QueryProvider>
        </AuthProvider>
      </body>
    </html>
  );
}