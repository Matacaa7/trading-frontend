import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Trading System',
  description: 'Algorithmic trading terminal',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
