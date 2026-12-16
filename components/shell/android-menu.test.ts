import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AndroidMenu, AndroidMenuLinks, readAndroidMenu } from "./android-menu";

const labels = {
  diagnostics: "Netzwerkdiagnose",
  reload: "Seite neu laden",
  settings: "Einstellungen",
  about: "Über die App",
};
const message = {
  isTrusted: true,
  source: null,
  ports: [],
  data: JSON.stringify({ type: "ipinfo-menu-v1", ...labels }),
};

describe("shared Android navigation", () => {
  it("adds nothing to standalone web and older clients", () => {
    expect(renderToStaticMarkup(createElement(AndroidMenu, {}))).toBe("");
    expect(readAndroidMenu({ ...message, isTrusted: false })).toBeNull();
    expect(readAndroidMenu({ ...message, source: {} as Window })).toBeNull();
    expect(readAndroidMenu({ ...message, ports: [{} as MessagePort] })).toBeNull();
    for (const data of ["", "{}", "null", '{"type":"ipinfo-menu-v1"}', message.data.replace("v1", "v2")]) {
      expect(readAndroidMenu({ ...message, data })).toBeNull();
    }
  });

  it("uses only fixed destinations, never duplicates home and only shows available updates", () => {
    const menu = readAndroidMenu(message);
    expect(menu).toMatchObject(labels);
    const html = renderToStaticMarkup(createElement(AndroidMenuLinks, { labels: menu! }));
    expect(html).toContain('data-ipinfo-menu="v1"');
    for (const key of Object.keys(labels)) expect(html).toContain(`href="ipinfo-app://menu/v1/${key}"`);
    expect(html.match(/<a /g)).toHaveLength(4);
    expect(html).not.toContain('href="/"');
    expect(html).not.toContain("/update");
    const updated = renderToStaticMarkup(createElement(AndroidMenuLinks, {
      labels: { ...labels, update: "Update 1.2.3 verfügbar" },
    }));
    expect(updated).toContain('href="ipinfo-app://menu/v1/update"');
    expect(updated).toContain("Update 1.2.3 verfügbar");
  });
});
