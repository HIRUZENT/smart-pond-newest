import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SMART-POND",
  description:
    "Systematic Monitoring, Alerting, & Reporting Tool for Ponds",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
