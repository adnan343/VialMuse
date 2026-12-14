"use client";
import { useState, useEffect, useCallback, type CSSProperties } from "react";
import { Check } from "lucide-react";
import Link from "next/link";
import { useCart } from "./Cart";
import { OrderSummary } from "./OrderSummary";
import { api, message } from "@/lib/shop";
import { Order, recentOrderKey } from "@/lib/orders";

const confetti = [
  [-78, 14, -95],
  [-70, -18, -65],
  [-42, -23, -115],
  [-16, -25, -55],
  [18, -25, 60],
  [48, -22, 125],
  [73, -24, 80],
  [82, 12, 110],
  [39, 22, 70],
  [-43, 22, -75],
];

function OrderPlaced() {
  return (
    <div className="order-placed" role="status">
      <span className="order-placed-mark" aria-hidden="true">
        <Check className="draw-check" size={26} />
        {confetti.map(([x, y, rotation]) => (
          <i
            className="confetti-piece"
            key={x}
            style={
              {
                "--confetti-x": `${x}px`,
                "--confetti-y": `${y}px`,
                "--confetti-rotation": `${rotation}deg`,
              } as CSSProperties
            }
          />
        ))}
      </span>
      <span>Order placed</span>
    </div>
  );
}
export function GuestOrder({ reference }: { reference: string }) {
  const cart = useCart();
  return (
    <OrderDetails
      key={reference + ":" + (cart.session.id ?? "guest")}
      reference={reference}
      signedIn={cart.session.id !== null}
    />
  );
}
function OrderDetails({
  reference,
  signedIn,
}: {
  reference: string;
  signedIn: boolean;
}) {
  const [o, set] = useState<Order | null>(null),
    [token, access] = useState<string | null>(null),
    [placed, setPlaced] = useState(false),
    [error, fail] = useState("");
  // The private fragment and session storage are available only after hydration.
  useEffect(() => {
    const fragment = new URLSearchParams(location.hash.slice(1));
    const t =
      fragment.get("token") ||
      sessionStorage.getItem("fs.order." + reference) ||
      "";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    access(t);
    if (t) {
      sessionStorage.setItem("fs.order." + reference, t);
      if (location.hash) history.replaceState(null, "", location.pathname);
    }
  }, [reference]);
  const reload = useCallback(
    (signal?: AbortSignal) => {
      if (token === null) return;
      return api<Order>("/orders/" + reference + "/status", {
        headers: { "X-Order-Token": token },
        signal,
      })
        .then((order) => {
          if (signal?.aborted) return;
          set(order);
          fail("");
          if (sessionStorage.getItem(recentOrderKey) === reference) {
            sessionStorage.removeItem(recentOrderKey);
            setPlaced(true);
          }
        })
        .catch((e) => {
          if (signal?.aborted) return;
          set(null);
          fail(message(e));
        });
    },
    [reference, token],
  );
  useEffect(() => {
    const request = new AbortController();
    void reload(request.signal);
    return () => request.abort();
  }, [reload]);
  return (
    <div className="stack">
      {error && (
        <p role="alert" className="error shake-error">
          {error}{" "}
          <Link
            className="inline-link"
            href={"/orders?reference=" + encodeURIComponent(reference)}
          >
            Request a new receipt link
          </Link>
        </p>
      )}
      {!o && !error && (
        <div>
          <p role="status">Loading order details…</p>
          <div className="skeleton skeleton-line" aria-hidden="true" />
        </div>
      )}
      {o && (
        <div className="stack reveal-content">
          {placed && <OrderPlaced />}
          <OrderSummary o={o} />
          {o.accountOrder ? (
            <Link href="/account">View all my orders</Link>
          ) : (
            token && (
              <>
                {signedIn ? (
                  <button
                    onClick={async () => {
                      try {
                        await api("/account/orders/" + reference + "/claim", {
                          method: "POST",
                          headers: { "X-Order-Token": token },
                        });
                        sessionStorage.removeItem("fs.order." + reference);
                        access("");
                      } catch (e) {
                        fail(message(e));
                      }
                    }}
                  >
                    Save this order to my account
                  </button>
                ) : (
                  <Link href={"/account?next=/orders/" + reference}>
                    Sign in to save this order
                  </Link>
                )}
                <label>
                  {token.startsWith("r1.")
                    ? "Temporary private receipt link"
                    : "Private order link — save for future access"}
                  <input
                    readOnly
                    value={
                      location.origin +
                      "/orders/" +
                      reference +
                      "#token=" +
                      encodeURIComponent(token)
                    }
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              </>
            )
          )}
          <section className="panel">
            <h3>Order updates</h3>
            <ol>
              {o.history.map((h) => (
                <li key={h.id}>
                  <strong>{h.event}</strong> ·{" "}
                  <time dateTime={h.at}>
                    {new Date(h.at).toLocaleString("en-BD", {
                      timeZone: "Asia/Dhaka",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                </li>
              ))}
            </ol>
          </section>
          <button onClick={() => void reload()}>Refresh status</button>
        </div>
      )}
    </div>
  );
}
