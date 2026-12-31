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
import { RawTranslateResponse } from "@/types/providers/libretranslate";
import { ProviderError } from "@/errors";
import { getTimestamp } from "@/utils/utils";
import {
  AuthTokenData,
  ChatStreamResponse,
  FailedDetailResponse,
  FailedErrorResponse,
  FailedResponse,
  Session,
  TokenFullResponseData,
  TokenRequestData,
  TokenResponseData,
} from "@/types/providers/operaaria";
import { randomBase64 } from "@/utils/secure";

const DEFAULT_REQUEST_COUNT = 9999999;
const AUTH_HEADERS = {
  "User-Agent": "okhttp/5.3.2",
  "x-requested-with": "XMLHttpRequest",
  "x-opera-client-cache": "1",
};

export default class OperaAriaProvider extends BaseProvider {
  apiUrlPlaceholder = "https://composer.opera-api.com";
  originPlaceholder = "chrome-extension://igpdmclhhlcpoindmhkhillbfhdgoegm";
  accountsUrl = "https://oauth2.opera-api.com";
  authUrl = "https://auth.opera.com";
  headers = {
    "Content-Type": "application/json",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 OPR/134.0.0.0",
  };
  clientId = "opera_gx-client";
  signupClientId = "opera_gx";
  clientSecret =
    "QyZbrAGWtLwsInvhmVmdJcY8HrejkzmPBd1hg3JIylMejn4cpJfZQMvwtA2IE4qA";
  requestsAvailable = DEFAULT_REQUEST_COUNT;

  session?: Session;

  constructor(options: BaseProviderOpts = {}) {
    super(options);
    this.updateData(options);
  }

  async getSession() {
    if (!this.session || this.requestsAvailable < 10) {
      this.session = await this.createSession();
      this.requestsAvailable = DEFAULT_REQUEST_COUNT;
      return this.session;
    }

    const timestamp = getTimestamp();
    if (this.session.creationTimestamp + this.session.maxAge > timestamp) {
      return this.session;
    }

    this.session = await this.refreshSession();
    return this.session;
  }

  async retryFetch<T>(
    url: string,
    options: Record<string, unknown>,
    timeout: number,
    attempts: number,
    handler: (res: Response) => Promise<T>,
  ): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      try {
        const res = await this.fetch(url, {
          ...options,
          timeout,
          signal: controller.signal,
        });
        return await handler(res);
      } catch (err) {
        lastError = err;
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw lastError;
  }

  getOpts(
    body?: FormData | string,
    headers: Record<string, string> = {},
    method: RequestMethod = "POST",
  ) {
    return {
      method,
      headers: {
        ...this.headers,
        Referer: this.origin,
        Origin: this.origin,
        ...headers,
      },
      body,
      // AI takes more time to translate
      timeout: 10000,
      ...this.fetchOpts,
    };
  }

  isErrorRes<T extends object>(
    res: Response,
    data: T | FailedResponse,
  ): data is FailedResponse {
    return (
      res.status > 399 ||
      Object.hasOwn(data, "error") ||
      Object.hasOwn(data, "detail")
    );
  }

  getOriginByPath(path: string) {
    if (path.startsWith("/account/v2/")) {
      return this.authUrl;
    } else if (path.startsWith("/oauth2/v1/")) {
      return this.accountsUrl;
    }

    return this.apiUrl;
  }

  async request<T extends object>(
    path: string,
    body?: FormData | string,
    headers: Record<string, string> = {},
    method: RequestMethod = "POST",
  ): Promise<ProviderResponse<T>> {
    const options = this.getOpts(body, headers, method);
    try {
      const origin = this.getOriginByPath(path);
      const { res, data } = await this.retryFetch(
        `${origin}${path}`,
        options,
        2000,
        3,
        async (response) => ({
          res: response,
          data: (await response.json()) as T,
        }),
      );
      if (this.isErrorRes(res, data)) {
        throw new ProviderError(
          (data as FailedErrorResponse)?.error ??
            (data as FailedDetailResponse)?.detail ??
            res.statusText,
        );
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

  async requestRaw(
    path: string,
    body?: FormData | string,
    headers: Record<string, string> = {},
    method: RequestMethod = "POST",
  ): Promise<ProviderResponse<string>> {
    const options = this.getOpts(body, headers, method);
    try {
      const origin = this.getOriginByPath(path);
      const { res, text } = await this.retryFetch(
        `${origin}${path}`,
        options,
        3500,
        3,
        async (response) => ({
          res: response,
          text: await response.text(),
        }),
      );
      if (res.status > 399) {
        let message = text || res.statusText;
        try {
          const data = JSON.parse(text) as FailedResponse;
          message =
            (data as FailedErrorResponse)?.error ??
            (data as FailedDetailResponse)?.detail ??
            message;
        } catch {
          // Keep raw response text as error message
        }

        throw new ProviderError(message);
      }

      return {
        success: true,
        data: text,
      };
    } catch (err) {
      return {
        success: false,
        data: (err as Error)?.message,
      };
    }
  }

  async requestToken<T extends TokenRequestData = TokenRequestData>(
    data: T,
  ): Promise<
    T["grant_type"] extends "auth_token"
      ? TokenFullResponseData
      : TokenResponseData
  > {
    const body = new URLSearchParams(data as Record<string, string>).toString();
    const res = await this.request<
      (typeof data)["grant_type"] extends "auth_token"
        ? TokenFullResponseData
        : TokenResponseData
    >("/oauth2/v1/token/", body, {
      ...AUTH_HEADERS,
      "Content-Type": "application/x-www-form-urlencoded",
    });
    if (!res.success) {
      throw new ProviderError(
        `Failed to request token with grant_types "${data.grant_type}"`,
      );
    }

    return res.data;
  }

  async createSession() {
    const initData = await this.requestToken({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      grant_type: "client_credentials",
      scope: "anonymous_account",
    });

    const authTokenRes = await this.request<AuthTokenData>(
      "/account/v2/external/anonymous/signup",
      JSON.stringify({
        client_id: this.signupClientId,
      }),
      {
        ...AUTH_HEADERS,
        Authorization: `Bearer ${initData.access_token}`,
        Accept: "application/json",
        "Content-Type": "application/json; charset=utf-8",
      },
    );
    if (!this.isSuccessProviderRes(authTokenRes)) {
      // detail property exists if Authorization header invalid
      throw new ProviderError("Failed to get auth token");
    }

    const { expires_in, access_token, refresh_token } = await this.requestToken(
      {
        client_id: this.signupClientId,
        auth_token: authTokenRes.data.token,
        grant_type: "auth_token",
        scope: "shodan:aria",
      },
    );

    return {
      creationTimestamp: getTimestamp(),
      maxAge: expires_in,
      accessToken: access_token,
      refreshToken: refresh_token,
      encryptionKey: randomBase64(),
    };
  }

  async refreshSession() {
    if (!this.session) {
      throw new ProviderError("Session not found");
    }

    const { refreshToken, encryptionKey } = this.session;
    const { expires_in, access_token } = await this.requestToken({
      client_id: this.signupClientId,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: "shodan:aria",
    });

    return {
      creationTimestamp: getTimestamp(),
      maxAge: expires_in,
      accessToken: access_token,
      // refreshToken doesn't have exp field
      refreshToken,
      encryptionKey,
    };
  }

  parseStreamMessage(text: string) {
    let message = "";
    let hasStreamEvent = false;

    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) {
        continue;
      }

      hasStreamEvent = true;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "null" || payload === "[DONE]") {
        continue;
      }

      let data: ChatStreamResponse;
      try {
        data = JSON.parse(payload) as ChatStreamResponse;
      } catch {
        continue;
      }

      if (typeof data.throttling?.requests_available === "number") {
        this.requestsAvailable = data.throttling.requests_available;
      }

      const errorMessage =
        typeof data.error === "string" ? data.error : data.error?.message;
      if (errorMessage || data.detail) {
        throw new ProviderError(errorMessage ?? data.detail ?? "Unknown error");
      }

      const part = data.response?.message;
      if (typeof part === "string") {
        message += part;
      }
    }

    if (!hasStreamEvent) {
      try {
        const data = JSON.parse(text) as ChatStreamResponse;
        const part = data.response?.message;
        if (typeof part === "string") {
          return part;
        }
      } catch {
        // Ignore non-JSON response
      }
    }

    return message;
  }

  async requestChat(
    payload: Record<string, unknown>,
    uiLang: Lang,
    errorMessage: string,
  ) {
    const { accessToken, encryptionKey } = await this.getSession();
    const res = await this.requestRaw(
      "/api/v2/a-chat",
      JSON.stringify({
        stream: false,
        linkify: true,
        sia: true,
        linkify_version: 3,
        supported_features: [],
        file_attachments: [],
        request_source: "side_panel",
        ...payload,
        encryption: {
          key: encryptionKey,
        },
      }),
      {
        Authorization: `Bearer ${accessToken}`,
        "X-Opera-UI-Language": uiLang,
        "X-Opera-Timezone": "+00:00",
        Accept: "text/event-stream",
      },
    );
    if (!this.isSuccessProviderRes(res)) {
      throw new ProviderError(res.data ?? errorMessage);
    }

    return this.parseStreamMessage(res.data).trim();
  }

  async rawTranslate(
    text: string | string[],
    lang: Lang = "en-ru",
  ): Promise<RawTranslateResponse> {
    if (Array.isArray(text)) {
      // opera aria translate doesn't have native support array translation
      // Initialize session once before parallel requests
      await this.getSession();
      const results = await Promise.allSettled(
        text.map((str) => {
          return this.rawTranslate(str, lang);
        }),
      );

      return results.reduce<RawTranslateResponse>(
        (res, result) => {
          if (result.status === "rejected") {
            res.translations.push("");
            return res;
          }

          const {
            value: { lang, translations },
          } = result;
          res.lang = lang;
          res.translations.push(...translations);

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
    const message = await this.requestChat(
      {
        query: text,
        query_mode: "ai_prompt_translate",
      },
      toLang,
      "Failed to translate your text",
    );

    if (
      !message ||
      message === "What language would you like me to translate it into?"
    ) {
      throw new ProviderError(
        "Invalid target language or text language equal to target",
      );
    }

    return {
      lang: `${fromLang}-${toLang}`,
      translations: [message],
    };
  }

  /**
   * The total limit of characters per request is 64k chars
   *
   * Responses may be delayed because translation is performed by a neural network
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
   * The total limit of characters per request is 64k chars
   *
   * Responses may be delayed because language detection is performed by a neural network
   */
  async detect(text: string): Promise<DetectResponse> {
    // few-shot prompting
    const lang = await this.requestChat(
      {
        query: `You are a professional Language detector. Your task is to understand the language of the text. You MUST only respond with the language code in the iso 6391 format.
text: Добро пожаловать на мой веб-сайт
output: ru

text: Hello my friend
output: en

text: こんにちは、何故か読書す。
output: ja

text: Привіт, ти думаєш в цьому є сенс?
output: uk

text: Tôi không hiểu, bạn đang cố gắng đạt được điều gì?
output: vi

text: ${text}
output: `,
      },
      "en",
      "Failed to detect language",
    );
    if (!lang) {
      throw new ProviderError("Failed to detect language");
    }

    return {
      lang,
      score: null,
    };
  }

  getLangs(): Promise<GetLangsResponse> {
    return Promise.resolve([
      "bn",
      "bg",
      "be",
      "ca",
      "cs",
      "da",
      "de",
      "en",
      "et",
      "el",
      "fi",
      "hr",
      "hi",
      "id",
      "it",
      "kn",
      "ko",
      "lt",
      "lv",
      "ms",
      "pt",
      "ro",
      "sr",
      "sk",
      "sl",
      "sv",
      "th",
      "tr",
      "vi",
      "nl",
      "ru",
      "uk",
      "ja",
      "pl",
      "fr",
    ]);
  }
}
