import "./globals.css";
import localFont from "next/font/local";
import { copy } from "./copy";

const articulat = localFont({
  src: "../public/fonts/articulat-cf-600.woff2",
  display: "swap",
  variable: "--font-articulat",
  weight: "600",
});

export const viewport = {
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body className={articulat.variable}>
        <a className="skip-link" href="#main-content">
          {copy.fr.skip}
        </a>
        {children}
      </body>
    </html>
  );
}
