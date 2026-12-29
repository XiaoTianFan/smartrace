# English and Chinese display contract

Smartplay supports English (`en`) and Simplified Chinese (`zh-CN`). The top-right header control changes the interface immediately through a shared React context. Language changes affect presentation, including accessible labels, track and turn names, driving guidance, telemetry, vehicle settings, model assumptions, sources, statuses and validation feedback. They do not change a study's physical inputs, optimization result or playback position.

## Preference and runtime ownership

`src/main.tsx` wraps the app in `I18nProvider` from `src/i18n/index.tsx`. `useI18n()` returns `{ language, locale, setLanguage, t }`. The pure translator and preference helpers live in `src/i18n/translate.ts` and are usable outside React.

An explicit `en` or `zh-CN` choice is saved under `smartplay.language.v1`. If no valid saved choice exists, the primary browser language selects Chinese when it begins with `zh`; otherwise the app uses English. Traditional-Chinese browser preferences currently select the supported Simplified Chinese interface. The language switch still works for the current visit if browser storage is unavailable.

The provider updates the document's `lang`, page title and description. Preference storage is independent of study persistence, named presets and shared URL fragments. A shared study therefore opens in the recipient's preferred language. No schema migration or optimization rerun is needed for display translations.

## Dictionary organization

Canonical English source strings are message keys. They remain in the UI and source datasets; Chinese strings live in display dictionaries.

| File under `src/i18n/` | Content ownership |
| --- | --- |
| `common.zh.ts` | Header controls, shared messages, generic validation and common values. |
| `views.zh.ts` | Map/3D controls, inspector, telemetry, friction circle and sector overlays. |
| `dialogs.zh.ts` | Drawers, vehicle editor, parameter labels/help and dialog validation. |
| `content.zh.ts` | Track and corner names, track descriptions, vehicle assumptions and dynamic model prose. |
| `guides.zh.ts` | Direction-specific entry, apex, exit and time-gain guidance. |
| `notes.zh.ts` | Track/model notes and elevation metadata. |
| `sources.zh.ts` | Source titles, provenance annotations and support categories. |

`translate.ts` merges these dictionaries into `chineseMessages`. A duplicate source key is overridden by the later dictionary in the merge, so contributors should place each message in its appropriate owner and avoid conflicting duplicates. Identical wording used in several views can share one key.

English renders the original source with supplied variables substituted. Chinese first looks for an exact key, then checks registered templates against assembled runtime messages, then falls back to the source. Missing optional text renders as an empty string. This fallback preserves unknown user-authored or imported content; it is not a substitute for translating newly shipped application text.

## Adding interface text

Use the complete English message as the key, including its exact punctuation and spacing. Translate visible text, input labels, placeholders, titles, screen-reader labels and SVG accessible descriptions. Do not assemble translated sentences from unrelated fragments.

```tsx
const { t, locale } = useI18n();

<button aria-label={t('Export {name}', { name: preset.name })}>
  {t('Export JSON')}
</button>
<time>{new Date(preset.updatedAt).toLocaleDateString(locale)}</time>
```

Add matching entries to the responsible dictionary:

```ts
'Export {name}': '导出 {name}',
'Export JSON': '导出 JSON',
```

Placeholder names must be identical in both languages. Supply display translations for semantic variable values explicitly, such as `t(track.name)` or `t('right')`; retain names entered by the user. Numbers, source hashes, commit IDs and URLs must not be changed by translation. Use the supplied locale for ordinary date/count formatting; retain explicit precision and units for technical readouts and portable numeric data.

Keep status and error state in its canonical English form and call `t(message)` when rendering. Storing an already translated sentence prevents an open dialog or existing status from following a language change. Memoized display strings and effects that depend on language must include `t` or `language` in their dependencies. If future canvas/WebGL labels are baked into textures, regenerate those display assets on a locale change without rebuilding physical geometry.

## Dynamic model and validation messages

Model outputs and exported assumptions remain canonical English. Register a template when a runtime message contains measured or configured values:

```ts
'Steering estimate uses {wheelbase} m wheelbase and {ratio}:1 ratio.':
  '转向估算采用 {wheelbase} m 轴距与 {ratio}:1 转向传动比。',
```

The renderer can then call `t(assumption)` on an assembled message such as `Steering estimate uses 3.10 m wheelbase and 12:1 ratio.`. The translator matches the full source string, preserves captured values and translates a captured value only when that value itself has an exact dictionary entry. Longer, more specific templates are tried first. Templates require enough fixed prose to avoid treating a bare identifier or arbitrary name as a sentence.

Prefer explicit `t('Message {value}', { value })` for new UI messages. Use assembled-message matching for canonical engine output and existing validation errors. Keep full-sentence templates narrow; avoid overlapping general templates that could capture unrelated user content. Vehicle range-error translations are generated from the shared parameter definitions, so label, range and unit changes must remain consistent with those definitions.

## Adding tracks and other datasets

Add English names, descriptions, corner labels, guides, notes and provenance to their existing data contracts. Render through `t(...)` and add the corresponding dictionary entries. Translate technical qualifications accurately: estimated geometry, unverified alignment, source resolution and model limitations must retain their meaning. Proper organization names, legal attribution, citations and URLs can remain in their original form.

Stable IDs such as `indy-f1-2000`, `T13`, direction values `forward`/`reverse`, schema fields and physical units stay unchanged. Do not replace canonical dataset strings with Chinese, translate JSON exports, or include locale in optimization fingerprints. The [optimized baseline policy](baseline-policy-v9.md) applies identically in either language.

Track search is deliberately bilingual independently of the selected display language. `src/lib/trackSearch.ts` indexes canonical names, identifiers, country, venue aliases and layout-era aliases. When adding a venue or variant, add its Chinese name and common English/Chinese spellings there as well as its display translations. Some Traditional Chinese aliases are supported for searching even though the interface locale is Simplified Chinese.

User-entered study and vehicle configuration names remain user text. Export filename sanitization supports Unicode letters and numbers, allowing Chinese names to survive JSON downloads. Import/export payloads retain their existing format markers and schemas.

## Typography and extension to more languages

The existing Latin fonts remain bundled locally. Chinese uses the system-font fallbacks declared in `src/styles.css`, with locale-specific compact sizing and spacing. Do not add external font requests or assume every platform has the same CJK metrics. Review long track names, dense panels and mobile controls when changing translations.

To add another locale, extend the `Language` type, dictionary selection and preference resolver in `translate.ts`; update document metadata and the header control; add any required font fallbacks and search aliases; and extend coverage tests. Preserve the English source-key contract and portable data identities. The current implementation has two explicit locales rather than a runtime locale-download system.

## Verification contract

Focused automated checks are available through:

```sh
node --import tsx --test tests/i18n.test.ts tests/trackSearch.test.ts
npx tsc --noEmit
git diff --check
```

The locale tests enumerate installed track names, nontrivial corner labels, model notes, elevation metadata, source annotations, direction-specific guidance and stock vehicle definitions. They also check language preference, English preservation, template placeholders and unknown-content fallback. Track-search tests cover Chinese venue/country names and dated variants. Extend these checks when adding a new content family or a dynamic message pattern; passing dataset coverage alone does not prove every new component is wrapped in `t(...)`.

Browser verification must separately cover language switching with open dialogs, validation feedback, playback and both viewing modes; preserved candidate/baseline state; preference persistence; bilingual search; and dense desktop/mobile layouts. This document specifies that verification scope and does not record a completed v9 browser QA result. Release evidence belongs in a dated QA record.
