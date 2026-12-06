// frontend/app/layout.js

import "./globals.css";
import { Inter } from "next/font/google";
import SiteShell from "@/components/public/SiteShell";
import { Toaster } from "@/components/ui/Toast";
import { ConfirmProvider } from "@/components/ui/feedback";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata = {
  title: "Fast-Ex - Exam Platform",
  description: "Fast and secure online exam platform",
  applicationName: "Fast-Ex",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Fast-Ex",
  },
  icons: {
    icon: [
      { url: "/icon/icon-192x192.jpg", sizes: "192x192", type: "image/jpeg" },
      { url: "/icon/icon-512x512.jpg", sizes: "512x512", type: "image/jpeg" },
    ],
    apple: "/icon/icon-192x192.jpg",
  },
};

export const viewport = {
  themeColor: "#f8fafc",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-background text-foreground`}>
        <ConfirmProvider>
          <Toaster>
            <SiteShell>{children}</SiteShell>
          </Toaster>
        </ConfirmProvider>
      </body>
    </html>
  );
}