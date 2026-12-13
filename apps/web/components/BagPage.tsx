"use client";
import Link from "next/link";
import { BagLink, useCart, CartList } from "./Cart";
import { money } from "@/lib/shop";
export function BagPage({ rates }: { rates: number[] }) {
  const cart = useCart();
  const subtotal = cart.lines.reduce((n, l) => n + l.quantity * l.price, 0);
  const range = (base: number) => {
    const low = Math.min(...rates) + base,
      high = Math.max(...rates) + base;
    return low === high ? money(low) : money(low) + "–" + money(high);
  };
  return (
    <>
      {cart.ready || cart.lines.length > 0 ? (
        <CartList />
      ) : (
        <p role="status">Loading bag…</p>
      )}
      {cart.lines.length > 0 && (
        <>
          {rates.length > 0 && (
            <dl className="costs">
              <div>
                <dt>Estimated delivery</dt>
                <dd>{range(0)}</dd>
              </div>
              <div>
                <dt>Estimated total</dt>
                <dd>{range(subtotal)}</dd>
              </div>
            </dl>
          )}
          <p className="muted">
            Choose your delivery region at checkout to confirm the total.
          </p>
        </>
      )}
      <div className="bag-page-actions">
        {cart.lines.length > 0 && (
          <BagLink href="/checkout">Continue to checkout</BagLink>
        )}
        <Link
          className={cart.lines.length ? "button" : "button primary"}
          href="/fragrances"
        >
          Continue shopping
        </Link>
      </div>
    </>
  );
}
