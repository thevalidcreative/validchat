import { prisma } from "@/lib/prisma";
import { siteRoute } from "@/lib/widget-site";
import { readWidgetConfig } from "@/lib/settings";

/** The few values the launcher button needs. Also records that the widget is installed. */
export const GET = siteRoute(async ({ company, site }) => {
  if (!company.widgetSeenAt || Date.now() - company.widgetSeenAt.getTime() > 3_600_000) {
    await prisma.company.update({ where: { id: company.id }, data: { widgetSeenAt: new Date(), widgetSeenHost: site } });
  }
  const { color, position, offset, language, launcherLabel, theme } = readWidgetConfig(company.widget);
  return { color, position, offset, language, launcherLabel, theme };
});
