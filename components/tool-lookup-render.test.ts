import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { getToolTranslation } from "@/lib/tool-i18n";
import { getUiCopy } from "@/lib/ui-copy";
import { DnsChecker, getDnsResultPresentation } from "./dns-checker";
import { withI18n } from "./i18n-test-utils";
import { ResultPanel } from "./result-panel";
import { ToolSearchForm } from "./tool-search-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}));

const t = getToolTranslation("en");
const render = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(withI18n(element));

describe("deep-linked lookups", () => {
  it("render the pending state on the server instead of flashing the empty state", () => {
    const html = render(createElement(DnsChecker, { initialTarget: "example.com" }));

    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain(t.dnsEmptyTitle);
  });

  it("show the empty state when there is nothing to look up", () => {
    const html = render(createElement(DnsChecker, { initialTarget: "   " }));

    expect(html).toContain(t.dnsEmptyTitle);
    expect(html).not.toContain("skeleton");
  });
});

describe("ToolSearchForm", () => {
  const props = { placeholder: "Host", submitLabel: "Go", onSubmit: () => {} };

  it("keeps a live region mounted so results can be announced", () => {
    const idle = render(createElement(ToolSearchForm, props));
    const done = render(
      createElement(ToolSearchForm, { ...props, resultMessage: "DNS records for example.com" }),
    );

    expect(idle).toMatch(/<p role="status" aria-live="polite"[^>]*class="sr-only"><\/p>/);
    expect(done).toContain("DNS records for example.com</p>");
  });

  it("forces the target field left-to-right inside RTL pages", () => {
    expect(render(createElement(ToolSearchForm, props))).toContain('dir="ltr"');
  });
});

describe("ResultPanel", () => {
  it("uses the success mark by default and a warning mark for empty lookups", () => {
    // children travel as the third createElement argument, the idiomatic form.
    const panel = (props: Omit<ComponentProps<typeof ResultPanel>, "children">) =>
      render(createElement(ResultPanel, props as ComponentProps<typeof ResultPanel>, "body"));
    const ok = panel({ title: "ok" });
    const empty = panel({ title: "empty", status: "warning" });

    expect(ok).toContain("text-success");
    expect(ok).not.toContain("text-warning");
    expect(empty).toContain("text-warning");
    expect(empty).not.toContain("text-success");
  });
});

describe("DNS result presentation", () => {
  const ui = getUiCopy("en");
  const found = {
    target: "example.com",
    addresses: [{ address: "192.0.2.8", family: 4 }],
    records: [{ type: "TXT", value: ["example"] }],
  };
  const ptrMiss = { ...found, target: "192.0.2.8", records: [] };

  it("announces clean results without warning notes", () => {
    expect(getDnsResultPresentation(found, t, ui)).toMatchObject({
      notes: [],
      announcement: "DNS records for example.com",
    });
  });

  it("treats a valid record-only response as clean", () => {
    expect(
      getDnsResultPresentation({ ...found, addresses: [], lookupErrorCode: "not_found" }, t, ui),
    ).toMatchObject({ notes: [], announcement: "DNS records for example.com" });
  });

  it("uses the same structured errors for notes and speech, even with records", () => {
    const { notes, announcement } = getDnsResultPresentation(
      {
        ...found,
        addresses: [],
        lookupErrorCode: "temporary",
        recordErrors: [{ type: "MX", errorCode: "timeout" }],
      },
      t, ui,
    );

    expect(notes).toEqual([
      { label: t.resolvedAddresses, message: ui.dnsErrorTemporary },
      { label: "MX", message: ui.dnsErrorTimeout },
    ]);
    expect(announcement).toContain(`${t.resolvedAddresses}: ${ui.dnsErrorTemporary}`);
    expect(announcement).toContain(`MX: ${ui.dnsErrorTimeout}`);
  });

  it("announces normal empty hostname and PTR lookups without warning notes", () => {
    const empty = { ...found, addresses: [], records: [], lookupErrorCode: "not_found" as const };
    for (const fixture of [ptrMiss, empty]) {
      expect(getDnsResultPresentation(fixture, t, ui)).toMatchObject({
        notes: [],
        announcement: `DNS records for ${fixture.target}. ${t.dnsNoRecords}`,
      });
    }
  });

  it("warns and announces the cause when a PTR query times out", () => {
    const { notes, announcement } = getDnsResultPresentation(
      { ...ptrMiss, recordErrors: [{ type: "PTR", errorCode: "timeout" }] },
      t, ui,
    );
    expect(notes).toEqual([{ label: "PTR", message: ui.dnsErrorTimeout }]);
    expect(announcement).toContain(`PTR: ${ui.dnsErrorTimeout}`);
  });
});
