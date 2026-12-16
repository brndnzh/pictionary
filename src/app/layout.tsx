import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { DevDock } from "@/components/DevDock";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Inkday",
  description: "Guess today's drawing, then draw the word for the next person.",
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
