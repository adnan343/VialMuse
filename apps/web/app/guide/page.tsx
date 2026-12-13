import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { api, money, Settings } from "@/lib/shop";
export const metadata = { title: "Decant guide" };
export default async function Guide() {
  const { store, zones } = await api<Settings>("/settings");
  return (
    <main id="main" className="wrap section guide">
      <div className="guide-copy">
        <h1>The decant guide</h1>
        <p>
          A decant is a measured portion of a fragrance supplied in a separate
          atomizer. You can wear it for a few days before deciding on a full
          bottle.
        </p>
        <h2 id="sizes">Choosing a size</h2>
        <dl className="size-guide">
          <div>
            <dt>3 or 5 ml</dt>
            <dd>Sample a new scent on your skin.</dd>
          </div>
          <div>
            <dt>10 or 15 ml</dt>
            <dd>Pack a favorite for a trip or try it over several weeks.</dd>
          </div>
          <div>
            <dt>30 ml</dt>
            <dd>Keep more of a fragrance you wear regularly.</dd>
          </div>
        </dl>
        <p className="muted">
          Each fragrance page shows the sizes in stock and their prices.
        </p>
        <Link href="/fragrances" className="button primary">
          Shop fragrances <ArrowRight size={18} aria-hidden />
        </Link>
        <h2 id="delivery">Delivery in Bangladesh</h2>
        <p>{store.shippingPolicy}</p>
        <dl className="rates">
          {zones.map((z) => (
            <div key={z.id}>
              <dt>
                {z.name}
                {z.cod && <small>Cash on delivery available</small>}
              </dt>
              <dd>{money(z.charge)}</dd>
            </div>
          ))}
        </dl>
        <h2>Returns and support</h2>
        <p>{store.returnPolicy}</p>
        {store.contact && <p>{store.contact}</p>}
        <Link className="text-link" href="/orders">
          Find an order <ArrowRight size={17} aria-hidden />
        </Link>
      </div>
      <Image
        className="guide-art"
        src="/art/decant-study.webp"
        alt="Two travel atomizers with amber perfume beside a bergamot branch"
        width={1536}
        height={1024}
        sizes="(max-width: 800px) 91vw, 43vw"
      />
    </main>
  );
}
