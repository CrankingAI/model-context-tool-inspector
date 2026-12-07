# WebMCP - Model Context Tool Inspector (DevPartners)

[![CI](https://github.com/CrankingAI/model-context-tool-inspector/actions/workflows/ci.yml/badge.svg)](https://github.com/CrankingAI/model-context-tool-inspector/actions/workflows/ci.yml)

> **DevPartners fork.** This is a derivative of the upstream
> [beaufortfrancois/model-context-tool-inspector](https://github.com/beaufortfrancois/model-context-tool-inspector),
> extended with multi-provider LLM support (Microsoft Foundry / Azure OpenAI alongside Gemini)
> and assorted fixes. It is not the Chrome Web Store build; the name, icon, and tooltip carry a
> DevPartners marker so the two can't be confused when installed side by side.

A Chrome Extension that allows developers to inspect, monitor, and execute WebMCP tools manually or with an LLM (Google Gemini or Microsoft Foundry, including Azure OpenAI).

## Prerequisites

**Important:**  You must enable the "WebMCP for testing" flag in `chrome://flags` to turn it on in Chrome 150.0.7861.0 or higher.

## Installation

This fork is installed from source. (The [Chrome Web Store listing](https://chromewebstore.google.com/detail/model-context-tool-inspec/gbpdfapgefenggkahomfgkhfehlcenpd) is the upstream original, without this fork's changes.)

### Install from source

1.  **Download the Source:**
    Clone this repository or download the source files into a directory.

2.  **Install dependencies:**
    In the directory, run `npm install`.

3.  **Open Chrome Extensions:**
    Navigate to `chrome://extensions/` in your browser address bar.

4.  **Enable Developer Mode:**
    Toggle the **Developer mode** switch in the top right corner of the Extensions page.

5.  **Load Unpacked:**
    Click the **Load unpacked** button that appears in the top left. Select the directory containing `manifest.json` (the folder where you saved the files).

6.  **Check Site access:**
    Under the extension's **Details**, set **Site access** to **On all sites**, or list the sites you inspect under **On specific sites**. With **On click**, the inspector reaches a page only after you click its icon, and loses it at the next navigation; the side panel then says the extension has no access to the site.

## Usage

1.  **Navigate to a Page:**
    Open a web page that exposes Model Context tools.

2.  **Open the Inspector:**
    Click the extension's action icon (the puzzle piece or pinned icon) in the Chrome toolbar. This will open the **Side Panel**.

3.  **Inspect Tools:**
    * The extension will inject a content script to query the page.
    * A table will appear listing all available tools found on the page.

4.  **Execute a Tool:**
    * **Tool:** Select the desired tool from the dropdown menu.
    * **Input Arguments:** Enter the arguments for the tool in the text area.
        * *Note:* The input must be valid JSON (e.g., `{"text": "hello world"}`).
    * Click **Execute Tool**.

5.  **Exercise Tools with an LLM (optional):**
    * Pick an AI provider (Google Gemini or Microsoft Foundry / Azure OpenAI) in the **︙** menu next to the User Prompt field.
    * Set your credentials with the corresponding button:
        * **Gemini:** an [API key](https://aistudio.google.com/apikey); pick the model in the **︙** menu.
        * **Microsoft Foundry / Azure OpenAI:** your resource endpoint, the name of a model deployment that supports function calling, and an API key. Any Foundry chat model that speaks the OpenAI chat completions syntax works:
            * *Azure OpenAI* deployments (e.g., `gpt-4o`): use the bare resource endpoint, e.g. `https://myresource.openai.azure.com` or `https://myresource.services.ai.azure.com`.
            * *Other Foundry models sold by Azure* with function calling, such as DeepSeek, Grok, or Llama: use the bare resource endpoint too (they share the `/openai/v1` route).
            * *Microsoft MAI frontier models* (e.g., `MAI-Thinking-1`): append the MAI route to the endpoint, e.g. `https://myresource.services.ai.azure.com/mai/v1`.
            * Endpoints already ending in a `/v1` route or in `/chat/completions` are used as-is, so any OpenAI-compatible endpoint works. Claude on Foundry is *not* supported (it uses the Anthropic-native API).
    * Type a prompt (or accept a suggested one) and click **Send**. The model can then call the page's WebMCP tools to answer.

## Troubleshooting

### The side panel lists no tools on a page that has them

Before 1.10.5, the side panel showed Chrome's raw error when it couldn't reach the page:

![Side panel showing "Could not establish connection. Receiving end does not exist." above "No tools registered yet in undefined"](docs/images/no-site-access-panel.png)

From 1.10.5 it says "This extension has no access to this site" instead. Either way, the usual cause is **Site access**. With **On click**, Chrome injects the inspector's content script only after you click its icon, and withdraws access at the next navigation. So a tool call can work on one page and the panel can find nothing on the next. Chrome also hides the tab's URL from the extension, which is why the old message ended in "undefined". The page's own tools are not at fault.

To fix it:

1.  Open `chrome://extensions` and click **Details** on the inspector's card:

    ![The inspector's card in chrome://extensions, with Details, Remove and Errors buttons](docs/images/extension-card-details.png)

    The Details page opens:

    ![The top of the Details page: "WebMCP - Model Context Tool Inspector (DevPartners)", switched on, with its description](docs/images/details-page.png)

2.  Under **Site access**, open the menu and choose **On all sites**. To limit the inspector to the sites you test, choose **On specific sites** and add them instead.

    ![The Site access menu open, "On click" checked and "On all sites" highlighted](docs/images/site-access-choose-all-sites.png)

    It should now read:

    ![Site access set to "On all sites"](docs/images/site-access-all-sites.png)

3.  Optional: to inspect pages in Incognito windows, also turn on **Allow in Incognito**. Extensions don't run there by default.

    ![The "Allow in Incognito" switch, turned on](docs/images/allow-in-incognito.png)

4.  Reload the page you're inspecting. The toolbar icon turns red with the tool count, and the side panel lists the tools.

If the menu won't keep your choice, a managed Chrome profile may be setting extension policy; check `chrome://policy` for `ExtensionSettings`.

## Disclaimer

This is not an officially supported Google product. This project is not
eligible for the [Google Open Source Software Vulnerability Rewards
Program](https://bughunters.google.com/open-source-security).
