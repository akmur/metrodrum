import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import { Analytics } from "@vercel/analytics/react";

import type { Route } from "./+types/root";
import { AudioProvider } from "@/providers/AudioProvider";
import { InputProvider } from "@/providers/InputProvider";
import { InstrumentProvider } from "@/providers/InstrumentProvider";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { I18nProvider, MESSAGES, detectLang } from "@/i18n/I18nProvider";
import "./app.css";

// Set localStorage "va-disable" on your own devices to keep your visits out of the stats.
function skipOwnVisits<T>(event: T): T | null {
  try {
    return window.localStorage.getItem("va-disable") ? null : event;
  } catch {
    return event;
  }
}

export const meta: Route.MetaFunction = () => [
  { title: "Metrodrum" },
];

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&family=Space+Grotesk:wght@500;600;700&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="MetroDrum" />
        <meta name="theme-color" content="#0d0e12" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" type="image/svg+xml" href="/icon.svg" />
        <link rel="apple-touch-icon" href="/icon-192.svg" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AudioProvider>
          <InputProvider>
            <InstrumentProvider>
              <Outlet />
            </InstrumentProvider>
          </InputProvider>
        </AudioProvider>
      </I18nProvider>
      <Analytics beforeSend={skipOwnVisits} />
    </ThemeProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const t = MESSAGES[detectLang()];
  let message = t.error.oops;
  let details = t.error.unexpected;
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : t.error.title;
    details =
      error.status === 404
        ? t.error.notFound
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="pt-16 p-4 container mx-auto">
      <h1>{message}</h1>
      <p>{details}</p>
      {stack && (
        <pre className="w-full p-4 overflow-x-auto">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
