import type { Metadata } from 'next';
import './globals.css';
import './academic.css';
export const metadata: Metadata = {
  title: 'AcadPath · USC Academic Planning',
  icons: {
    icon: '/icon.png',
    apple: '/icon.png',
  },
  description:
    'A prerequisite-aware academic roadmap for University of San Carlos students, semester planner, and what-if simulator.',
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
