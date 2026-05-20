import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Doctors | PrimeMed",
  description: "Browse specialists and book appointments with PrimeMed.",
};

export default function DoctorsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
