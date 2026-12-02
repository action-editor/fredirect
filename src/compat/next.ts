/** `import type { Metadata } from "@/compat/next"`: the page metadata shape the old pages declare. */
export type Metadata = {
  title?: string | { default?: string; template?: string; absolute?: string };
  description?: string;
  robots?: string | { index?: boolean; follow?: boolean };
  icons?: { icon?: Array<{ url: string; type?: string }> | string };
  openGraph?: Record<string, unknown>;
  twitter?: Record<string, unknown>;
  alternates?: { canonical?: string };
  metadataBase?: URL;
  other?: Record<string, string>;
};
