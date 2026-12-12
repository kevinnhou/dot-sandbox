import type { Metadata } from "next";
import localFont from "next/font/local";
import { HatchDefs } from "@/components/pile";
import "./globals.css";
import "../components/drawings.css";

// Both families are served from this repository, so no build fetches a font
// (ARCHITECTURE.md §13.6). Their licences sit beside the files.
const serif = localFont({
  display: "swap",
  src: [
    {
      path: "../fonts/newsreader-latin-400-normal.woff2",
      style: "normal",
      weight: "400",
    },
    {
      path: "../fonts/newsreader-latin-400-italic.woff2",
      style: "italic",
      weight: "400",
    },
  ],
  variable: "--font-newsreader",
});

const mono = localFont({
  display: "swap",
  src: [
    {
      path: "../fonts/geist-mono-latin-400-normal.woff2",
      style: "normal",
      weight: "400",
    },
    {
      path: "../fonts/geist-mono-latin-500-normal.woff2",
      style: "normal",
      weight: "500",
    },
  ],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  alternates: { types: { "application/rss+xml": "/feed.xml" } },
  title: { default: "[dot]", template: "%s · [dot]" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html className={`${serif.variable} ${mono.variable}`} lang="en">
      <body>
        <HatchDefs />
        {children}
      </body>
    </html>
  );
}
