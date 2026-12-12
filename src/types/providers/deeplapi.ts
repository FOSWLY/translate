export type FailedResponse = {
  message: string;
  code?: string;
};

export type DetectionStatus =
  | "success"
  | "insufficient_confidence"
  | "unsupported_language"
  | "no_language_detected";
export type DetectResult = {
  detected_language: string;
  detection_status: DetectionStatus;
};

export type DetectResponse = {
  results: DetectResult[];
};

export type LanguageItemStatus = "stable" | "beta" | "early_access";
export type LanguageItem = {
  lang: string;
  name: string;
  usable_as_source: boolean;
  usable_as_target: boolean;
  status: LanguageItemStatus;
  features: Record<
    string,
    {
      status: LanguageItemStatus;
    }
  >;
};

export type SkipTranslationMemoryReason =
  | "not_found"
  | "language_pair_not_supported";

export type SkippedTranslationMemory = {
  translation_memory_id: string;
  reason: SkipTranslationMemoryReason;
};

export type TranslationMemoryMatchTextRange = {
  start: number;
  end: number;
};

export type TranslationMemoryMatch = {
  translation_memory_id: string;
  segment_id: string;
  match_score: number;
  text_ranges: TranslationMemoryMatchTextRange[];
};

export type TranslationCustomization = {
  glossary_ids: string[];
  skipped_translation_memories: SkippedTranslationMemory[];
  translation_memory_search_capped: boolean;
  translation_memory_matches: TranslationMemoryMatch[];
};

export type TranslationItem = {
  /**
   * @note uppercase
   */
  detected_source_language: string;
  text: string;
  billed_characters?: number;
  /**
   * e.g. "quality_optimized"
   */
  model_type_used?: string;
  tag_handling_version: "v2" | "v1";
  customizations?: TranslationCustomization;
};

export type TranslationFormality =
  | "default"
  | "more"
  | "less"
  | "prefer_more"
  | "prefer_less";
export type TranslationModelType =
  | "quality_optimized"
  | "prefer_quality_optimized"
  | "latency_optimized";

export type TranslationOpts = {
  text: string[];
  /**
   * @note uppercase
   */
  target_lang: string;
  /**
   * @note uppercase
   */
  source_lang?: string;
  context?: string;
  show_billed_characters?: boolean;
  /**
   * 0 - no splitting at all, whole input is treated as one sentence
   * 1 - splits on punctuation and on newlines
   * nonewlines - splits on punctuation only, ignoring newlines
   *
   * @default
   * "1" when tag_handling is not set to html
   * "nonewlines" when tag_handling=html
   */
  split_sentences?: "0" | "1" | "nonewlines";
  /**
   * @default false
   */
  preserve_formatting?: boolean;
  formality?: TranslationFormality;
  model_type?: TranslationModelType;
  /**
   * @note Cannot be used together with glossary_ids
   */
  glossary_id?: string;
  /**
   * Maximum array length: 5
   *
   * @note Cannot be used together with glossary_id.
   */
  glossary_ids?: string[];
  style_id?: string;
  translation_memory_id?: string;
  /**
   * 0 <= x <= 100
   */
  translation_memory_threshold?: number;
  /**
   * @default false
   */
  show_translation_memory_matches?: boolean;
  /**
   * @note Up to 10 custom instructions can be specified, each with a maximum of 300 characters
   */
  custom_instructions?: string[];
  /**
   * @note Cannot be combined with customizations, glossary_id, glossary_ids, style_id, translation_memory_id, translation_memory_threshold or custom_instructions. A request that combines them is rejected with 400 Bad Request. A style profile that does not exist or that
   */
  style_profile_id?: string;
  /**
   * @note Cannot be used together with style_profile_id, glossary_id, glossary_ids, style_id, translation_memory_id, translation_memory_threshold or custom_instructions
   */
  customizations?: {
    glossary_ids?: string[];
    style_rule_id?: string;
    /**
     * @note Up to 10 custom instructions can be specified, each with a maximum of 300 characters
     */
    custom_instructions?: string[];
    translation_memories?: {
      id: string;
      threshold?: number;
    }[];
    /**
     * @note Up to 10 example documents whose style, tone and terminology the translation adapts to, in the order they should be applied
     */
    example_document_ids?: string[];
    on_no_match: "fail" | "skip";
  };
  tag_handling?: "xml" | "html";
  /**
   * @default "v2"
   */
  tag_handling_version?: "v2" | "v1";
  /**
   * @default true
   */
  outline_detection?: boolean;
  non_splitting_tags?: string[];
  splitting_tags?: string[];
  ignore_tags?: string[];
};

export type TranslationResponse = {
  translations: TranslationItem[];
};

export type GetLangsResource =
  | "translate_text"
  | "translate_document"
  | "glossary"
  | "voice"
  | "write"
  | "style_rules"
  | "translation_memory"
  | "example_documents";
