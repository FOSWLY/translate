export type FetchFunction = (
  input: string | URL | Request,
  init?: any,
) => Promise<Response>;

export type Lang = string;
export type LangPair = `${string}-${string}`;

export enum TranslationService {
  /**
   * The total limit of characters per request is 10k chars
   */
  yandexbrowser = "yandexbrowser",
  /**
   * Translate limit is 2k chars
   *
   * Detect limit is 1k chars
   */
  yandexcloud = "yandexcloud",
  /**
   * The total limit of characters per request is 10k chars
   */
  yandextranslate = "yandextranslate",
  /**
   * The total limit of characters per request is 10k chars
   */
  yandexgpt = "yandexgpt",
  /**
   * The total limit of characters per request is 50k chars
   */
  msedge = "msedge",
  /**
   * The total limit of characters per request is 1k chars
   */
  bing = "bing",
  /**
   * The total limit of characters per request is 2k chars
   */
  libretranslate = "libretranslate",
  /**
   * Translate limit is 64k chars
   *
   * Detect limit is 64k chars
   *
   * Responses may be delayed because translation is performed by a neural network
   */
  operaaria = "operaaria",
  /**
   * Translate limit is 128KiB per request
   *
   * Detect limit is unknown
   */
  deeplapi = "deeplapi",
  /**
   * The total limit of characters per request is 5k chars
   */
  google = "google",
}

export type TranslationOpts = {
  service?: TranslationService;
  fetchFn?: FetchFunction; // e.g. GM_fetch, ofetch.native and etc
  fetchOpts?: Record<string, unknown>; // e.g. { dispatcher: ... }
  apiUrl?: string;
  apiKey?: string;
  apiExtra?: unknown;
  allowUnsafeEval?: boolean;
  origin?: string;
  headers?: Record<string, unknown>;
};
