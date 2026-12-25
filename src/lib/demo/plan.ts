import type { Plan, PlanJob, PlanPerson } from "../plan";
import { addDays, DEFAULT_CONFIG, DEFAULT_MARGIN, type CountryCode } from "../rules";

/** An invented company with invented people. The landing page shows it and the demo workspace is seeded from it. */
export const DEMO_NAME = "Northlight Rigging (demo)";
/** The demo also has a copy of the plan with one swap in it, so there is something to compare. */
export const DEMO_COPY = { name: "Ade covers the arena tour", job: "arena", from: "mira", to: "ade" };

/** Country, first day, last day (null for no exit yet) and what it was for. Days are counted from today. */
type Trip = [CountryCode, number, number | null, string];

const club: Trip = ["DE", -300, -286, "Spring club dates"];
const expo: Trip = ["ES", -262, -255, "Barcelona expo"];
const summer: Trip = ["FR", -205, -190, "Summer festivals"];
const openAir: Trip = ["NL", -172, -164, "Open-air season"];
const theatre: Trip = ["DE", -100, -70, "Autumn theatre run"];
const congress: Trip = ["AT", -50, -30, "Vienna congress"];
const fashion: Trip = ["FR", -20, -12, "Paris fashion shows"];
const cut = ([country, , , note]: Trip, from: number, to: number): Trip => [country, from, to, note];

type DemoPerson = Pick<PlanPerson, "name"> & Partial<Pick<PlanPerson, "entryBasis">> & {
  id: string; role: string; trips: Trip[]; permit?: { country: CountryCode; from: number; to: number };
};

const PEOPLE: DemoPerson[] = [
  { id: "mira", name: "Mira Sand", role: "rigger", trips: [club, expo, summer, openAir, theatre, congress] },
  { id: "ade", name: "Ade Cole", role: "rigger", trips: [club, expo, summer, ["GB", -120, -96, "London arena build"], cut(congress, -41, -30), fashion] },
  { id: "juno", name: "Juno Hart", role: "rigger", trips: [expo, summer, openAir, ["IE", -140, -131, "Dublin arena show"], cut(theatre, -94, -70), cut(congress, -49, -30)] },
  { id: "tomas", name: "Tomas Reel", role: "rigger", trips: [club, summer, openAir, theatre, congress, fashion] },
  { id: "petra", name: "Petra Lund", role: "sound", permit: { country: "DE", from: -200, to: 400 }, trips: [["DE", -186, -150, "Berlin studio"], ["DE", -140, -110, "Berlin studio"], theatre, ["PL", -62, -56, "Krakow festival"], congress, fashion] },
  { id: "kit", name: "Kit Marlow", role: "sound", trips: [club, expo, summer, openAir, ["GB", -89, -61, "UK theatre tour"], congress] },
  { id: "owen", name: "Owen Slate", role: "sound", entryBasis: "unknown", trips: [expo, summer, openAir, cut(theatre, -88, -70), ["GB", -60, -44, "Leeds arena show"], fashion] },
  { id: "dario", name: "Dario Penn", role: "light", trips: [club, expo, openAir, ["BE", -128, -119, "Ghent light trail"], cut(theatre, -84, -70), fashion] },
  { id: "lina", name: "Lina Forss", role: "light", trips: [club, summer, openAir, cut(theatre, -89, -80), cut(congress, -44, -36), ["FR", -12, null, "Lyon site survey"]] },
  { id: "noor", name: "Noor Bell", role: "light", trips: [expo, summer, ["CY", -150, -129, "Limassol festival"], cut(theatre, -96, -84), ["CY", -66, -27, "Nicosia opera"], fashion] },
  { id: "sam", name: "Sam Orchard", role: "driver", trips: [club, summer, openAir, cut(theatre, -101, -97), cut(congress, -52, -49), cut(fashion, -21, -18)] },
  { id: "bea", name: "Bea Quill", role: "driver", entryBasis: "eu_citizen", trips: [club, expo, summer, theatre, congress, fashion] },
];

const ROLES = [["light", "Lighting"], ["rigger", "Rigger"], ["sound", "Sound"], ["driver", "Truck driver"]] as const;

type DemoJob = Pick<PlanJob, "id" | "name" | "status" | "note"> & {
  legs: [CountryCode, number, number, ("stays" | "leaves")?][]; needs: Record<string, number>; crew: (string | [string, number, number])[];
};

const JOBS: DemoJob[] = [
  { id: "fair", name: "Milan design fair", status: "confirmed", note: "Load-in through the east gate.", legs: [["IT", 10, 20]], needs: { rigger: 1, driver: 1 }, crew: ["tomas", "sam"] },
  {
    id: "arena", name: "Winter arena tour", status: "confirmed", note: "London show in the middle. Those days do not count.",
    legs: [["DE", 24, 38], ["FR", 38, 52], ["GB", 52, 58], ["NL", 58, 70]], needs: { rigger: 2, sound: 1, light: 1, driver: 1 },
    crew: ["mira", "juno", "petra", "dario", ["sam", 22, 71]],
  },
  { id: "lyon", name: "Lyon light festival", status: "planned", note: "", legs: [["FR", 47, 58]], needs: { sound: 1, light: 2 }, crew: ["kit", "lina", "noor"] },
  { id: "nordic", name: "Nordic club run", status: "planned", note: "Second rigger still to find.", legs: [["SE", 88, 96], ["NO", 96, 104], ["DK", 106, 112]], needs: { rigger: 2, sound: 1, driver: 1 }, crew: ["tomas", "kit", "bea"] },
];

export function demoPlan(today: string): Plan {
  const at = (days: number) => addDays(today, days);
  return {
    today, margin: DEFAULT_MARGIN, config: DEFAULT_CONFIG,
    scenario: { id: "live", name: "Live plan", isLive: true },
    roles: ROLES.map(([id, name]) => ({ id, name })),
    people: PEOPLE.map((p) => ({
      id: p.id, name: p.name, roleId: p.role, entryBasis: p.entryBasis ?? "visa_free", visaDays: null,
      stays: p.trips.map(([country, from, to, note], i) => ({ id: `${p.id}-${i}`, country, from: at(from), to: to === null ? null : at(to), estimated: false, note })),
      exemptions: p.permit ? [{ id: `${p.id}-permit`, type: "residence_permit" as const, country: p.permit.country, from: at(p.permit.from), to: at(p.permit.to) }] : [],
    })).sort((a, b) => a.name.localeCompare(b.name)),
    jobs: JOBS.map(({ legs, needs, crew, ...job }) => ({
      ...job,
      legs: legs.map(([country, from, to, gapBefore = "stays"]) => ({ country, from: at(from), to: at(to), gapBefore })),
      needs: Object.entries(needs).map(([roleId, quantity]) => ({ roleId, quantity })),
      assignments: crew.map((c) => {
        const [personId, arrive, depart] = typeof c === "string" ? [c, null, null] : c;
        return { id: `${job.id}-${personId}`, personId, arrive: arrive === null ? null : at(arrive), depart: depart === null ? null : at(depart), done: false };
      }),
    })),
  };
}
