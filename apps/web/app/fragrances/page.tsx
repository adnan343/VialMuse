import Link from "next/link";
import { api, categories, Paged } from "@/lib/shop";
import { ArrowLeft, ArrowRight, SearchX } from "lucide-react";
import { Card } from "@/components/Card";
import { Filter } from "@/components/Filter";
export const metadata = { title: "Shop fragrances" };
export default async function Catalog({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams,
    values = Object.fromEntries(
      Object.entries(raw).filter(
        (v): v is [string, string] => typeof v[1] === "string",
      ),
    );
  const q = new URLSearchParams(values);
  const [data, brands] = await Promise.all([
    api<Paged>("/perfumes?" + q),
    api<string[]>("/brands"),
  ]);
  const pageLink = (n: number) =>
    "/fragrances?" + new URLSearchParams({ ...values, page: String(n) });
  const title = categories.includes(values.category)
    ? values.category
    : values.featured === "true"
      ? "Featured fragrances"
      : values.soldOnly === "true"
        ? "Best sellers"
        : values.sort === "newest"
          ? "New arrivals"
          : "Shop fragrances";
  const filtered = Object.keys(values).some(
    (key) => !["focus", "page"].includes(key),
  );
  return (
    <main id="main" className="wrap section catalogue">
      <div className="catalogue-heading">
        <h1>{title}</h1>
        <p className="catalogue-count" role="status">
          <span className="number-pop" key={data.total}>
            {data.total}
          </span>{" "}
          {data.total === 1 ? "fragrance" : "fragrances"}
        </p>
      </div>
      <Filter values={values} brands={brands} />
      {filtered && data.items.length > 0 && (
        <Link href="/fragrances" className="clear-filters inline-link">
          Clear filters
        </Link>
      )}
      <div className="product-grid reveal-content">
        {data.items.map((p) => (
          <Card p={p} key={p.id} spotlight={data.total === 1} />
        ))}
      </div>
      {!data.items.length && (
        <div className="empty-state">
          <SearchX size={34} strokeWidth={1.3} aria-hidden />
          <h2>
            {filtered
              ? "No fragrances match this selection."
              : "No fragrances available yet."}
          </h2>
          {filtered ? (
            <Link className="button" href="/fragrances">
              Clear filters
            </Link>
          ) : (
            <Link className="button" href="/guide">
              Read the decant guide
            </Link>
          )}
        </div>
      )}
      {data.total > data.pageSize && (
        <nav className="pager" aria-label="Fragrance pages">
          {data.page > 1 && (
            <Link href={pageLink(data.page - 1)}>
              <ArrowLeft size={16} aria-hidden /> Previous
            </Link>
          )}
          <span>
            Page {data.page} of {Math.ceil(data.total / data.pageSize)}
          </span>
          {data.page * data.pageSize < data.total && (
            <Link href={pageLink(data.page + 1)}>
              Next page <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </nav>
      )}
    </main>
  );
}
