import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const inter = Inter({ variable: "--font-default", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Corgi Assignment", template: "%s · Corgi Assignment" },
  description: "Commercial insurance policies, with every charge explained.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-right" theme="light" />
      </body>
    </html>
  );
}
