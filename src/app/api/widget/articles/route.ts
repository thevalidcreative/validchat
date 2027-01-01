import { likeText, prisma } from "@/lib/prisma";
import { limit, visitorRoute } from "@/lib/http";

/** Published help articles. Every word of the search must appear somewhere in the article. */
export const GET = visitorRoute(async ({ visitor, company, req }) => {
  await limit("articles", String(visitor.id), 120, 60);
  const words = (new URL(req.url).searchParams.get("q") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  const has = (word: string) => ({ contains: likeText(word), mode: "insensitive" as const });
  const rows = await prisma.article.findMany({
    where: { companyId: company.id, published: true, AND: words.map((w) => ({ OR: [{ title: has(w) }, { body: has(w) }] })) },
    orderBy: { title: "asc" },
    take: 30,
    select: { uid: true, title: true, body: true },
  });
  return { articles: rows.map((a) => ({ id: a.uid, title: a.title, body: a.body })) };
});
