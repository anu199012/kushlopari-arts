/** Site-wide details used for page titles, search results and link previews. */
export const SITE_URL = 'https://kushalopariarts.in';
export const SITE_NAME = 'Kushalopari Arts';

export const DEFAULT_TITLE = 'Kushalopari Arts | Handmade Portraits & Art by Dileep Kampati';
export const DEFAULT_DESCRIPTION =
  'Custom hand-drawn portraits and artwork by artist Dileep Kampati: pencil portraits, blood art, watercolour, oil paintings, caricatures, pet portraits and string art. Order on WhatsApp.';

/** 1200x630 image shown when the site is shared on WhatsApp, Facebook, Instagram, etc. */
export const SHARE_IMAGE = `${SITE_URL}/og-image.jpg`;

/** "Blood Art" -> "Blood Art | Kushalopari Arts" */
export const pageTitle = (title?: string) => (title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE);
