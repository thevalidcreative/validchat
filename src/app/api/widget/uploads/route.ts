import { ApiError, clientIp, limit, visitorRoute } from "@/lib/http";
import { storeUpload } from "@/lib/files";
import { readWidgetConfig } from "@/lib/settings";

export const POST = visitorRoute(async ({ visitor, company, req }) => {
  await limit("visitor-upload", String(visitor.id), 20, 3600);
  await limit("visitor-upload-ip", clientIp(req), 60, 3600);
  if (readWidgetConfig(company.widget).requireConsent && !visitor.consentAt) {
    throw new ApiError(403, "Please accept the privacy notice first.", "consent_required");
  }
  return { file: await storeUpload(req, { companyId: company.id, visitorId: visitor.id }) };
});
