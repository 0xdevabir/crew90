import { MeShell } from "./shell";

/** The same page for a wrong, expired or cancelled link. It must not say which. */
export default function LinkNotFound() {
  return (
    <MeShell>
      <h1>This link does not work</h1>
      <p className="mt-3 max-w-[60ch] text-lg">Links stop working after a while and can be cancelled. Ask the person who sent it to you for a new one.</p>
      <p className="mt-2 max-w-[60ch] text-quiet">If you copied it from a message, check that you copied all of it.</p>
    </MeShell>
  );
}
