import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import Nav from "@/components/layout/Nav";
import FeedbackButton from "@/components/feedback/FeedbackButton";
import Providers from "./providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Shortlist8x — AI job tracking for your target companies",
  description: "Stop mass-applying. Shortlist8x monitors job boards at your target companies, AI-ranks new postings against your resume, and sends you a daily curated digest.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased text-gray-900`}
      >
        <Providers>
          <div className="flex min-h-screen flex-col">
            <Nav />
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-12 pb-20">{children}</main>
            <footer className="border-t border-gray-100 py-6 text-center text-xs text-gray-400">
              © {new Date().getFullYear()} Far West LLC &nbsp;·&nbsp;
              <Link href="/privacy" className="hover:text-gray-600 hover:underline">Privacy Policy</Link>
              &nbsp;·&nbsp;
              <Link href="/terms" className="hover:text-gray-600 hover:underline">Terms of Service</Link>
            </footer>
          </div>
          <FeedbackButton />
        </Providers>
      </body>
    </html>
  );
}
