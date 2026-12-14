import Head from 'expo-router/head';
import React from 'react';

import { DEFAULT_DESCRIPTION, SITE_URL, pageTitle } from '@/constants/site';

type Props = {
  /** Page name, e.g. "Blood Art". Omit for the home page. */
  title?: string;
  description?: string;
  /** Path of this page, e.g. "/explore". Used for the link-preview URL. */
  path?: string;
  /** Keep the page out of search results (e.g. admin). */
  noindex?: boolean;
};

/**
 * Per-page <title>, description and link-preview tags (web only; no-op on native).
 * Site-wide tags (share image, site name, icons) live in app/+html.tsx.
 */
export function PageHead({ title, description = DEFAULT_DESCRIPTION, path, noindex }: Props) {
  const fullTitle = pageTitle(title);
  const url = path ? `${SITE_URL}${path}` : undefined;

  return (
    <Head>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {url ? <meta property="og:url" content={url} /> : null}
      {noindex ? <meta name="robots" content="noindex, nofollow" /> : null}
    </Head>
  );
}
