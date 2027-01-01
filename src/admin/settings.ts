import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { OfficeHours, WidgetConfig } from "@/lib/settings";
import { api } from "@/ui/api";

export type Settings = {
  name: string;
  key: string;
  allowedDomains: string[];
  widget: WidgetConfig;
  officeHours: OfficeHours;
  retentionDays: number | null;
  aiEnabled: boolean;
  aiAvailable: boolean;
  widgetSeenAt: string | null;
  widgetSeenHost: string | null;
};

export function useSettings() {
  const queries = useQueryClient();
  const query = useQuery({ queryKey: ["settings"], queryFn: () => api<Settings>("settings") });
  const save = async (change: Partial<Settings> & { rotateKey?: true }) => {
    const next = await api<Settings>("settings", { method: "PATCH", json: change });
    queries.setQueryData(["settings"], next);
    void queries.invalidateQueries({ queryKey: ["me"] });
    return next;
  };
  return { query, save };
}
