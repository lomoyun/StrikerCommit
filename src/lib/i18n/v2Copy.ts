import type { Language } from "./copy";
import { v2CopyEn } from "./v2CopyEn";
import { v2CopyZh } from "./v2CopyZh";

export const v2Copy = {
  en: v2CopyEn,
  zh: v2CopyZh,
} as const;

export type V2Copy = (typeof v2Copy)[Language];
