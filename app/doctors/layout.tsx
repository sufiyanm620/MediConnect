import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Doctors | MediNova AI",
  description: "Browse specialists and book appointments with MediNova AI.",
};

export default function DoctorsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
