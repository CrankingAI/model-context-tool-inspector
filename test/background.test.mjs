/**
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';

const state = {
  activeTab: { id: 1, url: 'https://example.test/' },
  actionError: undefined,
  frameError: undefined,
  tabMessageError: undefined,
  tabMessages: [],
  runtimeMessages: [],
  runtimeMessageCatchAttached: false,
  grantedOrigins: ['<all_urls>'],
};

let onActivated;
let onRuntimeMessage;

globalThis.chrome = {
  sidePanel: {
    setPanelBehavior: () => Promise.resolve(),
  },
  tabs: {
    query: async () => [state.activeTab],
    sendMessage: async (...args) => {
      state.tabMessages.push(args);
      if (state.tabMessageError) throw state.tabMessageError;
    },
    onActivated: {
      addListener(listener) {
        onActivated = listener;
      },
    },
    onUpdated: { addListener() {} },
  },
  webNavigation: {
    getAllFrames: async () => {
      if (state.frameError) throw state.frameError;
      return [{ url: state.activeTab.url }];
    },
    onCompleted: { addListener() {} },
  },
  action: {
    setBadgeText: async () => {
      if (state.actionError) throw state.actionError;
    },
    setIcon: async () => {
      if (state.actionError) throw state.actionError;
    },
    setBadgeBackgroundColor: async () => {
      if (state.actionError) throw state.actionError;
    },
  },
  scripting: {
    executeScript: async () => {},
  },
  permissions: {
    contains: async ({ origins }) => origins.every((o) => state.grantedOrigins.includes(o)),
  },
  runtime: {
    onInstalled: { addListener() {} },
    onMessage: {
      addListener(listener) {
        onRuntimeMessage = listener;
      },
    },
    sendMessage(message) {
      state.runtimeMessages.push(message);
      return {
        catch() {
          state.runtimeMessageCatchAttached = true;
          return Promise.resolve();
        },
      };
    },
  },
};

await import(`../background.js?background-test=${Date.now()}`);

function reset(overrides = {}) {
  state.activeTab = { id: 1, url: 'https://example.test/' };
  state.actionError = undefined;
  state.frameError = undefined;
  state.tabMessageError = undefined;
  state.tabMessages = [];
  state.runtimeMessages = [];
  state.runtimeMessageCatchAttached = false;
  state.grantedOrigins = ['<all_urls>'];
  Object.assign(state, overrides);
}

test('does not message tabs whose URL cannot host the content script', async () => {
  reset({ activeTab: { id: 41, url: 'chrome://extensions/' } });

  await onActivated({ tabId: 41 });

  assert.equal(state.tabMessages.length, 0);
});

test('handles a tab disappearing during an asynchronous badge refresh', async () => {
  reset({ frameError: new Error('No tab with id: 42.') });

  await assert.doesNotReject(onActivated({ tabId: 1 }));
  assert.equal(state.runtimeMessages.length, 0);
});

const NO_RECEIVER = new Error('Could not establish connection. Receiving end does not exist.');

test('handles the absence of a sidebar when reporting a message failure', async () => {
  reset({ tabMessageError: NO_RECEIVER });

  await onActivated({ tabId: 1 });

  assert.equal(state.runtimeMessages.length, 1);
  assert.match(state.runtimeMessages[0].message, /isn't running in this page yet\. Reload the page/);
  assert.equal(state.runtimeMessageCatchAttached, true);
});

test('explains a tab whose URL is hidden for lack of site access', async () => {
  reset({ activeTab: { id: 1 }, grantedOrigins: [] });

  await onActivated({ tabId: 1 });

  assert.equal(state.tabMessages.length, 0);
  assert.equal(state.runtimeMessages.length, 1);
  assert.match(state.runtimeMessages[0].message, /no access to this site.*Site access/s);
});

test('explains a hidden URL with all-sites access as a browser page', async () => {
  reset({ activeTab: { id: 1 } });

  await onActivated({ tabId: 1 });

  assert.equal(state.tabMessages.length, 0);
  assert.match(state.runtimeMessages[0]?.message ?? '', /browser pages such as chrome:\/\//);
});

test('asks for lasting site access when access is only for this visit', async () => {
  reset({ tabMessageError: NO_RECEIVER, grantedOrigins: [] });

  await onActivated({ tabId: 1 });

  assert.match(state.runtimeMessages[0]?.message ?? '', /no access to this site/);
});

test('does not second-guess a no-receiver error on a site the extension can access', async () => {
  reset({ tabMessageError: NO_RECEIVER, grantedOrigins: ['https://example.test/*'] });

  await onActivated({ tabId: 1 });

  assert.match(state.runtimeMessages[0]?.message ?? '', /Reload the page/);
});

test('passes other messaging errors through unchanged', async () => {
  reset({ tabMessageError: new Error('Something else broke.') });

  await onActivated({ tabId: 1 });

  assert.deepEqual(state.runtimeMessages, [{ message: 'Something else broke.' }]);
});

test('handles a tab closing while its tool count updates', async () => {
  reset({ actionError: new Error('No tab with id: 43.') });

  onRuntimeMessage({ tools: [] }, { tab: { id: 43 }, frameId: 0 }, () => {});
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(state.runtimeMessages.length, 0);
});

test('returns an empty origin list when the sender tab disappears', async () => {
  reset({ frameError: new Error('No tab with id: 44.') });
  let response;

  const keepChannelOpen = onRuntimeMessage(
    { action: 'GET_FRAME_ORIGINS' },
    { tab: { id: 44 }, frameId: 0 },
    (value) => {
      response = value;
    },
  );
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(keepChannelOpen, true);
  assert.deepEqual(response, []);
});
