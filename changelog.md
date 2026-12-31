# 1.13.0

## Lib

- Added support Google Translate provider
- Fixed Opera Aria provider
- Fixed Libre Translate provider (session secret request and stable cookie fingerprint)

## Workspace

- Bump depends

# 1.12.1

## Lib

- Added auto route Deepl API for free users based on api key
- Fixed `//` in Deepl API paths
- Fixed usage `DetectError` for all methods in DeeplAPIProvider

## Workspace

- Bump depends

# 1.12.0

## Lib

- Added support Deepl API (only with API key)

## Workspace

- Bump depends

# 1.11.0

## Lib

- Removed typebox support
- Bump user agent

## Workspace

- Migrate build logic to TSDown. Also, now you can build lib with Node
- Bump depends

# 1.10.0

## Lib

- Fixed Yandex Translate with `html` format
- Updated Yandex Translate session logic:
  - now, it's use local generation instead of old request `/sessions` endpoint
  - now, we send real `requestsCount` in `id` param

## Workspace

- Bump depends

# 1.0.9

## Lib

- Updated provider user agents
- Bumped Libre Translate script version to `1.9.6`
- Marked Opera Aria provider as unstable in docs

## Workspace

- Bump depends
- Replaced **ESLint**/**Prettier**/**Husky** with **Oxlint**/**Oxfmt**/**Lefthook**
- Updated build script to reuse `build:default` and clean `dist` via Node fs
- Migrated doc examples to `typedoc-plugin-include-example` v3

# 1.0.8

## Lib

- Added support Opera Aria AI translate/detect language (Has banned topics + has Geo restrictions)
- Improved bypass Libre Translate secure
- Fixed Yandex Cloud translate without API key
- Bumped Libre Translate script version
- Yandex Cloud types interfaces replaced with types

## Workspace

- Bump depends

# 1.0.7

## Lib

- Fix Bing Translate with `Standard` tone

## Workspace

- Bump depends

# 1.0.6

## Lib

- Added support Libre Translate
- Added support Bing Translate
- Moved `isSuccessProviderRes` method to base provider
- Some typings improvements

## Workspace

- Bump depends

# 1.0.5

## Lib

- Added support [new YandexGPT translation model](https://habr.com/ru/companies/yandex/articles/884416/)
- Removed sonarjs rule comments
- Rewritted typebox generation logic with `@toil/typebox-genx`

## Workspace

- Bump depends

# 1.0.4

## Lib

- Added exports all types and providers

## Workspace

- Updated build logic
- Now docs generating by GH actions
- Removed dist and docs from git repo
- Bump depends

# 1.0.3

- Fix invalid getLangs example in README
- Removed eslint-plugin-sonarjs package

# 1.0.2

- Added text format param for rawTranslate method for MSEdge and YandexTranslate

# 1.0.1

- Fix providers export
- Fix typescript paths building
- Fix providers mismatch apiUrl property name with base provider
- Fix set properties (apiUrl, origin and etc) for provider

# 1.0.0

- Initial release
