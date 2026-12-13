import Link from "next/link";

export function Wordmark({ name, logo }: { name: string; logo: string }) {
  return (
    <Link href="/" className="wordmark" translate="no">
      {logo ? (
        <span
          className="logo-image"
          style={{ backgroundImage: "url(" + JSON.stringify(logo) + ")" }}
        />
      ) : (
        <svg
          aria-hidden
          viewBox="0 0 40 44"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        >
          <path d="M20 39C14 28 12 14 20 3c8 11 6 25 0 36Z" />
          <path d="M20 39C10 32 6 22 7 9c10 5 13 17 13 30Zm0 0c10-7 14-17 13-30-10 5-13 17-13 30Z" />
          <path d="M20 39C9 37 3 31 1 20c9 2 15 9 19 19Zm0 0c11-2 17-8 19-19-9 2-15 9-19 19Z" />
        </svg>
      )}
      {name}
    </Link>
  );
}
