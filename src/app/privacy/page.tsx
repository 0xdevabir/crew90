import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site-shell";
import { SESSION_MS } from "@/lib/auth/accounts";
import { DEMO_DAYS } from "@/lib/services/demo";
import { LINK_DAYS } from "@/lib/services/links";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Crew90 stores about a crew, what it never asks for, who can see it and how to delete it.",
};

const SESSION_DAYS = SESSION_MS / (24 * 3_600_000);

const PARTS: [string, React.ReactNode[]][] = [
  ["What is stored", [
    "Your email address, a scrambled form of your password that cannot be read back, your workspace name and its settings.",
    "For each crew member: the name you type, their role, how they enter, any exemption with its dates, and their trips with country, dates, source and your notes.",
    "Your jobs, who is on them, and the changes travellers send you.",
    "To stop password guessing and floods of new accounts: a scrambled form of the email used to log in, or of the network address used to sign up or open a demo, with a count. It is cleared out by later attempts once 15 minutes have passed.",
  ]],
  ["What it never asks for", [
    "Passport numbers, nationalities, dates of birth, or photos of documents. Please do not put them in a note either.",
    "An exemption such as a residence permit can say something about a person’s status. Only add the ones the count needs.",
  ]],
  ["Who can see it", [
    "Only the account that owns the workspace. There are no shared accounts and no public profiles.",
    <>A traveller with a personal link sees their own dates, the company name, and nothing about anyone else. Anyone who has the link can open it, so send it to that person only. It stops working after {LINK_DAYS} days, or when you cancel it.</>,
    "Whoever runs the server this copy of Crew90 is on can reach the database. Ask them if you need to know more.",
  ]],
  ["The free check", [
    <>Dates in the <Link className="link" href="/check">free check</Link> stay in your browser. If you copy a link to share them, the dates are in the link itself, after the # sign, which browsers do not send to a server.</>,
  ]],
  ["Cookies and other companies", [
    <>There is one cookie. It keeps you logged in for up to {SESSION_DAYS} days.</>,
    "There are no trackers, no advertising and no analytics. Crew90 sends your data to no other company. Fonts are served from here too.",
  ]],
  ["How long it is kept", [
    "Until you delete it. Trips that ended more than 12 months ago no longer change any count, so settings offers to delete them together.",
    <>A demo workspace is deleted when it is more than {DEMO_DAYS} days old and the next visitor opens a demo.</>,
  ]],
  ["Getting a copy, and deleting", [
    "On a person’s page you can download everything stored about them, or delete them with all their trips and links.",
    "In settings you can download the whole workspace, or delete it with everyone in it and your account.",
    "Deleting takes effect at once in the database. It does not reach backups or logs that the person running the server may keep, or files you have already downloaded.",
  ]],
];

export default function PrivacyPage() {
  return (
    <SiteShell>
      <article className="mx-auto max-w-[84rem] px-4 py-8 sm:px-6">
        <h1>Privacy</h1>
        <p className="mt-2 max-w-[65ch] text-lg">Crew90 holds other people&rsquo;s travel dates. It keeps as little as the count needs. Tell your crew that you use it.</p>
        <div className="mt-8 border-t border-line-strong">
          {PARTS.map(([title, points]) => (
            <section key={title} className="grid gap-x-12 gap-y-2 border-b border-line py-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
              <h2>{title}</h2>
              <ul className="max-w-[70ch] list-disc space-y-2 pl-5">{points.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </section>
          ))}
        </div>
      </article>
    </SiteShell>
  );
}
