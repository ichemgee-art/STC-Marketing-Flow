import type { Metadata } from "next";
import "./globals.css";
import "@/components/simple-workspace.css";
import "@/components/workspace-quality.css";
import ToastHost from "@/components/toast-host";
import ConfirmDialogHost from "@/components/confirm-dialog-host";
import AppLanguageProvider from "@/components/app-language-provider";
import AccountIdentity from "@/components/account-identity";
export const metadata: Metadata = {
  title: "STC Marketing Flow",
  description: "STC team workspace and review workflow",
  icons: {
    icon: [
      { url: "/stc-flow-favicon.png", type: "image/png", sizes: "32x32" },
      { url: "/stc-flow-mark.svg", type: "image/svg+xml", sizes: "any" },
    ],
    shortcut: "/stc-flow-favicon.png",
    apple: { url: "/stc-flow-apple.png", sizes: "180x180", type: "image/png" },
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body><AppLanguageProvider><AccountIdentity/>{children}<ToastHost/><ConfirmDialogHost/></AppLanguageProvider></body>
    </html>
  );
}
