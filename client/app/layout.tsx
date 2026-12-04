import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import AuthBootstrap from '@/components/AuthBootstrap'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Handy — On-demand home help',
  description: 'Find trusted local professionals and get home repairs handled.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <AuthBootstrap />
        {children}
      </body>
    </html>
  )
}


