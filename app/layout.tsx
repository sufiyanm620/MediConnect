import "./globals.css";
import { Toaster } from "react-hot-toast";
import { LegacyAuthCleanup } from "./components/session";

export const metadata = {
  title: "MediNova AI",
  description: "AI-powered healthcare and doctor appointment platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <LegacyAuthCleanup />
        {children}
        <Toaster position="top-right" toastOptions={{ duration: 3200 }} />
      </body>
    </html>
  );
}
