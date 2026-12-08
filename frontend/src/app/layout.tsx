import type { Metadata } from "next";
import {
  ColorSchemeScript,
  MantineProvider,
  mantineHtmlProps,
} from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import SessionBoundary from "@/auth/SessionBoundary";

import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";

/** Set the application document title and description through Next.js metadata. */
export const metadata: Metadata = {
  title: "Gardening App",
  description: "Local gardening journal and growing trial tracker",
};

/** Provide the HTML shell, Mantine styling, notifications, and session boundary for private pages. */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript />
      </head>
      <body>
        <MantineProvider>
          <Notifications />
          <SessionBoundary>{children}</SessionBoundary>
        </MantineProvider>
      </body>
    </html>
  );
}
