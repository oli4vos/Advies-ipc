import './platform/fonts.css'
import './globals.css'
import './platform/platform.css'
import type { Metadata } from 'next'
import { siteMetadata } from './platform/metadata'
import { htmlLang, themeStyle } from './platform/theme'
import { labels } from './platform/labels'

export const metadata: Metadata = siteMetadata()

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={htmlLang} style={themeStyle()}>
      <body>
        <a className="skip-link" href="#main-content">{labels.skipLink}</a>
        {children}
      </body>
    </html>
  )
}
