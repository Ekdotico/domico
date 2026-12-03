/**
 * Font loading configuration.
 *
 * The package ships configuration, not font files. All three families are
 * SIL OFL 1.1 and redistributable, but `next/font/google` fetches and
 * self-hosts them at build time, emitting preload hints and a size-adjust
 * fallback automatically. Vendoring the binaries would give up that pipeline
 * and gain nothing.
 *
 * Each family exposes the CSS variable that the token layer expects. Wire all
 * three at the application root, then the `--font-serif`, `--font-sans`, and
 * `--font-mono` tokens resolve.
 *
 * IMPORTANT, and it is not a style preference: `next/font` is a COMPILE-TIME
 * transform, and it requires every option to be an explicitly written literal
 * at the call site. It cannot be handed this object.
 *
 *     const serif = Crimson_Pro(fontConfig.serif);   // Font loader values must
 *                                                   // be explicitly written
 *                                                   // literals
 *     const serif = Crimson_Pro({ ...fontConfig.serif });          // Unexpected
 *                                                                 // spread
 *
 * Both forms fail the build, and neither fails typecheck — which is how they
 * reached a branch that had passed typecheck, lint and tests. So the options are
 * retyped at the call site, and `fontConfig` below is the statement of what they
 * must say rather than a value to pass:
 *
 *   import { Crimson_Pro, Commissioner, Fira_Code } from 'next/font/google';
 *
 *   const serif = Crimson_Pro({
 *     subsets: ['latin'], display: 'swap',
 *     variable: '--font-crimson-pro', style: ['normal', 'italic'],
 *   });
 *   const sans = Commissioner({
 *     subsets: ['latin'], display: 'swap', variable: '--font-commissioner',
 *   });
 *   const mono = Fira_Code({
 *     subsets: ['latin'], display: 'swap', variable: '--font-fira-code',
 *   });
 *
 *   <html className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
 *
 * The serif has a fourth family beside it, for Greek only. Crimson Pro has no
 * Greek, and `--font-serif` names Gentium Book Plus after it, so Greek in the
 * reading serif takes one known face instead of a different one per operating
 * system. An application that sets a writer's text loads it:
 *
 *   import { Gentium_Book_Plus } from 'next/font/google';
 *
 *   const greekSerif = Gentium_Book_Plus({
 *     subsets: ['greek', 'greek-ext'], display: 'swap', preload: false,
 *     weight: ['400', '700'], style: ['normal', 'italic'],
 *     variable: '--font-gentium-book-plus',
 *   });
 *
 *   <html className={`${serif.variable} ${greekSerif.variable} …`}>
 *
 * The stack names both families, `'Crimson Pro', 'Gentium Book Plus'`, and
 * does not read their variables. Two measured facts of `next/font` (Next 16.4.6,
 * webpack and Turbopack, built and in development) force that:
 *
 *   - `subsets` chooses what is preloaded and nothing else. The stylesheet
 *     declares every subset of the family, Latin included, each with its
 *     `unicode-range`. So Gentium Book Plus must stand after Crimson Pro,
 *     which answers the Latin first, or it would draw the serif's Latin.
 *   - The variable of Crimson Pro carries a second face, built on a local
 *     system font with no `unicode-range`, which answers every code point,
 *     Greek included, before anything after the variable in a stack. Naming
 *     the family skips it. Turbopack ignores `adjustFontFallback: false`, so
 *     that option is no way round it.
 *
 * `variable` is still set, because the loader writes its CSS only once its
 * class is in the page. An application that has not loaded the companion has
 * no face of that name, and the stack reads as it did before.
 *
 * Because that duplication cannot be removed, it should be guarded. praktico
 * asserts in `src/app/layout.test.ts` that every option `fontConfig` declares is
 * present at the call site, deriving the expected set from this module — so the
 * copy stays honest even though it is a copy. Do the same in any consumer.
 *
 * The serif MUST request the italic axis. `.theme-btn.active .theme-name` and
 * the `.lede` utility both set `font-style: italic` on `--font-serif`, so an
 * application that omits it renders a browser-synthesised oblique on every page.
 *
 * For a non-Next consumer, `fontFaceUrls` gives the equivalent stylesheet
 * hrefs; define the same three CSS variables yourself.
 *
 * Amended 2026-08-09. The earlier specification named Source Serif 4, Inter
 * Tight, and JetBrains Mono. The families below are canonical.
 */

export const fontVariables = {
  serif: '--font-crimson-pro',
  /** The serif's Greek companion, named after Crimson Pro in the `--font-serif` stack. The stack names the family, not this variable. */
  greekSerif: '--font-gentium-book-plus',
  sans: '--font-commissioner',
  mono: '--font-fira-code',
} as const;

/** Roles, and the family that fills each. Never mix roles. */
export const fontFamilies = {
  serif: 'Crimson Pro',
  /** Not a fourth role: the serif's Greek, which Crimson Pro lacks. */
  greekSerif: 'Gentium Book Plus',
  sans: 'Commissioner',
  mono: 'Fira Code',
} as const;

/**
 * Options objects for `next/font/google`.
 *
 * `display: 'swap'` is deliberate. The fallback stacks in the token source are
 * chosen to be metric-sympathetic, so a swap does not reflow the reading
 * column, and showing text immediately matters more than avoiding one repaint.
 *
 * The serif requests italic as well as normal: the `.lede` utility and MDX
 * emphasis both use it, and a synthesised oblique is visibly worse.
 */
export const fontConfig = {
  serif: {
    subsets: ['latin'],
    display: 'swap',
    variable: fontVariables.serif,
    style: ['normal', 'italic'],
  },
  /**
   * The serif's Greek companion. `subsets` here only picks what would be
   * preloaded: the loader declares every subset, each with its own
   * `unicode-range`, so Gentium Book Plus can answer Latin too, and the stack
   * keeps it after Crimson Pro for that reason. `preload: false` because most
   * pages carry no Greek, and the files then load when Greek first appears.
   * The family is not variable: it ships 400 and 700, so a run at `--fw-medium`
   * draws its Greek in the 400 and a heading at `--fw-semi` in the 700. The italic is requested for the reason the
   * serif's is.
   */
  greekSerif: {
    subsets: ['greek', 'greek-ext'],
    display: 'swap',
    preload: false,
    weight: ['400', '700'],
    variable: fontVariables.greekSerif,
    style: ['normal', 'italic'],
  },
  sans: {
    subsets: ['latin'],
    display: 'swap',
    variable: fontVariables.sans,
  },
  mono: {
    subsets: ['latin'],
    display: 'swap',
    variable: fontVariables.mono,
  },
} as const;

/** Google Fonts stylesheet URLs, for consumers outside the Next font pipeline. */
export const fontFaceUrls = {
  serif:
    'https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,200..900;1,200..900&display=swap',
  /**
   * Google's stylesheet declares every subset of the family, Latin included,
   * each with its own `unicode-range`. Take it whole: the stack names Crimson
   * Pro first, which answers the Latin, and Gentium Book Plus answers what it
   * does not, Greek and Greek Extended above all.
   */
  greekSerif:
    'https://fonts.googleapis.com/css2?family=Gentium+Book+Plus:ital,wght@0,400;0,700;1,400;1,700&display=swap',
  sans: 'https://fonts.googleapis.com/css2?family=Commissioner:wght@400;500;600;700&display=swap',
  mono: 'https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500&display=swap',
} as const;

/** SPDX identifiers, so a consumer can generate an attribution page. */
export const fontLicences = {
  'Crimson Pro': 'OFL-1.1',
  'Gentium Book Plus': 'OFL-1.1',
  Commissioner: 'OFL-1.1',
  'Fira Code': 'OFL-1.1',
} as const;
