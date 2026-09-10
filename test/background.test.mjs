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

test('handles the absence of a sidebar when reporting a message failure', async () => {
  reset({ tabMessageError: new Error('Could not establish connection. Receiving end does not exist.') });

  await onActivated({ tabId: 1 });

  assert.deepEqual(state.runtimeMessages, [
    { message: 'Could not establish connection. Receiving end does not exist.' },
  ]);
  assert.equal(state.runtimeMessageCatchAttached, true);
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
