"use client";
import Link from "next/link";
import { Banknote, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, ApiError, Settings, message, money } from "@/lib/shop";
import { DeliveryProfile } from "@/lib/account";
import { recentOrderKey } from "@/lib/orders";
import { useCart } from "./Cart";
import { Checkbox } from "./ui/checkbox";
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your full name.")
    .max(50, "Use 50 characters or fewer for your full name."),
  phone: z
    .string()
    .refine(
      (value) => /^(?:\+?88)?01[3-9]\d{8}$/.test(value.replace(/[ ()-]/g, "")),
      "Enter a Bangladesh mobile number.",
    ),
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
  address: z
    .string()
    .trim()
    .min(1, "Enter your street address.")
    .max(50, "Use 50 characters or fewer for your street address."),
  city: z
    .string()
    .trim()
    .min(1, "Enter your city or district.")
    .max(50, "Use 50 characters or fewer for your city or district."),
  area: z
    .string()
    .trim()
    .min(1, "Enter your area.")
    .max(50, "Use 50 characters or fewer for your area."),
  postcode: z
    .string()
    .max(12, "Use 12 characters or fewer for your postal code."),
  notes: z.string().max(600, "Use 600 characters or fewer for delivery notes."),
  accepted: z
    .boolean()
    .refine(Boolean, "Please review and accept the policies."),
});
type Quote = {
  subtotal: number;
  shipping: number;
  total: number;
  region: string;
  signature: string;
  lines: {
    perfumeId: number;
    name: string;
    sizeMl: number;
    quantity: number;
    unitPrice: number;
  }[];
};
type Receipt = { reference: string; token: string | null };

async function recoverAttempt(key: string) {
  try {
    return await api<Receipt>("/orders/recover", {
      method: "POST",
      body: JSON.stringify({ key }),
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function CheckoutForm({ settings }: { settings: Settings }) {
  const { session } = useCart();
  return <CheckoutDetails key={session.id ?? "guest"} settings={settings} />;
}
function CheckoutDetails({ settings }: { settings: Settings }) {
  const c = useCart(),
    router = useRouter();
  const zones = settings.zones.filter((zone) => zone.cod);
  const [zone, setZone] = useState(zones[0]?.id ?? 0),
    [priced, price] = useState<{ quote: Quote; key: string } | null>(null),
    [error, fail] = useState(""),
    [revision, retry] = useState(0);
  const basket = useMemo(
    () => ({
      items: c.lines.map(({ perfumeId, sizeMl, quantity }) => ({
        perfumeId,
        sizeMl,
        quantity,
      })),
      zoneId: zone,
      method: "COD",
    }),
    [c.lines, zone],
  );
  const clearCart = c.clear;
  const attemptKey =
    c.session.id === null ? "fs.attempt" : "fs.attempt." + c.session.id;
  const savedKey = useCallback((): string | undefined => {
    const saved = sessionStorage.getItem(attemptKey);
    return saved ? JSON.parse(saved).key : undefined;
  }, [attemptKey]);
  const complete = useCallback(
    (receipt: Receipt, key: string) => {
      if (savedKey() !== key) return;
      if (receipt.token)
        sessionStorage.setItem("fs.order." + receipt.reference, receipt.token);
      sessionStorage.setItem(recentOrderKey, receipt.reference);
      sessionStorage.removeItem(attemptKey);
      clearCart();
      router.replace("/orders/" + receipt.reference);
    },
    [attemptKey, clearCart, router, savedKey],
  );
  useEffect(() => {
    const key = savedKey();
    if (!key) return;
    let live = true;
    recoverAttempt(key)
      .then((receipt) => {
        if (live && receipt) complete(receipt, key);
      })
      .catch((e) => {
        if (live) fail(message(e));
      });
    return () => {
      live = false;
    };
  }, [complete, savedKey]);
  const {
    register,
    setValue,
    getFieldState,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: c.session.email || "" },
  });
  useEffect(() => {
    if (c.session.id === null) return;
    let live = true;
    api<DeliveryProfile>("/account/profile")
      .then((profile) => {
        if (live) {
          const defaults = profile;
          for (const key of Object.keys(defaults) as (keyof typeof defaults)[])
            if (defaults[key] && !getFieldState(key).isDirty)
              setValue(key, defaults[key]);
        }
      })
      .catch((e) => {
        if (live) fail(message(e));
      });
    return () => {
      live = false;
    };
  }, [c.session.id, c.session.email, setValue, getFieldState]);
  const key = JSON.stringify([basket, revision]);
  const quote = priced?.key === key ? priced.quote : null;
  useEffect(() => {
    let live = true;
    if (basket.items.length && basket.zoneId)
      api<Quote>("/checkout/quote", {
        method: "POST",
        body: JSON.stringify(basket),
      })
        .then((q) => {
          if (live) {
            price({ quote: q, key });
            fail("");
          }
        })
        .catch((e) => {
          if (live) fail(message(e));
        });
    return () => {
      live = false;
    };
  }, [basket, key]);
  if (!c.ready) return <p>Loading bag…</p>;
  if (!c.lines.length)
    return (
      <div className="empty-state">
        <ShoppingBag size={38} strokeWidth={1.3} aria-hidden />
        <p>Your bag is empty.</p>
        <Link className="button primary" href="/fragrances">
          Shop fragrances
        </Link>
      </div>
    );
  if (!zones.length) return <p>Delivery is currently unavailable.</p>;
  return (
    <form
      className="columns checkout-form"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        if (!quote) return;
        const pending = savedKey();
        const requestKey = pending ?? crypto.randomUUID();
        sessionStorage.setItem(attemptKey, JSON.stringify({ key: requestKey }));
        try {
          if (pending) {
            const receipt = await recoverAttempt(pending);
            if (receipt) return complete(receipt, pending);
          }
          const { accepted, ...customer } = values;
          const payload = {
            basket,
            customer,
            accepted,
            quote: quote.signature,
            ...(c.session.id !== null
              ? { accountId: c.session.id, cartVersion: c.version }
              : {}),
          };
          try {
            const receipt = await api<Receipt>("/orders", {
              method: "POST",
              body: JSON.stringify({ ...payload, requestKey }),
            });
            complete(receipt, requestKey);
          } catch (e) {
            // The first request can commit after recovery checked for it.
            if (pending && e instanceof ApiError && e.status === 409) {
              const receipt = await recoverAttempt(requestKey);
              if (receipt) return complete(receipt, requestKey);
            }
            throw e;
          }
        } catch (e) {
          fail(
            e instanceof TypeError
              ? "The connection dropped. Confirm again to check your previous submission."
              : message(e),
          );
        }
      })}
    >
      <div className="form delivery-form">
        <h2>Delivery details</h2>
        {c.session.id === null ? (
          <p>
            Checking out as a guest.{" "}
            <Link href="/account?next=/checkout">
              Sign in or create an account
            </Link>{" "}
            to track this order across devices.
          </p>
        ) : (
          <p>
            Ordering as {c.session.email}. We’ll save your delivery details for
            your next order.
          </p>
        )}
        <div className="delivery-fields">
          {(
            [
              ["name", "Full name", "name"],
              ["phone", "Mobile number", "tel"],
              ["email", "Email", "email"],
              ["address", "Street address", "street-address"],
              ["area", "Area", "address-level3"],
              ["city", "City or district", "address-level2"],
              ["postcode", "Postal code", "postal-code"],
              ["notes", "Delivery notes", "off"],
            ] as const
          ).map(([k, label, autocomplete]) => {
            const optional = k === "notes" || k === "postcode";
            const fieldError = errors[k]?.message;
            const errorId = `checkout-${k}-error`;
            return (
              <div
                key={k}
                className={
                  k === "name" || k === "phone" || k === "area" || k === "city"
                    ? "half"
                    : undefined
                }
              >
                <label>
                  {label}
                  {optional ? " (optional)" : ""}
                  <input
                    {...register(k)}
                    required={!optional}
                    autoComplete={autocomplete}
                    type={
                      k === "email" ? "email" : k === "phone" ? "tel" : "text"
                    }
                    aria-invalid={!!fieldError}
                    aria-describedby={fieldError ? errorId : undefined}
                  />
                </label>
                {fieldError && (
                  <small id={errorId} className="error">
                    {fieldError}
                  </small>
                )}
              </div>
            );
          })}
        </div>
        <label>
          Delivery region
          <select
            name="region"
            value={zone}
            onChange={(e) => setZone(+e.target.value)}
          >
            {zones.map((z) => (
              <option value={z.id} key={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">
          Enter Dhaka city for delivery within the city. For delivery elsewhere,
          enter the destination city or district and choose the matching region.
        </p>
      </div>
      <section className="panel order-review">
        <div className="section-head">
          <h2>Review your order</h2>
          <Link href="/cart">Edit bag</Link>
        </div>
        <p role="status" className="sr-only">
          {quote &&
            `Delivery to ${quote.region} is ${money(quote.shipping)}. Order total is ${money(quote.total)}.`}
        </p>
        {quote ? (
          <div className="reveal-content">
            {quote.lines.map((l) => (
              <p className="quote-line" key={l.perfumeId + "-" + l.sizeMl}>
                <span>
                  {l.name} · {l.sizeMl} ml × {l.quantity}
                  {c.lines.some(
                    (x) =>
                      x.perfumeId === l.perfumeId &&
                      x.sizeMl === l.sizeMl &&
                      x.price !== l.unitPrice,
                  ) && <small> · Updated price</small>}
                </span>
                <b>{money(l.unitPrice * l.quantity)}</b>
              </p>
            ))}
            <dl className="costs">
              {[
                ["Subtotal", quote.subtotal],
                ["Delivery", quote.shipping],
                ["Total", quote.total],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{money(Number(v))}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <div>
            <p role="status">
              {error ? "Quote unavailable." : "Updating your quote…"}
            </p>
            {!error && (
              <div className="skeleton skeleton-line" aria-hidden="true" />
            )}
          </div>
        )}
        <p className="payment-method">
          <Banknote size={21} aria-hidden /> Payment by cash on delivery.
        </p>
        <div className="policies">
          <p>{settings.store.shippingPolicy}</p>
          <p>{settings.store.returnPolicy}</p>
        </div>
        <label className="accept-policies">
          <Checkbox
            required
            {...register("accepted")}
            aria-invalid={!!errors.accepted}
            aria-describedby={
              errors.accepted ? "checkout-accepted-error" : undefined
            }
          />{" "}
          I accept the delivery and return policies.
        </label>
        {errors.accepted && (
          <small id="checkout-accepted-error" className="error">
            {errors.accepted.message}
          </small>
        )}
        {error && (
          <p role="alert" className="error shake-error">
            {error}{" "}
            <button
              type="button"
              onClick={async () => {
                try {
                  const key = savedKey();
                  if (key) {
                    const receipt = await recoverAttempt(key);
                    if (receipt) return complete(receipt, key);
                  }
                  await c.refresh();
                  retry((n) => n + 1);
                } catch (e) {
                  fail(message(e));
                }
              }}
            >
              Refresh quote
            </button>
          </p>
        )}
        <button className="primary" disabled={!quote || isSubmitting}>
          <span className="text-swap" key={String(isSubmitting)}>
            {isSubmitting ? "Submitting…" : "Confirm order"}
          </span>
        </button>
      </section>
    </form>
  );
}
