import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/plus-jakarta-sans'
import './globals.css'
import AuthBootstrap from '@/components/AuthBootstrap'
import { SafetyNotice } from '@/components/ReportBlock'
import TermsGate from '@/components/TermsGate'

export const metadata: Metadata = {
  title: 'HandyMan — Trusted help at your doorstep',
  description: 'Request local professionals for home repairs and follow the job from request to review.',
  applicationName: 'HandyMan',
  // iOS "Add to Home Screen": uses app/apple-icon.png and opens full screen.
  appleWebApp: { capable: true, title: 'HandyMan', statusBarStyle: 'default' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#fbbf24',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="font-sans">
        <AuthBootstrap />
        {children}
        <SafetyNotice />
        <TermsGate />
      </body>
    </html>
  )
}
