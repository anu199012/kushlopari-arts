import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

import { SHARE_IMAGE, SITE_NAME } from '@/constants/site';

/**
 * This file is web-only and used to configure the root HTML for every
 * web page during static rendering.
 *
 * The contents of this function only run in Node.js environments and
 * do not have access to the DOM or browser APIs.
 */
export default function Root({ children }: PropsWithChildren) {
    return (
        <html lang="en">
            <head>
                <meta charSet="utf-8" />
                <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
                <meta
                    name="viewport"
                    content="width=device-width, initial-scale=1, shrink-to-fit=no"
                />

                {/* Site-wide link-preview tags (WhatsApp, Facebook, Instagram, X).
                    Per-page title/description come from components/page-head.tsx. */}
                <meta property="og:site_name" content={SITE_NAME} />
                <meta property="og:type" content="website" />
                <meta property="og:locale" content="en_IN" />
                <meta property="og:image" content={SHARE_IMAGE} />
                <meta property="og:image:width" content="1200" />
                <meta property="og:image:height" content="630" />
                <meta property="og:image:alt" content={`${SITE_NAME} logo`} />
                <meta name="twitter:card" content="summary_large_image" />
                <meta name="twitter:image" content={SHARE_IMAGE} />
                <meta name="theme-color" content="#000000" />
                <link rel="apple-touch-icon" href="/apple-touch-icon.png" />

                {/* 
          This disables the browser's scroll restoration feature to avoid 
          flickering on initial load.
        */}
                <ScrollViewStyleReset />

                {/* 
          Disable body scrolling on web. This makes ScrollView components work 
          closer to how they do on native. 
        */}
                <style dangerouslySetInnerHTML={{ __html: `body { overflow: hidden; }` }} />

                {/* Helper to ensure Ionicons font is loaded via CDN as a fallback if local asset fails */}
                <style dangerouslySetInnerHTML={{
                    __html: `
          @font-face {
            font-family: 'Ionicons';
            src: url('/fonts/Ionicons.ttf') format('truetype');
            font-weight: normal;
            font-style: normal;
          }
        `}} />
            </head>
            <body>{children}</body>
        </html>
    );
}
