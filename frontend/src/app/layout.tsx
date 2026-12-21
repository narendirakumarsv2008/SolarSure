import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SolarSure · Calibrated Rooftop Solar Calculator for Odisha",
  description:
    "Learned from 1,100 real Odisha rooftop-solar consumers. Honest P10–P90 generation ranges, exact Python net-metering bill math, and PM Surya Ghar subsidy insights.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
