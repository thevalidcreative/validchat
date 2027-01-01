import { eraseVisitor } from "@/lib/chat";
import { visitorRoute } from "@/lib/http";

/** Lets a visitor delete their chat and details themselves. */
export const DELETE = visitorRoute(async ({ visitor }) => eraseVisitor(visitor));
