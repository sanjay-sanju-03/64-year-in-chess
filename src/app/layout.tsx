import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans, JetBrains_Mono } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import { Providers } from "@/components/providers";
import { Brand } from "@/components/ui";
import "./globals.css";

const display = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["wdth", "opsz"] });
const sans = DM_Sans({ variable: "--font-dmsans", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "64: Your Year in Chess",
  description: "Your year. Your moves. Your story. Every game you played on Chess.com, turned into a recap worth sharing.",
};

export const viewport: Viewport = { themeColor: "#5b37f2" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen flex flex-col" suppressHydrationWarning>
        <Providers>{children}</Providers>
        <footer className="app-footer mt-auto">
          <Brand />
          <p>Made for people who replay their losses in the shower. Good luck with the next one. Castle early.</p>
        </footer>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
