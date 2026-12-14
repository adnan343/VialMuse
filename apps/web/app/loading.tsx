export default function Loading() {
  return (
    <main id="main" className="wrap section" aria-busy="true">
      <p role="status">Loading…</p>
      <div className="loading-skeleton" aria-hidden="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-preview" />
      </div>
    </main>
  );
}
