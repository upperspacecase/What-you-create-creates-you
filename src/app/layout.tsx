import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reading Database",
  description: "Search everything you've ever read",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0a0a0a] text-[#e0e0e0] min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
