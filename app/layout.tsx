import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Duplicate Listing Finder",
  description: "Intelligent Product Matching and Deduplication",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
