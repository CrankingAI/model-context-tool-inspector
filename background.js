/**
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAllFrameOrigins, explainTabError, describeMissingAccess } from './utils.js';

// Allows users to open the side panel by clicking the action icon.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// Inject content script in all tabs first.
chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({});
  tabs.forEach(({ id: tabId }) => {
    chrome.scripting
      .executeScript({
        target: { tabId, allFrames: true },
        files: ['content.js'],
      })
      .catch(() => {});
  });
});

// Update badge text (tool count) and icon color per tab; the red icon
// variants mark a page with registered WebMCP tools.
const DEFAULT_ICON = { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' };
const ACTIVE_ICON = { 16: 'icons/icon16-active.png', 32: 'icons/icon32-active.png', 48: 'icons/icon48-active.png', 128: 'icons/icon128-active.png' };
const CONTENT_SCRIPT_PROTOCOLS = new Set(['http:', 'https:', 'file:']);

chrome.tabs.onActivated.addListener(({ tabId }) => updateBadge(tabId));
chrome.tabs.onUpdated.addListener((tabId) => updateBadge(tabId));
chrome.webNavigation.onCompleted.addListener(({ tabId }) => updateBadge(tabId));

async function updateBadge(tabId) {
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id !== tabId) return;

    await Promise.all([
      chrome.action.setBadgeText({ text: '', tabId }),
      chrome.action.setIcon({ tabId, path: DEFAULT_ICON }),
      chrome.action.setBadgeBackgroundColor({ color: '#2563eb' }),
    ]);

    // Chrome hides the URL of a tab the extension has no access to (Site
    // access "On click" or not listing this site). Say so, rather than leave
    // the side panel showing the previous page's tools.
    if (tab.url === undefined) {
      await reportMessage(await describeMissingAccess(tab));
      return;
    }

    // Content scripts cannot run on browser UI pages such as
    // chrome://extensions, so there is no receiver to query there.
    if (!canHostContentScript(tab.url)) return;

    const fromOrigins = await getAllFrameOrigins(tab.id);
    const message = { action: 'LIST_TOOLS', fromOrigins };
    await chrome.tabs.sendMessage(tabId, message, { frameId: 0 });
  } catch (error) {
    await reportError(error, tab);
  }
}

function canHostContentScript(url) {
  try {
    return CONTENT_SCRIPT_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

async function reportError(error, tab) {
  const message = error?.message || String(error);
  // Tabs can disappear between an event firing and the asynchronous badge
  // refresh. That is expected lifecycle churn, not an actionable error.
  if (/No tab with id|The tab was closed|Invalid tab ID/.test(message)) return;
  await reportMessage(await explainTabError(error, tab));
}

async function reportMessage(message) {
  // No side panel open means no receiver; that is fine.
  await chrome.runtime.sendMessage({ message }).catch(() => {});
}

chrome.runtime.onMessage.addListener(({ action, tools }, { tab, frameId }, sendResponse) => {
  // Fresh frame origins for a toolchange-driven refresh (the message carries
  // type: 'internal' so the sidebar's listener ignores it).
  if (action == 'GET_FRAME_ORIGINS') {
    if (!tab?.id) {
      sendResponse([]);
      return;
    }
    getAllFrameOrigins(tab.id).then(sendResponse, () => sendResponse([]));
    return true;
  }
  if (action == 'INJECT_GET_FRAME_ID') {
    if (!tab?.id) {
      sendResponse();
      return;
    }
    chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: getFrameId,
    }).catch(() => {}).finally(sendResponse);
    return true;
  }
  if (action == 'GET_FRAME_ID') {
    sendResponse(frameId);
    return;
  }
  if (tools !== undefined && tab?.id) {
    const text = tools.length ? `${tools.length}` : '';
    Promise.all([
      chrome.action.setBadgeText({ text, tabId: tab.id }),
      chrome.action.setIcon({ tabId: tab.id, path: tools.length ? ACTIVE_ICON : DEFAULT_ICON }),
    ]).catch(reportError);
  }
});

// Listen for frameId requests from a window and sends it back.
function getFrameId() {
  // This function is re-injected on every INJECT_GET_FRAME_ID request;
  // only register the listener once per document.
  if (window.webmcpFrameIdListenerInstalled) return;
  window.webmcpFrameIdListenerInstalled = true;
  window.addEventListener('message', async ({ data, source, origin }) => {
    if (data.action !== 'GET_FRAME_ID') return;
    for (let i = 0; i < 10; i++) {
      const frameId = await chrome.runtime.sendMessage({ action: 'GET_FRAME_ID' });
      if (frameId != null) {
        return source.postMessage({ action: 'GET_FRAME_ID_RESPONSE', frameId }, origin);
      }
      await new Promise(r => setTimeout(r, 100)); // wait 100ms before retrying
    }
    console.debug('[WebMCP] failed to get frameId after 10 attempts');
  });
}
