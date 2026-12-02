import { URL_API_GETALL_TEMPO_CATEGORIES } from "@/utils/routes";
import type { TempoCategoryOption } from "@/types/formTypes";

export default async function getTempoCategorySelectList(): Promise<
  TempoCategoryOption[]
> {
  const res = await fetch(URL_API_GETALL_TEMPO_CATEGORIES);
  if (!res.ok) {
    throw new Error(
      `[getTempoCategorySelectList] Failed to fetch tempo categories (${res.status})`,
    );
  }
  return res.json();
}
