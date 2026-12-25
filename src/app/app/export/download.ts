import "server-only";

/** A file to save. Never kept by a cache, because it holds people's dates. */
export function download(name: string, type: string, body: string): Response {
  const plain = name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+/, "").toLowerCase();
  return new Response(body, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${plain}"`,
    },
  });
}
export const downloadJson = (name: string, data: unknown) => download(name, "application/json", `${JSON.stringify(data, null, 2)}\n`);
