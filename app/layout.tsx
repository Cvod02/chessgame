import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scacco Matto · Scacchi online",
  description: "Gioca a scacchi online in una stanza con codice.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="it"><body>{children}</body></html>;
}
