import { useEffect, useState, type FormEvent } from "react";
import { ApiError, operatorApi, type OperatorAccount } from "../../api/client";
import { Banner } from "../../components/ui/Banner";
import { Button } from "../../components/ui/Button";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { TextField } from "../../components/ui/Field";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { Segmented } from "../../components/ui/Segmented";
import { ConfirmSheet, Sheet } from "../../components/ui/Sheet";
import { useAuth } from "../../context/AuthContext";
import { accessPill } from "../../lib/status";

export function OperatorsPage() {
  const { user, refreshUser } = useAuth();
  const canEdit = user?.access_level === "full";

  const [operators, setOperators] = useState<OperatorAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [accessLevel, setAccessLevel] = useState<"view_only" | "full">("view_only");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [toggleTarget, setToggleTarget] = useState<OperatorAccount | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadOperators = async () => {
    try {
      const rows = await operatorApi.users();
      setOperators(rows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load operator accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOperators();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const created = await operatorApi.createUser({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        password,
        job_title: jobTitle.trim() || undefined,
        access_level: accessLevel,
      });
      setFirstName("");
      setLastName("");
      setEmail("");
      setPassword("");
      setJobTitle("");
      setAccessLevel("view_only");
      setAddOpen(false);
      setMessage(`Added operator ${created.first_name} ${created.last_name}.`);
      await loadOperators();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not add operator");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    const nextLevel = toggleTarget.access_level === "full" ? "view_only" : "full";
    setError(null);
    setToggling(true);
    try {
      const updated = await operatorApi.setAccessLevel(toggleTarget.user_id, nextLevel);
      setToggleTarget(null);
      setMessage(
        `Updated ${updated.first_name} ${updated.last_name} to ${
          nextLevel === "full" ? "full access" : "view-only"
        }.`
      );
      await loadOperators();
      if (user && updated.user_id === user.user_id) {
        await refreshUser();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change access level");
      setToggleTarget(null);
    } finally {
      setToggling(false);
    }
  };

  const columns: Column<OperatorAccount>[] = [
    {
      key: "name",
      header: "Name",
      mobile: "title",
      render: (op) => `${op.first_name} ${op.last_name}`,
      sub: (op) => op.email,
    },
    {
      key: "job_title",
      header: "Job title",
      mobile: "meta",
      render: (op) => op.job_title ?? "—",
    },
    {
      key: "access",
      header: "Access",
      mobile: "status",
      render: (op) => {
        const pill = accessPill(op.access_level);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    {
      key: "account",
      header: "Account",
      mobile: "meta",
      wideOnly: true,
      render: (op) =>
        op.account_status === "active" ? (
          <Pill tone="ok">Active</Pill>
        ) : (
          <Pill tone="neutral">Deactivated</Pill>
        ),
    },
    {
      key: "action",
      header: "",
      mobile: "action",
      render: (op) =>
        canEdit && op.account_status === "active" ? (
          <Button variant="secondary" onClick={() => setToggleTarget(op)}>
            {op.access_level === "full" ? "Set view only" : "Grant full"}
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Operators"
        sub={`${operators.length} staff ${operators.length === 1 ? "account" : "accounts"}`}
        actions={
          canEdit ? (
            <Button icon="plus" onClick={() => setAddOpen(true)}>
              Add operator
            </Button>
          ) : undefined
        }
      />

      {!canEdit && (
        <Banner tone="neutral">
          View-only access. Ask a full-access operator to add staff or change permissions.
        </Banner>
      )}
      {message && <Banner tone="ok">{message}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}

      {loading ? (
        <Skeleton className="h-56 rounded-card" />
      ) : (
        <DataTable
          caption="Operator accounts"
          columns={columns}
          rows={operators}
          rowKey={(op) => String(op.user_id)}
          empty={
            <EmptyState
              icon="operators"
              title="No operators found"
              text="Add an operator account to manage GridPool."
            />
          }
        />
      )}

      <Sheet
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setFormError(null);
        }}
        title="Add operator"
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          {formError && <Banner tone="err">{formError}</Banner>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label="First name"
              required
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <TextField
              label="Last name"
              required
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>

          <TextField
            label="Work email"
            type="email"
            required
            autoComplete="email"
            placeholder="noah.fraser@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <TextField
            label="Temporary password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            hint="At least 8 characters."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <TextField
            label="Job title (optional)"
            placeholder="Dispatch Analyst"
            maxLength={50}
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
          />

          <Segmented<"view_only" | "full">
            label="Access level"
            showLabel
            value={accessLevel}
            onChange={setAccessLevel}
            options={[
              { value: "view_only", label: "View only" },
              { value: "full", label: "Full access" },
            ]}
          />

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create operator
            </Button>
          </div>
        </form>
      </Sheet>

      <ConfirmSheet
        open={toggleTarget !== null}
        title="Change operator access?"
        message={
          toggleTarget ? (
            <>
              Switch{" "}
              <span className="font-medium text-text">
                {toggleTarget.first_name} {toggleTarget.last_name}
              </span>{" "}
              from{" "}
              <span className="font-medium text-text">
                {toggleTarget.access_level === "full" ? "Full access" : "View only"}
              </span>{" "}
              to{" "}
              <span className="font-medium text-text">
                {toggleTarget.access_level === "full" ? "View only" : "Full access"}
              </span>
              ?
            </>
          ) : null
        }
        confirmLabel="Update access"
        danger={toggleTarget?.access_level === "full"}
        busy={toggling}
        onConfirm={handleConfirmToggle}
        onClose={() => setToggleTarget(null)}
      />
    </div>
  );
}
