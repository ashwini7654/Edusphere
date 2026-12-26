import type { Metadata } from "next";
import { AppProvider } from "@/components/AppContext";
import { AppShell } from "@/components/AppShell";
import { QueryProvider } from "@/components/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "EduSphere — Learning Management Platform",
  description:
    "Learning Management, Course Authoring & Assessment Platform.",
  icons: {
    icon: "/edusphere-logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <QueryProvider>
          <AppProvider>
            <AppShell>{children}</AppShell>
          </AppProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
