import React from 'react';
import { Smartphone, QrCode, Terminal, ShieldCheck } from 'lucide-react';
import { Card, PageHeader } from '../components/ui';

export function MobileAppView() {
  return (
    <div>
      <PageHeader
        title="Mobile App & Android Studio Guide"
        subtitle="Package FM Nexus as a native Android app using Capacitor when ready"
      />

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-bold">
            <Terminal className="w-5 h-5" /> Current Available Scripts
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            This repository runs on Node.js, React 19, Vite 6, Express, and SQLite. Active scripts in <code className="font-mono">package.json</code>:
          </p>
          <pre className="p-3 rounded-xl bg-slate-950 text-sky-300 text-xs overflow-x-auto font-mono">
{`npm run dev       # Start full-stack Express + Vite server
npm run build     # Build production frontend bundle to dist/
npm run preview   # Preview built static assets
npm run lint      # Run TypeScript check (tsc --noEmit)`}
          </pre>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
            <Smartphone className="w-5 h-5" /> Optional Android Studio Wrap
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            To wrap the built web app for Android Studio (Java/Kotlin container loading your live backend URL):
          </p>
          <pre className="p-3 rounded-xl bg-slate-950 text-emerald-300 text-xs overflow-x-auto font-mono">
{`npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "FM Nexus" com.fmnexus.app --web-dir=dist
npm run build && npx cap add android
npx cap sync android && npx cap open android`}
          </pre>
        </Card>

        <Card className="p-5 space-y-2 md:col-span-2">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <QrCode className="w-5 h-5 text-indigo-500" /> Field Technician Mobile Tips
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-5">
            <li>Use the built-in bottom navigation bar on mobile screens for quick access to Home, Work Orders, Checklists, Assets, and Logout.</li>
            <li>Tap <strong>Scan QR</strong> in the header to launch the device camera scanner (with manual token paste fallback on older browsers).</li>
            <li className="flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
              <span>Always point a packaged Android build to your HTTPS backend endpoint so credentials and session tokens remain encrypted in transit.</span>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
