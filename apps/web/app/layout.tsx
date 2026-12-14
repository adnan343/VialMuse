import "@fontsource-variable/geist";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import "./storefront.css";
import "./motion.css";
import Link from "next/link";
import { cookies } from "next/headers";
import { parseTheme, themeCookie } from "@/lib/theme";
import { api, Settings } from "@/lib/shop";
import { CartProvider } from "@/components/Cart";
import { Header } from "@/components/Header";
import { ThemePicker } from "@/components/ThemePicker";
import { Wordmark } from "@/components/Wordmark";
export const dynamic = "force-dynamic";
export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fdfbf6" },
    { media: "(prefers-color-scheme: dark)", color: "#1d1916" },
  ],
};
export async function generateMetadata() {
  const { store } = await api<Settings>("/settings");
  const description =
    "Shop perfume decants from 3 to 30 ml, with delivery across Bangladesh.";
  return {
    metadataBase: new URL(process.env.PUBLIC_ORIGIN || "http://localhost:3000"),
    title: { default: store.name, template: "%s | " + store.name },
    description,
    openGraph: {
      title: store.name,
      description,
      type: "website",
      images: ["/art/study-wide.webp"],
    },
    twitter: { card: "summary_large_image" },
    other: { "page-type": "product", "site-kind": "other" },
  };
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { store } = await api<Settings>("/settings");
  const theme = parseTheme((await cookies()).get(themeCookie)?.value);
  return (
    <html lang="en" data-theme={theme} data-type="product">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <CartProvider>
          <Header name={store.name} logo={store.logo} />
          {children}
        </CartProvider>
        <footer>
          <div className="wrap footer">
            <Wordmark name={store.name} logo={store.logo} />
            <nav aria-label="Store information">
              <Link href="/guide#sizes">Decant sizes</Link>
              <Link href="/guide#delivery">Delivery & returns</Link>
              <Link href="/orders">Find an order</Link>
            </nav>
            <div className="preferences">
              <span>Bangladesh · BDT ৳</span>
              <ThemePicker initialTheme={theme} />
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
