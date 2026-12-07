/**
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

async function getAllFrameOrigins(tabId) {
  const frames = await chrome.webNavigation.getAllFrames({ tabId });
  const origins = frames
    ?.map((frame) => {
      try {
        return new URL(frame.url).origin;
      } catch (e) {
        return 'null';
      }
    })
    ?.filter((origin) => origin !== 'null') ?? [];

  return [...new Set(origins)];
}

const NO_RECEIVER = /Receiving end does not exist/;

const NO_SITE_ACCESS =
  'This extension has no access to this site. In chrome://extensions, open Details ' +
  'for this extension and set Site access to “On all sites” (or add this site under ' +
  '“On specific sites”), then reload the page.';
const BROWSER_PAGE = "The inspector can't run on this page: browser pages such as chrome:// don't allow extensions.";
const NOT_LOADED = "The inspector isn't running in this page yet. Reload the page.";

// Turns an error from messaging the tab's content script into advice. Chrome's
// own text ("Could not establish connection. Receiving end does not exist.")
// doesn't say why nothing answered; the usual reason is that Site access is
// "On click" or doesn't include this site, so no content script was injected.
async function explainTabError(error, tab) {
  const message = error?.message || String(error);
  if (!NO_RECEIVER.test(message)) return message;
  return (await describeMissingAccess(tab)) ?? NOT_LOADED;
}

// Explains why the extension can't reach a tab, or returns undefined when it
// can. Chrome hides tab.url from an extension that has neither the "tabs"
// permission nor host access to the tab, so a missing URL means no access.
async function describeMissingAccess(tab) {
  const hasAllSites = await chrome.permissions
    .contains({ origins: ['<all_urls>'] })
    .catch(() => false);
  if (tab?.url === undefined) return hasAllSites ? BROWSER_PAGE : NO_SITE_ACCESS;
  if (hasAllSites) return undefined;
  let origin;
  try {
    origin = new URL(tab.url).origin;
  } catch {
    return undefined;
  }
  // Access granted only for this visit (clicking the icon under "On click")
  // ends at the next navigation, so ask for lasting access.
  const hasSite = await chrome.permissions
    .contains({ origins: [`${origin}/*`] })
    .catch(() => true);
  return hasSite ? undefined : NO_SITE_ACCESS;
}

export { getAllFrameOrigins, explainTabError, describeMissingAccess };
