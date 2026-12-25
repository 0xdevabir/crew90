import { ActionForm, Submit } from "@/components/form/action-form";
import { openDemo } from "./actions";

export function OpenDemo({ className }: { className?: string }) {
  return <ActionForm action={openDemo}><Submit className={className ?? "btn"}>Open the demo</Submit></ActionForm>;
}

export function DemoOffer() {
  return (
    <div className="mt-7 border-t border-line pt-5">
      <p className="mb-3">Or look around first. The demo has an invented crew of 12 and needs no account. It is deleted after a week.</p>
      <OpenDemo />
    </div>
  );
}
