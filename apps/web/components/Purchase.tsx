"use client";
import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { ArrowUpRight, Minus, Plus } from "lucide-react";
import { Product, money } from "@/lib/shop";
import { bagVolume, useCart } from "./Cart";
import { Button } from "./ui/button";
export function Gallery({ p }: { p: Product }) {
  const [index, choose] = useState(0);
  const pic = p.images[index];
  return (
    <div className="gallery">
      {pic ? (
        <>
          <div className="detail-art" key={pic.id}>
            <Image
              src={pic.path}
              alt={pic.alt}
              fill
              sizes="(max-width:720px) 95vw, 48vw"
              preload={index === 0}
              loading={index === 0 ? undefined : "eager"}
            />
          </div>
          <div className="thumbs">
            {p.images.length > 1 &&
              p.images.map((i, n) => (
                <button
                  aria-pressed={index === n}
                  onClick={() => choose(n)}
                  key={i.id}
                >
                  <Image src={i.path} alt={i.alt} width={60} height={60} />
                </button>
              ))}
          </div>
        </>
      ) : (
        <p className="detail-art muted">Image coming soon</p>
      )}
    </div>
  );
}
export function Purchase({ p }: { p: Product }) {
  const cart = useCart();
  const [size, select] = useState(
      p.variants.find((v) => v.enabled && v.sizeMl <= p.availableMl)?.sizeMl,
    ),
    [quantityText, setQuantityText] = useState("1");
  const qty = Number(quantityText);
  const priceId = useId();
  const quantityId = useId();
  const quantityStatus = useId();
  const validQuantity = Number.isInteger(qty) && qty >= 1 && qty <= 99;
  const v = p.variants.find((v) => v.sizeMl === size);
  const remaining = p.availableMl - bagVolume(cart.lines, p.id);
  const can = !!v && validQuantity && qty * v.sizeMl <= remaining;
  return (
    <section className="purchase">
      <fieldset>
        <legend className="sr-only">Decant size</legend>
        <div className="size-heading">
          <span aria-hidden>Decant size</span>
          <Link href="/guide#sizes" className="text-link">
            Size guide <ArrowUpRight size={15} aria-hidden />
          </Link>
        </div>
        <div className="size-row">
          {p.variants.map((v) => {
            const available = v.enabled && v.sizeMl <= p.availableMl;
            const priceLabel = `${priceId}-${v.sizeMl}`;
            return (
              <button
                disabled={!available}
                className={size === v.sizeMl ? "selected" : ""}
                aria-pressed={size === v.sizeMl}
                aria-label={`${v.sizeMl} ml`}
                aria-describedby={available ? priceLabel : undefined}
                onClick={() => select(v.sizeMl)}
                key={v.sizeMl}
              >
                {v.sizeMl} ml
                {available && <small id={priceLabel}>{money(v.price)}</small>}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="purchase-order">
        <div className="quantity-control">
          <label htmlFor={quantityId}>Quantity</label>
          <div className="stepper">
            <button
              className="icon"
              aria-label="Remove one atomizer"
              disabled={!validQuantity || qty <= 1}
              onClick={() => setQuantityText(String(qty - 1))}
            >
              <Minus size={16} aria-hidden />
            </button>
            <input
              id={quantityId}
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              value={quantityText}
              aria-invalid={!validQuantity}
              aria-describedby={quantityStatus}
              onChange={(e) => setQuantityText(e.target.value)}
              onBlur={(e) => {
                if (Number.isInteger(qty) && qty > 0) {
                  e.currentTarget.value = String(qty);
                  setQuantityText(String(qty));
                }
              }}
            />
            <button
              className="icon stepper-add"
              aria-label="Add one atomizer"
              disabled={
                !validQuantity ||
                qty >= 99 ||
                !v ||
                (qty + 1) * v.sizeMl > remaining
              }
              onClick={() => setQuantityText(String(qty + 1))}
            >
              <span className="stepper-add-bg" aria-hidden="true" />
              <Plus size={16} aria-hidden />
            </button>
          </div>
        </div>
        <Button
          disabled={!can || !cart.ready}
          onClick={() => {
            if (v)
              cart.add({
                perfumeId: p.id,
                name: p.name,
                slug: p.slug,
                sizeMl: v.sizeMl,
                price: v.price,
                quantity: qty,
              });
          }}
        >
          Add to bag {v && validQuantity ? " · " + money(v.price * qty) : ""}
        </Button>
      </div>
      <small>
        <span id={quantityStatus} role="status" className={can ? "" : "error"}>
          {!validQuantity
            ? "Enter a whole quantity between 1 and 99."
            : !v
              ? "This fragrance is currently out of stock."
              : can
                ? "Supplied in a decant atomizer."
                : "Insufficient available stock for this selection and your bag."}
        </span>
      </small>
    </section>
  );
}
