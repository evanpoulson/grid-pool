import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, ownerApi, type Device, type Site } from "../../api/client";
import { SiteForm } from "../../components/SiteForm";
import { Banner } from "../../components/ui/Banner";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { ConfirmSheet } from "../../components/ui/Sheet";
import { devicePill } from "../../lib/status";

export function SitesPage() {
  const navigate = useNavigate();
  const [sites, setSites] = useState<Site[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Site | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([ownerApi.sites(), ownerApi.devices()])
      .then(([siteList, deviceList]) => {
        setSites(siteList);
        setDevices(deviceList);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your sites"))
      .finally(() => setLoading(false));
  }, []);

  // why Remove is disabled, if it is (the API checks the same two rules)
  const removeBlocker = (site: Site) => {
    if (site.device_count > 0) {
      return `This site has ${site.device_count} ${site.device_count === 1 ? "device" : "devices"} on it, so it can't be removed.`;
    }
    if (sites.length === 1) return "This is your only site, so it can't be removed.";
    return null;
  };

  const handleRemove = async () => {
    if (!removing) return;
    setBusy(true);
    setError(null);
    try {
      await ownerApi.deleteSite(removing.site_id);
      setSites(sites.filter((s) => s.site_id !== removing.site_id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove the site");
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  const handleAddClick = () => {
    // phones get the form as its own page, bigger screens scroll to the card
    if (window.matchMedia("(min-width: 768px)").matches) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      formRef.current?.querySelector("input")?.focus({ preventScroll: true });
    } else {
      navigate("/owner/sites/new");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Sites"
        sub={loading ? " " : `${sites.length} ${sites.length === 1 ? "site" : "sites"}`}
        actions={
          <Button icon="plus" onClick={handleAddClick}>
            Add site
          </Button>
        }
      />

      <Banner tone="info">You must keep at least one site. GridPool blocks removing your last one.</Banner>
      {error && <Banner tone="err">{error}</Banner>}

      {loading ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <Skeleton className="h-48 rounded-card" />
          <Skeleton className="h-48 rounded-card" />
        </div>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {sites.map((site) => {
            const siteDevices = devices.filter((d) => d.site_id === site.site_id);
            const blocker = removeBlocker(site);
            return (
              <Card key={site.site_id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-medium">{site.street}</h2>
                    <p className="text-[13px] leading-[18px] text-muted">
                      {site.city} · {site.postal_code}
                    </p>
                  </div>
                  <Pill tone="neutral">{site.site_type === "residential" ? "Residential" : "Commercial"}</Pill>
                </div>

                {siteDevices.length === 0 ? (
                  <p className="text-muted">No devices here yet.</p>
                ) : (
                  <ul className="flex flex-col">
                    {siteDevices.map((device) => {
                      const pill = devicePill(device);
                      return (
                        <li
                          key={device.serial_number}
                          className="flex items-center justify-between gap-3 border-t border-border py-2.5"
                        >
                          <span className="min-w-0 truncate">
                            {device.manufacturer} {device.model}
                          </span>
                          <Pill tone={pill.tone}>{pill.label}</Pill>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <ButtonLink to={`/owner/devices/new?site=${site.site_id}`} variant="secondary" icon="plus">
                    Add device here
                  </ButtonLink>
                  <Button variant="danger" disabled={blocker !== null} onClick={() => setRemoving(site)}>
                    Remove site
                  </Button>
                </div>
                {blocker && <p className="-mt-2 text-[13px] leading-[18px] text-muted">{blocker}</p>}
              </Card>
            );
          })}
        </div>
      )}

      <div ref={formRef} className="hidden md:block">
        <Card>
          <CardHeader title="Add a site" />
          <SiteForm onAdded={(site) => setSites([...sites, site])} />
        </Card>
      </div>

      <ConfirmSheet
        open={removing !== null}
        title="Remove this site?"
        message={removing ? `${removing.street}, ${removing.city} will be removed from your account.` : ""}
        confirmLabel="Remove site"
        danger
        busy={busy}
        onConfirm={handleRemove}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
