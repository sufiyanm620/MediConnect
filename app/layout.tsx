import "./globals.css";

export const metadata = {
  title: "PrimeMed",
  description: "Modern doctor appointment booking system",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
