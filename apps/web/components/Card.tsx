import Image from "next/image";
import { CardLink } from "./CardLink";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Product, lowest, money } from "@/lib/shop";

function imageSizes(compact: boolean, spotlight: boolean, lead: boolean) {
  if (compact) return `(max-width:940px) 84px, ${lead ? "21vw" : "124px"}`;
  if (spotlight) return "(max-width:680px) 91vw, 42vw";
  if (lead) return "(max-width:680px) 91vw, 30vw";
  return "(max-width:940px) 46vw, 30vw";
}

export function Card({
  p,
  compact = false,
  spotlight = false,
  lead = false,
  headingLevel = 2,
}: {
  p: Product;
  compact?: boolean;
  spotlight?: boolean;
  lead?: boolean;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const price = lowest(p);
  const pic = p.images[0];
  const sizes = p.variants
    .filter((v) => v.enabled && v.sizeMl <= p.availableMl)
    .map((v) => v.sizeMl)
    .sort((a, b) => a - b);
  const notes = [p.top, p.heart, p.base]
    .map((note) => note?.split(",")[0].trim())
    .filter(Boolean)
    .join(" · ");
  return (
    <CardLink
      className={
        compact ? "card card-compact" : spotlight ? "card spotlight" : "card"
      }
      href={"/fragrances/" + p.slug}
    >
      <div className="card-art">
        {pic ? (
          <Image
            src={pic.path}
            alt={pic.alt}
            fill
            sizes={imageSizes(compact, spotlight, lead)}
          />
        ) : (
          <span>Image coming soon</span>
        )}
      </div>
      <div className="card-body">
        <p className="card-meta">
          {p.brand} <span> / </span> {p.category}
        </p>
        <Heading className="card-title">{p.name}</Heading>
        {notes && <p className="card-notes">{notes}</p>}
        <div className="card-price">
          <span>
            {price === null ? "Out of stock" : "From " + money(price)}
          </span>
          {!compact && sizes.length > 0 && (
            <span
              className="card-sizes"
              aria-label={"Available sizes in milliliters: " + sizes.join(", ")}
            >
              {sizes.join(" / ")} ml
            </span>
          )}
        </div>
        {spotlight && (
          <span className="text-link">
            View fragrance <ArrowRight size={17} aria-hidden />
          </span>
        )}
      </div>
      {compact && (
        <ArrowUpRight size={18} className="arrival-arrow" aria-hidden />
      )}
    </CardLink>
  );
}
