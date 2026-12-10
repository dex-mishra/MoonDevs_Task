import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { LiquidBackground } from "@/components/liquid-background";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Release Kit",
  description: "YouTube titles, a release page and a Telegram announcement for your song or short film.",
  icons: { icon: "/brand/logo.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <div className="liquid-bg">
          <LiquidBackground />
        </div>
        {children}
      </body>
    </html>
  );
}
