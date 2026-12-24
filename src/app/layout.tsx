import type { Metadata, Viewport } from "next";
import { Google_Sans } from "next/font/google";
import { ViewTransition } from "react";
import { connection } from "next/server";
import "./globals.css";

// WHY: Google Sans is the one family for the whole UI; its thai subset carries Thai copy and the
// latin subset everything else (unicode-range loads only what a page uses). 400 body, 700 headings.
const googleSans = Google_Sans({
  subsets: ["latin", "thai"],
  weight: ["400", "500", "700"],
  variable: "--font-google-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    template: "%s · Water Gate Way",
    default: "Water Gate Way",
  },
  description: "ระบบติดตามระดับน้ำ ควบคุมปั๊ม และกล้อง สำหรับประตูน้ำชลประทาน",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#202068",
  colorScheme: "light",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // WHY: the CSP nonce is per request; a page prerendered at build time would carry scripts the browser blocks.
  await connection();
  return (
    <html lang="th" className={`${googleSans.variable} antialiased font-sans`}>
      <body className="min-h-dvh bg-bg font-sans text-fg">
        {/* WHY: route changes crossfade instead of cutting — the browser interpolates the swap,
            so shared chrome (headers) stays put and client state is not sacrificed for motion. */}
        <ViewTransition>{children}</ViewTransition>
      </body>
    </html>
  );
}
