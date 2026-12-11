import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { SiteForm } from "../../components/SiteForm";
import { Button, ButtonLink } from "../../components/ui/Button";
import { PageHeader } from "../../components/ui/PageHeader";

// phone version of the add site card: its own page with a sticky submit bar
export function AddSitePage() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  return (
    <div className="flex flex-col gap-6 pb-20 md:pb-0">
      <div>
        <ButtonLink to="/owner/sites" variant="quiet" icon="chevronLeft" className="-ml-3">
          Sites
        </ButtonLink>
      </div>
      <PageHeader title="Add a site" />
      <SiteForm
        formId="add-site-form"
        hideSubmit
        onSavingChange={setSaving}
        onAdded={() => navigate("/owner/sites")}
      />
      <div className="fixed inset-x-0 bottom-[calc(49px+env(safe-area-inset-bottom))] z-20 border-t border-border bg-surface px-4 py-3 md:static md:border-0 md:bg-transparent md:p-0">
        <Button type="submit" form="add-site-form" full loading={saving} className="md:w-auto">
          Add site
        </Button>
      </div>
    </div>
  );
}
