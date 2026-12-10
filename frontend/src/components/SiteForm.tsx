import { useState, type FormEvent } from "react";
import { ApiError, ownerApi, type Site } from "../api/client";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { TextField } from "./ui/Field";
import { Segmented } from "./ui/Segmented";

interface SiteFormProps {
  onAdded: (site: Site) => void;
  // on the phone page the submit sits in a sticky bar outside the form
  formId?: string;
  hideSubmit?: boolean;
  onSavingChange?: (saving: boolean) => void;
}

export function SiteForm({ onAdded, formId, hideSubmit = false, onSavingChange }: SiteFormProps) {
  const [siteType, setSiteType] = useState<"residential" | "commercial">("residential");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("Calgary");
  const [postalCode, setPostalCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setBusy = (busy: boolean) => {
    setSaving(busy);
    onSavingChange?.(busy);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const site = await ownerApi.addSite({ site_type: siteType, street, city, postal_code: postalCode });
      setStreet("");
      setPostalCode("");
      onAdded(site);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add the site");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && <Banner tone="err">{error}</Banner>}
      <Segmented
        label="Site type"
        showLabel
        value={siteType}
        onChange={setSiteType}
        options={[
          { value: "residential", label: "Residential" },
          { value: "commercial", label: "Commercial" },
        ]}
      />
      <TextField
        label="Street address"
        required
        autoComplete="street-address"
        placeholder="702 Juniper Bend NE"
        value={street}
        onChange={(e) => setStreet(e.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="City"
          required
          autoComplete="address-level2"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        <TextField
          label="Postal code"
          required
          autoComplete="postal-code"
          autoCapitalize="characters"
          placeholder="T2N 1N4"
          value={postalCode}
          onChange={(e) => setPostalCode(e.target.value)}
        />
      </div>
      {!hideSubmit && (
        <div>
          <Button type="submit" loading={saving}>
            Add site
          </Button>
        </div>
      )}
    </form>
  );
}
