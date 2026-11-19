import type { Metadata } from 'next'
import SessionProvider from '@/components/SessionProvider'
import SupportFooter from '@/components/SupportFooter'
import './globals.css'


export const metadata: Metadata = {
  title: 'Handy Man - On-Demand Handyman Services',
  description: 'Connect with skilled handymen in your area',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="font-sans"><SessionProvider>{children}<SupportFooter /></SessionProvider></body>
    </html>
  )
}


