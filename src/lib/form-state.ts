export type FormState = { ok?: boolean; message?: string; error?: string; fields?: Record<string, string> };
export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;
