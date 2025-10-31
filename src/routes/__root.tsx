/// <reference types="vite/client" />
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import { NotFound } from '~/components/NotFound';
import type { ReactNode } from 'react';
import '~/styles.css';

/**
 * Root route for TanStack Router.
 * @remarks Sets up head content, not found component, and main layout.
 */
export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Web Scraping App' },
    ],
    links: [
      {
        rel: 'preconnect',
        href: 'https://fonts.googleapis.com',
      },
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,100;0,300;0,400;0,500;0,700;0,900;1,100;1,300;1,400;1,500;1,700;1,900&display=swap',
      },
    ],
  }),
  notFoundComponent: NotFound,
  component: RootComponent,
});

/**
 * Main root component for the app layout.
 * @returns JSX.Element
 */
function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
}

/**
 * Document wrapper for SSR/SPA rendering.
 * @param children - ReactNode children
 * @returns JSX.Element
 */
function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <main className="container-main">{children}</main>
        <Scripts />
      </body>
    </html>
  );
}
