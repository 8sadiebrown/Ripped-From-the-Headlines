import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Shell } from "@/components/shell";
import { ServiceWorker } from "@/components/sw";
import { getCurrentUser } from "@/lib/auth";
import { isStudyingSolo } from "@/lib/store";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Ripped From the Headlines",
    template: "%s · Ripped From the Headlines",
  },
  description: "A daily intro economics assignment ripped from the news, for micro and macro.",
  applicationName: "Ripped From the Headlines",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Ripped", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#1c1915",
  width: "device-width",
  initialScale: 1,
};

const themeBoot = `try{var t=localStorage.getItem("ripped-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;else if(window.matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.dataset.theme="dark";}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const solo = user ? await isStudyingSolo(user) : false;
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script id="theme-boot" strategy="beforeInteractive">
          {themeBoot}
        </Script>
        <Shell user={user} solo={solo}>{children}</Shell>
        <ServiceWorker />
      </body>
    </html>
  );
}
