export function SitesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">My Sites</h1>
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        Track A stub: list sites, add new site, and delete sites with no devices (calls{" "}
        <code>/api/owner/sites</code>).
      </div>
    </div>
  );
}
