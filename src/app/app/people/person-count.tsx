"use client";

import { useMemo } from "react";
import { CountView, ResultText } from "@/components/count-view";
import { ResultNotices } from "@/components/notices";
import { evaluateOne, type PlanSettings } from "@/lib/plan";
import { parseDay, type PersonInput } from "@/lib/rules";

export function PersonCount({ input, settings, titles }: { input: PersonInput; settings: PlanSettings; titles: Record<string, string> }) {
  const result = useMemo(() => evaluateOne(input, settings), [input, settings]);
  return (
    <>
      <section className="panel p-4 sm:p-5" aria-label="Result">
        <ResultText result={result} />
        <div className="mt-4"><ResultNotices exemptions={input.exemptions.length > 0} /></div>
      </section>
      {input.stays.length > 0 && <CountView result={result} asOf={parseDay(settings.today)} titles={titles} cyprusJoins={settings.config.cyprusJoins} />}
    </>
  );
}
