import type { Metadata } from "next";
import { HamburgerMenu } from "@/components/HamburgerMenu";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stream Overlay Hub",
  description: "YouTube Live & TwitCasting unified comments and gifts overlay",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased min-h-screen">
        <HamburgerMenu />
        {children}
      </body>
    </html>
  );
}
