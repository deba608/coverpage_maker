import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { Agentation } from "agentation";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const body = Instrument_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Coverpage Maker",
  description:
    "Generate print-ready A4 coverpage PDFs for lab reports and assignments",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Navbar />
        <main className="flex-1">{children}</main>
        {(process.env.NODE_ENV === "development" ||
          process.env.NEXT_PUBLIC_AGENTATION === "true") && <Agentation />}
      </body>
    </html>
  );
}
