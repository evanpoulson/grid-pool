import type { ReactNode } from "react";
import { Icon } from "./Icon";

// where a column goes when the table turns into cards below md (design.md 4.4)
export type MobileRole = "title" | "status" | "meta" | "value" | "action" | "hide";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  mobile: MobileRole;
  align?: "left" | "right";
  // optional second line under the cell, used for the title column
  sub?: (row: T) => ReactNode;
  // only used for the phone cards (e.g. the single priority pill)
  phoneOnly?: boolean;
  // drop less important columns on tablets and small laptops so the table fits
  wideOnly?: boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  isSelected?: (row: T) => boolean;
  empty?: ReactNode;
  caption?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  isSelected,
  empty,
  caption,
}: DataTableProps<T>) {
  if (rows.length === 0 && empty) {
    return <div className="rounded-card border border-border bg-surface">{empty}</div>;
  }

  const byRole = (role: MobileRole) => columns.filter((c) => c.mobile === role);
  const desktopColumns = columns.filter((c) => !c.phoneOnly);

  return (
    <>
      <div className="hidden overflow-x-auto rounded-card border border-border bg-surface md:block">
        <table className="w-full border-collapse text-left">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {desktopColumns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`whitespace-nowrap px-4 pb-2.5 pt-4 text-[13px] font-normal leading-[18px] text-muted first:pl-6 last:pr-6 ${
                    col.align === "right" ? "text-right" : ""
                  } ${col.wideOnly ? "hidden xl:table-cell" : ""}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`border-t border-border ${onRowClick ? "cursor-pointer hover:bg-field/50" : ""} ${
                  isSelected?.(row) ? "bg-field/60" : ""
                }`}
              >
                {desktopColumns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3.5 align-middle first:pl-6 last:pr-6 ${
                      col.align === "right" ? "tabular whitespace-nowrap text-right" : ""
                    } ${col.wideOnly ? "hidden xl:table-cell" : ""}`}
                  >
                    {col.sub ? (
                      <div className="min-w-0">
                        <div className="font-medium">{col.render(row)}</div>
                        <div className="text-[13px] leading-[18px] text-muted">{col.sub(row)}</div>
                      </div>
                    ) : (
                      col.render(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="flex flex-col gap-4 md:hidden">
        {rows.map((row) => {
          const title = byRole("title")[0];
          const status = byRole("status")[0];
          const meta = byRole("meta");
          const value = byRole("value")[0];
          const actions = byRole("action");

          const body = (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {title && <div className="font-medium">{title.render(row)}</div>}
                  {title?.sub && (
                    <div className="text-[13px] leading-[18px] text-muted">{title.sub(row)}</div>
                  )}
                </div>
                {status && <div className="shrink-0">{status.render(row)}</div>}
                {!status && onRowClick && (
                  <Icon name="chevronRight" size={18} className="mt-0.5 text-muted" />
                )}
              </div>
              {meta.length > 0 && (
                <div className="text-[13px] leading-[18px] text-muted">
                  {meta.map((col, i) => (
                    <span key={col.key}>
                      {i > 0 && " · "}
                      {col.render(row)}
                    </span>
                  ))}
                </div>
              )}
              {value && (
                <div className="tabular text-right text-[17px] font-semibold">{value.render(row)}</div>
              )}
            </>
          );

          return (
            <li key={rowKey(row)} className="rounded-card border border-border bg-surface">
              {onRowClick ? (
                <button
                  type="button"
                  onClick={() => onRowClick(row)}
                  className="flex w-full flex-col gap-2 p-4 text-left"
                >
                  {body}
                </button>
              ) : (
                <div className="flex flex-col gap-2 p-4">{body}</div>
              )}
              {actions.length > 0 && (
                <div className="flex flex-col gap-2 px-4 pb-4">
                  {actions.map((col) => (
                    <div key={col.key}>{col.render(row)}</div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
