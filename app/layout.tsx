import type { Metadata } from "next";
import { Patrick_Hand, Shantell_Sans } from "next/font/google";
import { ThemeProvider } from "@/components/theme/theme-provider";
import "./globals.css";

const shantellSans = Shantell_Sans({
  subsets: ["vietnamese", "latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-doodle",
  display: "swap",
});

const patrickHand = Patrick_Hand({
  weight: "400",
  subsets: ["vietnamese", "latin"],
  variable: "--font-hand",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "TFLOW — Quản lý thời gian học tập",
    template: "%s | TFLOW",
  },
  description:
    "Không gian làm việc trên máy tính giúp lập lịch tuần, tập trung Pomodoro và theo dõi tiến bộ học tập cá nhân.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      data-theme="light"
      className={`${shantellSans.variable} ${patrickHand.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {/* Shared SVG roughness filters for hand-drawn borders & organic marker strokes */}
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed size-0 overflow-hidden"
          focusable="false"
        >
          <defs>
            <filter
              id="doodle-rough"
              x="-8%"
              y="-8%"
              width="116%"
              height="116%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.032"
                numOctaves="2"
                seed="4"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="3.2"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
            <filter
              id="doodle-marker"
              x="-10%"
              y="-15%"
              width="120%"
              height="130%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.025"
                numOctaves="3"
                seed="9"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="4.5"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
