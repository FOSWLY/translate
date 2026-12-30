import BaseProvider from "./base";

import { Lang } from "@/types/client";
import {
  BaseProviderOpts,
  DetectResponse,
  GetLangsResponse,
  ProviderResponse,
  RequestMethod,
  TranslationResponse,
} from "@/types/providers/base";
import {
  RawTranslateResponse,
  Session,
  TranslateSegment,
  TranslateSuccessResponse,
} from "@/types/providers/google";
import { ProviderError, TranslateError } from "@/errors";
import { getTimestamp } from "@/utils/utils";

const TRANSLATE_RPC_ID = "MkEWBc";

export default class GoogleTranslateProvider extends BaseProvider {
  apiUrlPlaceholder = "https://translate.google.com";
  originPlaceholder = "https://translate.google.com";
  headers = {
    "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
  };
  session?: Session;

  constructor(options: BaseProviderOpts = {}) {
    super(options);
    this.updateData(options);
  }

  async getSession() {
    const timestamp = getTimestamp();
    if (
      this.session &&
      this.session.creationTimestamp + this.session.maxAge > timestamp
    ) {
      return this.session;
    }

    this.session = await this.createSession();
    return this.session;
  }

  getOpts(
    body?: string,
    headers: Record<string, string> = {},
    method: RequestMethod = "POST",
  ) {
    return {
      method,
      headers: {
        ...this.headers,
        Referer: `${this.origin}/`,
        Origin: this.origin,
        ...headers,
      },
      body,
      // Google Translate page and batch requests may take longer than 3s
      timeout: 10000,
      ...this.fetchOpts,
    };
  }

  parseBatchResponse<T = unknown>(content: string): T {
    const rows: unknown[] = [];

    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("[[")) {
        continue;
      }

      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          rows.push(...parsed);
        }
      } catch {
        // Skip service lines that aren't valid JSON rows
      }
    }

    const result = rows.find(
      (row): row is [string, string, string | null] =>
        Array.isArray(row) &&
        row[0] === "wrb.fr" &&
        row[1] === TRANSLATE_RPC_ID,
    );
    if (!result || typeof result[2] !== "string") {
      const errorRow = rows.find(
        (row): row is [string, number, ...unknown[]] =>
          Array.isArray(row) && row[0] === "er",
      );
      if (errorRow) {
        throw new ProviderError(
          `Google Translate returned error ${String(errorRow[1])}`,
        );
      }

      throw new ProviderError("Failed to parse Google Translate response");
    }

    return JSON.parse(result[2]) as T;
  }

  async request<T = unknown>(
    path: string,
    body?: string,
    headers: Record<string, string> = {},
    method: RequestMethod = "POST",
  ): Promise<ProviderResponse<T>> {
    const options = this.getOpts(body, headers, method);

    try {
      const res = await this.fetch(`${this.apiUrl}${path}`, options);
      const content = await res.text();
      if (res.status !== 200) {
        throw new ProviderError(content || res.statusText);
      }

      return {
        success: true,
        data: this.parseBatchResponse<T>(content),
      };
    } catch (err) {
      return {
        success: false,
        data: (err as Error)?.message,
      };
    }
  }

  parseLangs(content: string): Lang[] {
    let searchFrom = 0;
    while (true) {
      const start = content.indexOf('["auto",', searchFrom);
      if (start === -1) {
        return [];
      }

      const end = content.indexOf("]", start);
      if (end === -1) {
        return [];
      }

      try {
        const langs = JSON.parse(content.slice(start, end + 1)) as unknown;
        if (
          Array.isArray(langs) &&
          langs.length > 50 &&
          langs.includes("en") &&
          langs.includes("ru") &&
          langs.every((lang) => typeof lang === "string")
        ) {
          return (langs as Lang[]).filter((lang) => lang !== "auto");
        }
      } catch {
        // Search next language list occurrence
      }

      searchFrom = start + 1;
    }
  }

  async createSession(): Promise<Session> {
    const options = this.getOpts(undefined, {}, "GET");
    const res = await this.fetch(
      `${this.apiUrl}/?sl=en&tl=ru&op=translate`,
      options,
    ).catch(() => null);
    if (!res || res.status !== 200) {
      throw new ProviderError("Failed to request create session");
    }

    const content = await res.text();
    const fSid = /"FdrFJe":"([^"]+)"/.exec(content)?.[1];
    const bl = /"cfb2h":"([^"]+)"/.exec(content)?.[1];
    if (!fSid || !bl) {
      throw new ProviderError("Failed to parse session tokens");
    }

    return {
      creationTimestamp: getTimestamp(),
      maxAge: 3600,
      fSid,
      bl,
      langs: this.parseLangs(content),
    };
  }

  joinSegments(segments: TranslateSegment[]) {
    let result = "";

    for (const segment of segments) {
      if (!Array.isArray(segment)) {
        continue;
      }

      const piece = segment[0];
      if (typeof piece !== "string" || !piece) {
        continue;
      }

      if (!result) {
        result = piece;
      } else if (/^\s/.test(piece) || /\s$/.test(result)) {
        result += piece;
      } else {
        result += ` ${piece}`;
      }
    }

    return result;
  }

  parseTranslation(
    data: TranslateSuccessResponse,
    fromLang: Lang,
    toLang: Lang,
  ) {
    const resultItem = data?.[1]?.[0]?.[0];
    const segments = resultItem?.[5];
    let translation = "";

    if (Array.isArray(segments)) {
      translation = this.joinSegments(segments);
    } else if (typeof resultItem?.[0] === "string") {
      translation = resultItem[0];
    }

    const detectedLang =
      (typeof data?.[2] === "string" && data[2]) ||
      (typeof data?.[1]?.[3] === "string" && data[1][3]) ||
      fromLang;
    const resToLang =
      (typeof data?.[1]?.[1] === "string" && data[1][1]) || toLang;

    return {
      translation,
      detectedLang,
      resToLang,
    };
  }

  async rawTranslate(
    text: string | string[],
    lang: Lang = "en-ru",
  ): Promise<RawTranslateResponse> {
    if (Array.isArray(text)) {
      // Google Translate doesn't have native support array translation
      // Initialize session once before parallel requests
      await this.getSession();
      const results = await Promise.allSettled(
        text.map((str) => this.rawTranslate(str, lang)),
      );

      return results.reduce<RawTranslateResponse>(
        (res, result) => {
          if (result.status === "rejected") {
            res.translations.push("");
            return res;
          }

          res.lang = result.value.lang;
          if (result.value.detectedLanguage) {
            res.detectedLanguage = result.value.detectedLanguage;
          }
          res.translations.push(...result.value.translations);

          return res;
        },
        {
          // placeholder
          lang: "auto-en",
          translations: [],
        },
      );
    }

    const { fromLang, toLang } = this.parseLang(lang);
    const session = await this.getSession();
    const params = new URLSearchParams({
      rpcids: TRANSLATE_RPC_ID,
      "source-path": "/",
      "f.sid": session.fSid,
      bl: session.bl,
      hl: "en",
      "soc-app": "1",
      "soc-platform": "1",
      "soc-device": "1",
      _reqid: String(Math.floor(100000 + Math.random() * 900000)),
      rt: "c",
    }).toString();
    const inner = JSON.stringify([[text, fromLang, toLang, true], [null]]);
    const fReq = JSON.stringify([[[TRANSLATE_RPC_ID, inner, null, "generic"]]]);
    const body = new URLSearchParams({
      "f.req": fReq,
      at: "",
    }).toString();

    const res = await this.request<TranslateSuccessResponse>(
      `/_/TranslateWebserverUi/data/batchexecute?${params}`,
      body,
    );
    if (!this.isSuccessProviderRes(res)) {
      throw new TranslateError(res.data);
    }

    const { translation, detectedLang, resToLang } = this.parseTranslation(
      res.data,
      fromLang,
      toLang,
    );
    return {
      lang: `${detectedLang}-${resToLang}`,
      translations: [translation],
      detectedLanguage: detectedLang,
    };
  }

  /**
   * The total limit of characters per request is 5k chars
   */
  async translate(
    text: string | string[],
    lang: Lang = "en-ru",
  ): Promise<TranslationResponse> {
    const { lang: resLang, translations } = await this.rawTranslate(text, lang);
    return {
      lang: resLang,
      translations,
    };
  }

  /**
   * The total limit of characters per request is 5k chars
   */
  async detect(text: string): Promise<DetectResponse> {
    const res = await this.rawTranslate(text, `auto-${this.baseLang}`);
    const lang = res.detectedLanguage;
    if (!lang || lang === "auto") {
      throw new ProviderError("Failed to detect language");
    }

    return {
      lang,
      score: null,
    };
  }

  async getLangs(): Promise<GetLangsResponse> {
    const session = await this.getSession();
    return session.langs ?? [];
  }
}
