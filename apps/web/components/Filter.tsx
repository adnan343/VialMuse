"use client";
import { useRouter } from "next/navigation";
import { useRef, useEffect, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { categories } from "@/lib/shop";
import { Checkbox } from "./ui/checkbox";
export function Filter({
  values,
  brands,
}: {
  values: Record<string, string>;
  brands: string[];
}) {
  const router = useRouter(),
    [draft, setDraft] = useState(values),
    [clearedSearch, setClearedSearch] = useState(""),
    current = useRef(values),
    requested = useRef(new Set<string>()),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serverQuery = new URLSearchParams(values).toString();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (values.focus === "search") search.current?.focus();
  }, [values.focus]);
  useEffect(() => {
    if (
      requested.current.delete(serverQuery) ||
      new URLSearchParams(current.current).toString() === serverQuery
    )
      return;
    if (timer.current) clearTimeout(timer.current);
    const next = Object.fromEntries(new URLSearchParams(serverQuery));
    current.current = next;
    // Synchronize an external link navigation with the local filter draft.
    setDraft(next);
  }, [serverQuery]);
  useEffect(() => {
    function restore() {
      if (timer.current) clearTimeout(timer.current);
      const p = Object.fromEntries(new URLSearchParams(location.search));
      requested.current.clear();
      current.current = p;
      setDraft(p);
    }
    window.addEventListener("popstate", restore);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("popstate", restore);
    };
  }, []);
  function apply(key: string, value: string, debounce = false) {
    if (timer.current) clearTimeout(timer.current);
    const next = { ...current.current };
    delete next.focus;
    delete next.page;
    if (value) next[key] = value;
    else delete next[key];
    current.current = next;
    setDraft(next);
    const navigate = () => {
      requested.current.add(new URLSearchParams(next).toString());
      router.push("/fragrances?" + new URLSearchParams(next), {
        scroll: false,
      });
    };
    if (debounce) timer.current = setTimeout(navigate, 300);
    else navigate();
  }
  const selects = [
    { key: "category", label: "All collections", options: categories },
    { key: "brand", label: "All brands", options: brands },
    {
      key: "sort",
      label: "Newest",
      options: ["name", "price-asc", "price-desc", "best"],
    },
  ];
  const labels: Record<string, string> = {
    name: "Name A–Z",
    "price-asc": "Lowest price",
    "price-desc": "Highest price",
    best: "Best selling",
  };
  return (
    <div className="filters">
      <div className="search">
        <Search className="search-icon" size={19} aria-hidden />
        <input
          ref={search}
          name="search"
          aria-label="Search by fragrance, brand or note"
          placeholder="Fragrance, brand or note…"
          value={draft.search || ""}
          onChange={(e) => {
            setClearedSearch("");
            apply("search", e.target.value, true);
          }}
        />
        {clearedSearch && !draft.search && (
          <span
            className="search-dissolve"
            aria-hidden="true"
            onAnimationEnd={() => setClearedSearch("")}
          >
            {clearedSearch}
          </span>
        )}
        {draft.search && (
          <button
            type="button"
            className="icon search-clear"
            aria-label="Clear search"
            onClick={() => {
              setClearedSearch(draft.search);
              apply("search", "");
              search.current?.focus();
            }}
          >
            <X size={17} aria-hidden />
          </button>
        )}
      </div>
      {selects.map(({ key, label, options }) => (
        <label key={key} className="filter-select">
          <span className="sr-only">{key}</span>
          <select
            name={key}
            value={draft[key] === "newest" ? "" : draft[key] || ""}
            onChange={(e) => apply(key, e.target.value)}
          >
            <option value="">{label}</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {labels[o] || o}
              </option>
            ))}
          </select>
          <ChevronDown size={16} aria-hidden />
        </label>
      ))}
      <label className="stock-filter">
        <Checkbox
          checked={draft.available === "true"}
          onChange={(e) => apply("available", e.target.checked ? "true" : "")}
        />{" "}
        In stock
      </label>
    </div>
  );
}
