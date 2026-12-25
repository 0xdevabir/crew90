/** Which plan a page shows lives in the address: nothing for the live plan, `?plan=` for a copy. */
export type PlanParams = { plan?: string | string[] };

export const planParam = ({ plan }: PlanParams): string | undefined => (typeof plan === "string" && plan ? plan : undefined);
export const planHref = (path: string, scenario: { id: string; isLive: boolean }) => (scenario.isLive ? path : `${path}?plan=${scenario.id}`);
