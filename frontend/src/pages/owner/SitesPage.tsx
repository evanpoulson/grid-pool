import { useEffect, useState, type FormEvent } from "react";
import { ApiError, ownerApi, type Site } from "../../api/client";

export function SitesPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [siteType, setSiteType] = useState<"residential" | "commercial">("residential");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("Calgary");
  const [postalCode, setPostalCode] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ownerApi
      .sites()
      .then(setSites)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load sites"))
      .finally(() => setLoading(false));
  }, []);

  const handleAddSite = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const site = await ownerApi.addSite({
        site_type: siteType,
        street,
        city,
        postal_code: postalCode,
      });
      setSites([...sites, site]);
      setStreet("");
      setPostalCode("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add site");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (site: Site) => {
    if (!window.confirm(`Delete the site at ${site.street}?`)) return;
    setError(null);
    try {
      await ownerApi.deleteSite(site.site_id);
      setSites(sites.filter((s) => s.site_id !== site.site_id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete site");
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">My Sites</h1>

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        {loading ? (
          <p className="text-sm text-slate-500">Loading sites...</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sites.map((site) => (
              <li
                key={site.site_id}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{site.street}</p>
                  <p className="text-slate-600">
                    {site.city}, {site.postal_code}
                    <span className="mx-2 text-slate-300">|</span>
                    <span className="capitalize">{site.site_type}</span>
                    <span className="mx-2 text-slate-300">|</span>
                    {site.device_count} {site.device_count === 1 ? "device" : "devices"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(site)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">Add a site</h2>
        <form onSubmit={handleAddSite} className="mt-4 space-y-3">
          <div>
            <label htmlFor="site-type" className="block text-sm font-medium text-slate-700">
              Site type
            </label>
            <select
              id="site-type"
              value={siteType}
              onChange={(e) => setSiteType(e.target.value as "residential" | "commercial")}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
            </select>
          </div>

          <div>
            <label htmlFor="site-street" className="block text-sm font-medium text-slate-700">
              Street address
            </label>
            <input
              id="site-street"
              required
              placeholder="702 Juniper Bend NE"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="site-city" className="block text-sm font-medium text-slate-700">
                City
              </label>
              <input
                id="site-city"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="site-postal" className="block text-sm font-medium text-slate-700">
                Postal code
              </label>
              <input
                id="site-postal"
                required
                placeholder="T2N 1N4"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? "Adding..." : "Add site"}
          </button>
        </form>
      </section>
    </div>
  );
}
