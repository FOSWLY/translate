import BaseProvider from "./base";
import config from "@/config/config";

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
  DetectResponse as DeepleDetectResponse,
  TranslationResponse as DeepleTranslationResponse,
  FailedResponse,
  GetLangsResource,
  LanguageItem,
  TranslationOpts,
} from "@/types/providers/deeplapi";
import {
  DetectError,
  GetLangsError,
  ProviderError,
  TranslateError,
} from "@/errors";

/**
 * limit is 128KiB per request
 */
export default class DeeplAPIProvider extends BaseProvider {
  freeApiUrl = "https://api-free.deepl.com";
  apiUrlPlaceholder = "https://api.deepl.com";
  originPlaceholder = "https://api.deepl.com";
  headers = {
    "Content-Type": "application/json",
    "User-Agent": config.userAgent,
  };

  constructor(options: BaseProviderOpts = {}) {
    super(options);
    this.updateData(options);
  }

  // https://github.com/DeepL/deepl-rust/blob/main/src/auth.rs
  static isFreeApiKey(apiKey: string) {
    return apiKey.endsWith(":fx");
  }

  /**
   * get api url based on api key
   */
  getKeyBasedApiUrl() {
    // ignore for custom api url
    if (this.apiUrl !== this.apiUrlPlaceholder) {
      return this.apiUrl;
    }

    if (DeeplAPIProvider.isFreeApiKey(this.apiKey ?? "")) {
      return this.freeApiUrl;
    }

    return this.apiUrlPlaceholder;
  }

  getOpts(
    body: unknown,
    headers: Record<string, string> = {},
    method: RequestMethod = "POST",
  ) {
    return {
      method,
      headers: {
        ...this.headers,
        Referer: this.origin,
        Origin: this.origin,
        Authorization: `DeepL-Auth-Key ${this.apiKey}`,
        ...headers,
      },
      body,
      ...this.fetchOpts,
    };
  }

  isErrorRes<T extends object>(
    res: Response,
    data: T | FailedResponse,
  ): data is FailedResponse {
    return res.status > 399 && Object.hasOwn(data, "message");
  }

  async request<T extends object>(
    path: string,
    body: unknown = null,
    headers: Record<string, string> = {},
    method: RequestMethod = "POST",
  ): Promise<ProviderResponse<T>> {
    const options = this.getOpts(body, headers, method);

    try {
      const res = await this.fetch(
        `${this.getKeyBasedApiUrl()}${path}`,
        options,
      );
      if (path === "/v3/detect/language" && res.status === 404) {
        throw new ProviderError(
          "Language detection isn't available for your DeepL API key",
        );
      }

      const data = (await res.json()) as T;
      if (this.isErrorRes<T>(res, data)) {
        throw new ProviderError(data.message ?? res.statusText);
      }

      return {
        success: true,
        data,
      };
    } catch (err) {
      return {
        success: false,
        data: (err as Error)?.message,
      };
    }
  }

  async rawDetect(text: string[]): Promise<DeepleDetectResponse> {
    const res = await this.request<DeepleDetectResponse>(
      "/v3/detect/language",
      JSON.stringify({
        text,
      }),
    );
    if (!this.isSuccessProviderRes<DeepleDetectResponse>(res)) {
      throw new DetectError(res.data);
    }

    return res.data;
  }

  async rawTranslate(
    options: TranslationOpts,
  ): Promise<DeepleTranslationResponse> {
    const res = await this.request<DeepleTranslationResponse>(
      "/v2/translate",
      JSON.stringify(options),
    );
    if (!this.isSuccessProviderRes<DeepleTranslationResponse>(res)) {
      throw new TranslateError(res.data);
    }

    return res.data;
  }

  /**
   * The total limit is 128KiB per request
   */
  async translate(
    text: string | string[],
    lang: Lang = "en-ru",
  ): Promise<TranslationResponse> {
    if (!Array.isArray(text)) {
      text = [text];
    }

    const { fromLang, toLang } = this.parseLang(lang);
    const result = await this.rawTranslate({
      text,
      source_lang: fromLang.toUpperCase(),
      target_lang: toLang.toUpperCase(),
    });

    const translations = result.translations.map(
      (translation) => translation.text,
    );

    return {
      lang: `${fromLang}-${toLang}`,
      translations,
    };
  }

  async detect(text: string): Promise<DetectResponse> {
    const result = await this.rawDetect([text]);
    const detectResult = result.results[0];
    if (detectResult.detection_status !== "success") {
      throw new DetectError(detectResult.detection_status);
    }

    return {
      lang: detectResult.detected_language,
      score: null,
    };
  }

  async rawGetLangs(resource: GetLangsResource): Promise<LanguageItem[]> {
    const res = await this.request<LanguageItem[]>(
      `/v3/languages?resource=${resource}`,
      undefined,
      undefined,
      "GET",
    );
    if (!this.isSuccessProviderRes<LanguageItem[]>(res)) {
      throw new GetLangsError(res.data);
    }

    return res.data;
  }

  async getLangs(): Promise<GetLangsResponse> {
    const raw = await this.rawGetLangs("translate_text");
    return raw.map((item) => item.lang);
  }
}
