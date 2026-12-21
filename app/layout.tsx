import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIM Pembinaan Putra — Monitoring Kinerja Musyrif",
  description: "Sistem Informasi Manajemen Pembinaan Asrama Putra (5R, Room Visit, Ibadah, Kesehatan, 1H1S, 1H1O, SOP)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('sim-theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}`,
          }}
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
