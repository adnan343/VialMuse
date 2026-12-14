import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { api, categories, collectionUrl, Paged } from "@/lib/shop";
import { Card } from "@/components/Card";
import { Button } from "@/components/ui/button";

const shelves = [
  { title: "Featured fragrances", query: "featured=true" },
  { title: "New arrivals", query: "sort=newest" },
  { title: "Best sellers", query: "sort=best&soldOnly=true" },
];
const artwork: Record<string, string> = {
  "Middle Eastern": "amber",
  Designer: "floral",
  Niche: "citrus",
};

export default async function Home() {
  const results = await Promise.all(
    shelves.map(({ query }) => api<Paged>("/perfumes?pageSize=4&" + query)),
  );
  const shown = new Set<number>();
  const selections = results.map(({ items }) => {
    const selection = items.filter((product) => !shown.has(product.id));
    selection.forEach((product) => shown.add(product.id));
    return selection;
  });
  return (
    <main id="main" className="home">
      <section className="hero" aria-labelledby="hero-title" data-enter="">
        <Image
          src="/art/study-wide.webp"
          alt="Two amber perfume decants in glass atomizers on sunlit stone"
          fill
          preload
          sizes="(max-width: 680px) 170vw, 100vw"
        />
        <div className="wrap hero-copy">
          <span className="eyebrow">Fine fragrance decants</span>
          <h1 id="hero-title">
            <span className="hero-title-line">
              <span>Perfume,</span>
            </span>
            <br />
            <span className="hero-title-line">
              <em>by the milliliter.</em>
            </span>
          </h1>
          <p>
            Try a scent on your skin before buying a full bottle. We deliver
            3&nbsp;to&nbsp;30&nbsp;ml decants across Bangladesh.
          </p>
          <div className="hero-actions">
            <Button asChild>
              <Link href="/fragrances">
                Shop fragrances <ArrowRight size={20} aria-hidden />
              </Link>
            </Button>
            <Link className="text-link" href="/guide#sizes">
              Size guide <ArrowUpRight size={17} aria-hidden />
            </Link>
          </div>
        </div>
      </section>
      <section className="wrap section collections" id="collections">
        <div className="section-head">
          <h2>Shop by collection</h2>
          <Link className="text-link" href="/fragrances">
            View all <span>fragrances</span>{" "}
            <ArrowRight size={17} aria-hidden />
          </Link>
        </div>
        <nav className="collection-index" aria-label="Shop by collection">
          {categories.map((category) => (
            <Link
              href={collectionUrl(category)}
              key={category}
              className={artwork[category]}
            >
              <Image
                src={`/art/${artwork[category]}.webp`}
                alt=""
                fill
                sizes="(max-width: 680px) 91vw, 30vw"
              />
              <span>{category}</span>
              <ArrowRight size={24} strokeWidth={1.4} aria-hidden />
            </Link>
          ))}
        </nav>
      </section>
      {shelves.map(({ title, query }, index) => {
        const items = selections[index];
        if (!items.length) return null;
        const compact = index === 1 && items.length > 1;
        return (
          <section className="wrap section shelf" key={query}>
            <div className="section-head">
              <h2>
                {index === 0 && items.length === 1
                  ? "Featured fragrance"
                  : title}
              </h2>
              {results[index].total > items.length && (
                <Link
                  className="text-link"
                  href={"/fragrances?" + query}
                  aria-label={"View all " + title.toLowerCase()}
                >
                  View all <ArrowRight size={17} aria-hidden />
                </Link>
              )}
            </div>
            <div className={compact ? "arrival-list" : "product-grid"}>
              {items.map((p) => (
                <Card
                  key={p.id}
                  p={p}
                  compact={compact}
                  spotlight={items.length === 1}
                  lead={items.length === 3 && p === items[0]}
                  headingLevel={3}
                />
              ))}
            </div>
          </section>
        );
      })}
      <section className="guide-strip">
        <Image
          src="/art/bergamot-light.webp"
          alt=""
          fill
          sizes="(max-width: 880px) 880px, 100vw"
        />
        <div className="wrap">
          <h2>Choosing a decant size</h2>
          <p>
            Start with 3 or 5 ml to try a new scent. For a fragrance you wear
            often, compare the larger sizes in our guide.
          </p>
          <Button asChild>
            <Link className="guide-link" href="/guide">
              <span>Read the decant guide</span>
              <ArrowRight size={17} aria-hidden />
            </Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
