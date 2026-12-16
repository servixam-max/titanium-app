import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Anton } from "next/font/google";
import "./globals.css";
import UpdateChecker from "@/components/ui/UpdateChecker";
import AuthModal from "@/components/auth/AuthModal";
import AndroidBackButton from "@/components/system/AndroidBackButton";
import TrainingReminderScheduler from "@/components/system/TrainingReminderScheduler";
import NotificationOpenHandler from "@/components/system/NotificationOpenHandler";
import HomeWidgetSync from "@/components/system/HomeWidgetSync";
import WorkoutControlsSync from "@/components/system/WorkoutControlsSync";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});
// Titular de cartel deportivo: condensada, pesada, en mayúsculas. next/font
// descarga y autoaloja el archivo en el build, así que la app sigue offline.
const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FORTIXAM - Entrenamiento Elite",
  description:
    "App PWA de fitness para entrenamientos guiados e individuales con peso",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192x192.png",
    apple: "/icons/icon-192x192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FORTIXAM",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // De borde a borde: sin esto el WebView no cubre la zona de la barra de
  // gestos de Android (quedan ~63 px muertos abajo) y el gesto lateral del
  // sistema se come pulsaciones cerca del borde. Con `cover`, la app recibe
  // los insets reales y los gestiona con --safe-area-inset-* (Capacitor 8) o
  // env(safe-area-inset-*) como respaldo.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0A0B10" },
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark" suppressHydrationWarning>
      <head>
        {/* Anti-FOUC zero-flash synchronous theme script */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var t = localStorage.getItem('fortixam-theme') || 'dark';
                  var isDark = t === 'dark' || (t === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
                  var root = document.documentElement;
                  if (isDark) {
                    root.classList.add('dark');
                    root.classList.remove('light');
                    root.style.colorScheme = 'dark';
                  } else {
                    root.classList.add('light');
                    root.classList.remove('dark');
                    root.style.colorScheme = 'light';
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#0A0B10" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="apple-mobile-web-app-title" content="FORTIXAM" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <meta
          httpEquiv="Content-Security-Policy"
          content="default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src * data: blob:; media-src 'self' data: blob:; connect-src * http: https:; font-src 'self' data:; manifest-src 'self';"
        />

        {/* Service Worker Registration */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js');
                });
              }
            `,
          }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${anton.variable} antialiased bg-background`}
      >
        <AuthModal />
        <UpdateChecker />
        <AndroidBackButton />
        <TrainingReminderScheduler />
        <NotificationOpenHandler />
        <HomeWidgetSync />
        <WorkoutControlsSync />
        {children}
      </body>
    </html>
  );
}
