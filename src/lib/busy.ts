/** v6.4: a spinner while an import or update runs, so a big file never looks like a frozen app. */
import { toast } from 'sonner';

export async function withSpinner<T>(label: string, work: () => T | Promise<T>): Promise<T> {
  const id = toast.loading(label);
  await new Promise(r => setTimeout(r, 30)); // let the spinner paint before heavy work starts
  try { return await work(); } finally { toast.dismiss(id); }
}
