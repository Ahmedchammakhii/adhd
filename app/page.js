import localFont from "next/font/local";
import { copy } from "./copy";
import Story from "./story";

const serif = localFont({
  src: [{ path: "../public/fonts/newsreader-400-italic.woff2", weight: "400", style: "italic" }],
  variable: "--story-serif",
  display: "swap",
});

const language = (params) => (params.lang === "en" ? "en" : "fr");

export async function generateMetadata({ searchParams }) {
  const lang = language(await searchParams);
  const { title, description } = copy[lang];
  const url = lang === "fr" ? "/" : "/?lang=en";
  const images = ["/stills/cover.webp"];
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, url, images, locale: lang === "fr" ? "fr_FR" : "en_US" },
    twitter: { title, description, card: "summary_large_image", images },
  };
}

export const viewport = { themeColor: "#0c1923" };

export default async function Page({ searchParams }) {
  const lang = language(await searchParams);
  return <Story font={serif.variable} lang={lang} text={copy[lang]} />;
}
