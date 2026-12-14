"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  ChevronDown,
  Menu,
  Search,
  ShoppingBag,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { categories, collectionUrl } from "@/lib/shop";
import { useCart } from "./Cart";
import { Wordmark } from "./Wordmark";

export function Header({ name, logo }: { name: string; logo: string }) {
  const cart = useCart();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);
  const collectionMenu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: Event) {
      if (
        event.target instanceof Node &&
        !collectionMenu.current?.contains(event.target)
      )
        setExpanded(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [expanded]);

  function closeMenus() {
    setExpanded(false);
    menu.current?.close();
  }

  const collections = categories.map((category) => (
    <Link key={category} href={collectionUrl(category)} onClick={closeMenus}>
      {category} <ArrowUpRight size={16} aria-hidden />
    </Link>
  ));
  const search = (
    <Link
      className="icon"
      href="/fragrances?focus=search"
      aria-label="Search fragrances"
    >
      <Search size={21} aria-hidden />
    </Link>
  );
  const shop = (
    <Link href="/fragrances" onClick={closeMenus}>
      Shop fragrances
    </Link>
  );
  const arrivals = (
    <Link href="/fragrances?sort=newest" onClick={closeMenus}>
      New arrivals
    </Link>
  );
  const guide = (
    <Link
      href="/guide"
      aria-current={path === "/guide" ? "page" : undefined}
      onClick={closeMenus}
    >
      Decant guide
    </Link>
  );

  return (
    <header>
      <div className="wrap nav">
        <div className="mobile-tools">
          <button
            className="icon"
            aria-label="Toggle navigation"
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => {
              menu.current?.showModal();
              setOpen(true);
            }}
          >
            <Menu size={22} aria-hidden />
          </button>
          {search}
        </div>
        <Wordmark name={name} logo={logo} />
        <nav aria-label="Main">
          {shop}
          <div
            className="collection-menu"
            ref={collectionMenu}
            onKeyDown={(event) => {
              if (expanded && event.key === "Escape") {
                setExpanded(false);
                trigger.current?.focus();
              }
            }}
          >
            <button
              ref={trigger}
              className="plain"
              aria-expanded={expanded}
              aria-controls="collections-menu"
              onClick={() => setExpanded(!expanded)}
            >
              Collections <ChevronDown size={15} aria-hidden />
            </button>
            <div id="collections-menu" inert={!expanded}>
              {collections}
            </div>
          </div>
          {arrivals}
          {guide}
        </nav>
        <div className="actions">
          <span className="desktop-search">{search}</span>
          <Link
            href="/account"
            className="icon"
            aria-label="My account"
            title="My account"
          >
            <UserRound size={21} aria-hidden />
          </Link>
          <button
            className="bag"
            aria-label={`Bag (${cart.count})`}
            onClick={cart.show}
          >
            <ShoppingBag size={21} aria-hidden />
            <span>
              Bag (
              <span className="number-pop" key={cart.count}>
                {cart.count}
              </span>
              )
            </span>
            {cart.count > 0 && (
              <sup className="number-pop" key={cart.count} aria-hidden>
                {cart.count}
              </sup>
            )}
          </button>
        </div>
      </div>
      <dialog
        className="drawer mobile-menu"
        id="mobile-navigation"
        aria-label="Navigation"
        ref={menu}
        onClose={() => setOpen(false)}
      >
        <div className="section-head">
          <span className="eyebrow">Menu</span>
          <button
            className="icon"
            aria-label="Close navigation"
            onClick={closeMenus}
          >
            <X className={open ? "icon-swap" : undefined} aria-hidden />
          </button>
        </div>
        <nav aria-label="Mobile">
          {shop}
          {arrivals}
          {guide}
          <span className="eyebrow">Collections</span>
          {collections}
          <Link href="/orders" onClick={closeMenus}>
            Find an order
          </Link>
        </nav>
      </dialog>
    </header>
  );
}
