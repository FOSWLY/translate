import { Lang, LangPair } from "../client";

export type Session = {
  creationTimestamp: number; // in secs
  maxAge: number;
  fSid: string;
  bl: string;
  langs?: Lang[];
};

export type TranslateSegment = [string, ...unknown[]];

export type TranslateResultItem = [
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  TranslateSegment[] | null,
  ...unknown[],
];

export type TranslateSuccessResponse = [
  unknown,
  [TranslateResultItem[], Lang, number, Lang, ...unknown[]],
  Lang,
  ...unknown[],
];

export type RawTranslateResponse = {
  lang: LangPair;
  translations: string[];
  detectedLanguage?: Lang;
};
