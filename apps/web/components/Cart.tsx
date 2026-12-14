"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { ArrowRight, Check, ShoppingBag, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { api, ApiError, message, money } from "@/lib/shop";
export type CartLine = {
  perfumeId: number;
  sizeMl: number;
  quantity: number;
  name: string;
  slug: string;
  price: number;
};
type Session = { id: number | null; email: string | null; role: string | null };
type SavedBag = { accountId: number; cartVersion: string; lines: CartLine[] };
type BagState = { session: Session; version: string | null; lines: CartLine[] };
type CartValue = {
  lines: CartLine[];
  count: number;
  ready: boolean;
  session: Session;
  version: string | null;
  add: (line: CartLine) => void;
  set: (id: number, size: number, n: number) => Promise<string | undefined>;
  pendingEdit: () => Promise<boolean> | null;
  clear: () => void;
  show: () => void;
  refresh: () => Promise<void>;
};
const guestKey = "fragsplit.cart.v1";
const guest: Session = { id: null, email: null, role: null };
const CartContext = createContext<CartValue | null>(null);
export function useCart() {
  const c = useContext(CartContext);
  if (!c) throw new Error("Missing cart provider");
  return c;
}
function guestLines(): CartLine[] {
  try {
    const entries = JSON.parse(localStorage.getItem(guestKey) || "[]");
    return Array.isArray(entries)
      ? entries.filter(
          (l) =>
            l &&
            Number.isInteger(l.perfumeId) &&
            [3, 5, 10, 15, 30].includes(l.sizeMl) &&
            Number.isInteger(l.quantity) &&
            l.quantity > 0 &&
            l.quantity <= 99 &&
            typeof l.name === "string" &&
            typeof l.slug === "string" &&
            Number.isFinite(l.price),
        )
      : [];
  } catch {
    return [];
  }
}
function items(lines: CartLine[]) {
  return lines.map(({ perfumeId, sizeMl, quantity }) => ({
    perfumeId,
    sizeMl,
    quantity,
  }));
}
export function bagVolume(lines: CartLine[], perfumeId: number) {
  return lines
    .filter((line) => line.perfumeId === perfumeId)
    .reduce((total, line) => total + line.sizeMl * line.quantity, 0);
}

async function stockProblem(line: CartLine, lines: CartLine[]) {
  try {
    const stock = await api<{ availableMl: number; sizes: number[] }>(
      `/perfumes/${line.perfumeId}/availability`,
    );
    if (!stock.sizes.includes(line.sizeMl))
      return `${line.name} is no longer available in ${line.sizeMl} ml.`;
    if (bagVolume(lines, line.perfumeId) > stock.availableMl)
      return `There is not enough stock for this quantity of ${line.name}. Choose a smaller quantity.`;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404)
      return `${line.name} is no longer available.`;
    throw error;
  }
}
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [bag, setBag] = useState<BagState>({
      session: guest,
      version: null,
      lines: [],
    }),
    [ready, setReady] = useState(false),
    [error, fail] = useState(""),
    [added, setAdded] = useState<{ line: CartLine; visible: boolean } | null>(
      null,
    );
  const drawer = useRef<HTMLDialogElement>(null),
    closeBag = useRef<HTMLButtonElement>(null),
    current = useRef(bag),
    queue = useRef(Promise.resolve()),
    pendingEdit = useRef<Promise<boolean> | null>(null);
  const publish = useCallback((value: BagState) => {
    current.current = value;
    setBag(value);
  }, []);
  const load = useCallback(async () => {
    const session = await api<Session>("/auth/session");
    const local = guestLines();
    if (session.id === null) {
      publish({ session, version: null, lines: local });
      return;
    }
    let remote = await api<SavedBag>("/account/cart");
    if (remote.accountId !== session.id)
      throw new Error("Your account changed. Refresh your bag.");
    if (local.length) {
      remote = await api<SavedBag>("/account/cart", {
        method: "PUT",
        body: JSON.stringify({
          accountId: session.id,
          version: remote.cartVersion,
          items: items(local),
          merge: true,
        }),
      });
      localStorage.removeItem(guestKey);
    }
    publish({ session, version: remote.cartVersion, lines: remote.lines });
  }, [publish]);
  const run = useCallback(
    (work: () => Promise<void>) => {
      queue.current = queue.current.then(async () => {
        setReady(false);
        try {
          await work();
          fail("");
          setReady(true);
        } catch (e) {
          try {
            await load();
            setReady(true);
          } catch {
            publish({ session: guest, version: null, lines: [] });
            setReady(false);
          }
          fail(message(e));
        }
      });
      return queue.current;
    },
    [load, publish],
  );
  const refresh = useCallback(() => run(load), [run, load]);
  useEffect(() => {
    void refresh();
    const focus = () => {
      void refresh();
    };
    window.addEventListener("focus", focus);
    window.addEventListener("storage", focus);
    return () => {
      window.removeEventListener("focus", focus);
      window.removeEventListener("storage", focus);
    };
  }, [refresh]);
  async function change(
    perfumeId: number,
    sizeMl: number,
    transform: (lines: CartLine[]) => CartLine[],
    open = false,
  ) {
    let unavailable: string | undefined;
    let saved = false;
    const matches = (line: CartLine) =>
      line.perfumeId === perfumeId && line.sizeMl === sizeMl;
    await run(async () => {
      const { session, version, lines } = current.current;
      const next = transform(lines);
      const updated = next.find(matches);
      const previousQuantity = lines.find(matches)?.quantity ?? 0;
      if (updated && updated.quantity > previousQuantity) {
        unavailable = await stockProblem(updated, next);
        if (unavailable) return;
      }
      if (session.id === null) {
        localStorage.setItem(guestKey, JSON.stringify(next));
        publish({ session, version: null, lines: next });
      } else {
        const remote = await api<SavedBag>("/account/cart", {
          method: "PUT",
          body: JSON.stringify({
            accountId: session.id,
            version,
            items: items(next),
          }),
        });
        publish({ session, version: remote.cartVersion, lines: remote.lines });
      }
      saved = true;
      if (open) {
        if (updated && updated.quantity > previousQuantity)
          setAdded({ line: updated, visible: true });
        if (!drawer.current?.open) drawer.current?.showModal();
      }
    });
    return { saved, unavailable };
  }
  function add(line: CartLine) {
    void change(
      line.perfumeId,
      line.sizeMl,
      (lines) => {
        const existing = lines.find(
          (l) => l.perfumeId === line.perfumeId && l.sizeMl === line.sizeMl,
        );
        return existing
          ? lines.map((l) =>
              l === existing
                ? {
                    ...line,
                    quantity: Math.min(99, l.quantity + line.quantity),
                  }
                : l,
            )
          : [...lines, line];
      },
      true,
    ).then(({ unavailable }) => {
      if (unavailable) fail(unavailable);
    });
  }
  function set(id: number, size: number, n: number) {
    const edit = change(id, size, (lines) =>
      lines
        .map((l) =>
          l.perfumeId === id && l.sizeMl === size
            ? { ...l, quantity: Math.min(99, n) }
            : l,
        )
        .filter((l) => l.quantity > 0),
    );
    const pending = edit.then(({ saved }) => saved);
    pendingEdit.current = pending;
    void pending.then(() => {
      if (pendingEdit.current === pending) pendingEdit.current = null;
    });
    return edit.then(({ unavailable }) => unavailable);
  }
  const clear = useCallback(() => {
    if (current.current.session.id === null) localStorage.removeItem(guestKey);
    void refresh();
  }, [refresh]);
  const { lines, session, version } = bag;
  return (
    <CartContext.Provider
      value={{
        lines,
        count: lines.reduce((n, l) => n + l.quantity, 0),
        ready,
        session,
        version,
        add,
        set,
        pendingEdit: () => pendingEdit.current,
        clear,
        refresh,
        show: () => drawer.current?.showModal(),
      }}
    >
      {error && (
        <div className="wrap error shake-error" role="alert">
          {error} <button onClick={() => void refresh()}>Refresh bag</button>
        </div>
      )}
      {children}
      <dialog
        ref={drawer}
        className="drawer bag-drawer"
        aria-labelledby="bag-title"
        onClose={() => setAdded(null)}
      >
        <div className="section-head">
          <h2 id="bag-title">Your bag</h2>
          <button
            ref={closeBag}
            className="icon"
            aria-label="Close"
            onClick={() => drawer.current?.close()}
          >
            <X aria-hidden />
          </button>
        </div>
        <div className="bag-toast" inert={!added?.visible}>
          <div role="status" className="bag-toast-message">
            {added && (
              <>
                <Check className="draw-check" size={21} aria-hidden />
                <span>
                  Added {added.line.name} · {added.line.sizeMl} ml to your bag.
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            className="icon"
            aria-label="Dismiss bag confirmation"
            onClick={() => {
              closeBag.current?.focus();
              setAdded((notice) => notice && { ...notice, visible: false });
            }}
          >
            <X size={17} aria-hidden />
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error} <button onClick={() => void refresh()}>Refresh bag</button>
          </p>
        )}
        <CartList />
        {lines.length > 0 ? (
          <BagLink href="/cart" onProceed={() => drawer.current?.close()}>
            Review bag
          </BagLink>
        ) : (
          <Link
            className="button primary"
            href="/fragrances"
            onClick={() => drawer.current?.close()}
          >
            Shop fragrances <ArrowRight size={18} aria-hidden />
          </Link>
        )}
      </dialog>
    </CartContext.Provider>
  );
}
export function BagLink({
  href,
  children,
  onProceed,
}: {
  href: string;
  children: React.ReactNode;
  onProceed?: () => void;
}) {
  const cart = useCart();
  const router = useRouter();
  return (
    <Link
      className="button primary"
      href={href}
      onNavigate={(event) => {
        const edit = cart.pendingEdit();
        if (!edit) {
          onProceed?.();
          return;
        }
        event.preventDefault();
        void edit.then((saved) => {
          if (saved) {
            onProceed?.();
            router.push(href);
          }
        });
      }}
    >
      {children} <ArrowRight size={18} aria-hidden />
    </Link>
  );
}
function BagQuantity({ line }: { line: CartLine }) {
  const cart = useCart();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const statusId = useId();
  const firstPointerFocus = useRef(false);
  return (
    <div>
      <label>
        Quantity{" "}
        <input
          type="text"
          inputMode="numeric"
          className="bag-quantity"
          disabled={!cart.ready && draft === null}
          aria-describedby={statusId}
          value={draft ?? String(line.quantity)}
          onPointerDown={(event) => {
            firstPointerFocus.current =
              document.activeElement !== event.currentTarget;
          }}
          onFocus={(event) => {
            setDraft(event.currentTarget.value);
            event.currentTarget.select();
          }}
          onClick={(event) => {
            if (firstPointerFocus.current) event.currentTarget.select();
            firstPointerFocus.current = false;
          }}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (/^\d*$/.test(value)) {
              setError(undefined);
              setDraft(value.replace(/^0+(?=\d)/, ""));
            }
          }}
          onBlur={(event) => {
            const quantity =
              Math.min(99, Number(event.currentTarget.value)) || line.quantity;
            setDraft(null);
            if (quantity !== line.quantity)
              void cart
                .set(line.perfumeId, line.sizeMl, quantity)
                .then(setError);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </label>
      <small
        id={statusId}
        className={error ? "bag-quantity-error error" : "sr-only"}
        role="status"
      >
        {error}
      </small>
    </div>
  );
}
export function CartList() {
  const c = useCart();
  return !c.lines.length ? (
    <div className="empty-state">
      <ShoppingBag size={38} strokeWidth={1.3} aria-hidden />
      <p>Your bag is empty.</p>
    </div>
  ) : (
    <>
      <div className="bag-items">
        {c.lines.map((l) => (
          <div className="bag-item" key={l.perfumeId + "-" + l.sizeMl}>
            <div>
              <strong>{l.name}</strong>
              <p>
                {l.sizeMl} ml · {money(l.price)} each
              </p>
            </div>
            <b>{money(l.price * l.quantity)}</b>
            <BagQuantity line={l} />
            <button
              className="plain inline-link"
              onClick={() => c.set(l.perfumeId, l.sizeMl, 0)}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <p className="total">
        Subtotal{" "}
        <b>{money(c.lines.reduce((n, l) => n + l.price * l.quantity, 0))}</b>
      </p>
    </>
  );
}
