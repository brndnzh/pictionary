import type { Metadata } from "next";
import { Pixelify_Sans, Press_Start_2P } from "next/font/google";
import { DevDock } from "@/components/DevDock";
import { SiteHeader } from "@/components/SiteHeader";
import "@pictionary/ui/board.css";
import "./globals.css";

const display = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-display" });
const sans = Pixelify_Sans({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "pictionary.io",
  description: "Guess the drawing. Draw the word.",
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        <SiteHeader />
        {children}
        <DevDock />
      </body>
    </html>
  );
}
