/**
 * Production-browser regressions with deterministic API fixtures.
 * Install agent-browser outside this project, then run:
 *   node scripts/verify-browser.mjs http://localhost:3001
 *   node scripts/verify-browser.mjs http://localhost:3001 --ping-auth
 * The API unit tests separately exercise the real server-side boundaries.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const pingAuthOnly = args.includes("--ping-auth");
const baseUrl = args.find((arg) => arg !== "--ping-auth") ?? "http://localhost:3001";
const artifacts = mkdtempSync(join(tmpdir(), "ip-info-browser-"));
const session = `ip-info-verify-${process.pid}`;
const passed = [];

function browser(...args) {
  const output = execFileSync("agent-browser", ["--session", session, "--json", ...args], {
    encoding: "utf8", timeout: 45000, maxBuffer: 2 * 1024 * 1024,
  });
  const result = JSON.parse(output);
  if (!result.success) throw new Error(`${args[0]}: ${JSON.stringify(result.error)}`);
  return result.data;
}
const evaluate = (expression) => browser("eval", expression).result;
const waitFor = (expression) => browser("wait", "--fn", expression);
const open = (path) => browser("open", new URL(path, baseUrl).href);
const clickRole = (role, name) => browser("find", "role", role, "click", "--name", name);
function check(name, work) {
  work();
  passed.push(name);
  console.log(`PASS ${name}`);
}
function assertHealthy() {
  assert.equal(evaluate("!!document.querySelector('[data-nextjs-dialog]')"), false);
  assert.equal(evaluate("document.querySelector('h1')?.textContent === 'Something went wrong'"), false);
  assert.ok(evaluate("document.body.innerText.length > 100"));
}
function assertFits() {
  assert.equal(evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
  assert.equal(evaluate("[...document.querySelectorAll('h1,h2')].filter(e=>e.getBoundingClientRect().width).every(e=>e.scrollWidth <= e.clientWidth + 1)"), true);
}
function assertNothingClipped() {
  const clipped = evaluate(`(() => {
    const scrollsHorizontally = (element) => {
      for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const overflow = getComputedStyle(parent).overflowX;
        if (overflow === 'auto' || overflow === 'scroll') return true;
      }
      return false;
    };
    return [...document.querySelectorAll('body *')]
      .filter((element) => {
        if (element.closest('.sr-only') || element.closest('[hidden]')) return false;
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') return false;
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        if (scrollsHorizontally(element)) return false;
        return rect.right > innerWidth + 1 || rect.left < -1;
      })
      .slice(0, 8)
      .map((element) => ({
        tag: element.tagName,
        className: typeof element.className === 'string' ? element.className.slice(0, 100) : '',
        text: (element.textContent || '').trim().slice(0, 40),
        rect: element.getBoundingClientRect().toJSON(),
      }));
  })()`);
  assert.deepEqual(clipped, []);
}
function installFixtures() {
  evaluate(`(() => {
    window.__calls = [];
    window.__completed = 0;
    window.__plan = [];
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const url = String(args[0]);
      if (!url.startsWith('/api/')) {
        if (window.__rscDelay && url.includes('_rsc=')) await new Promise(resolve=>setTimeout(resolve,window.__rscDelay));
        return originalFetch(...args);
      }
      const call = {url, body:args[1]?.body};
      window.__calls.push(call);
      const plan = window.__plan.shift() ?? {};
      if (plan.hold) await plan.hold;
      await new Promise(resolve=>setTimeout(resolve, plan.delay ?? 250));
      window.__completed++;
      if (plan.raw) return new Response(plan.raw, {status:502});
      const target = new URL(url, location.href).searchParams.get('target') ?? 'example.com';
      const data = url.startsWith('/api/dns') ? {
        target, addresses:[{address:'93.184.215.14',family:4}],
        records:[{type:'A',value:'93.184.215.14'},{type:'TXT',value:['v=DKIM1; p=MIIB','IjANBg']}]
      } : url.startsWith('/api/ping') ? {
        ok:true,mode:'tcp',target:'example.com',port:80,latencyMs:12,message:'',messageKey:'tcp_ok'
      } : url.startsWith('/api/asn') ? {found:false,asn:'AS13335',sources:{ipinfo:'unavailable',ripestat:'unavailable',peeringdb:'unavailable'}} : {};
      // Deliberately ignore AbortSignal: stale-result guards must work even
      // when the transport has already received/parsed a superseded response.
      return Response.json({ok:true,data:plan.data ?? data});
    };
  })()`);
}
function submit(query) {
  browser("fill", "input[name=q]", query);
  browser("click", "button[type=submit]");
}

function verifyPingAuth() {
  const credentials = {
    enabled: true,
    username: "dummy-user",
    password: "dummy-password",
    database: "dummy-database",
  };
  const target = "database.invalid";
  const postgresUrl = `/ping?mode=database&target=${target}&port=5432&db=postgres`;
  const mysqlUrl = `/ping?mode=database&target=${target}&port=5432&db=mysql`;

  function armAuth() {
    browser("click", "#ping-use-auth");
    browser("fill", "#ping-username", credentials.username);
    browser("fill", "#ping-password", credentials.password);
    browser("fill", "#ping-database", credentials.database);
  }

  function assertAuthCleared() {
    waitFor("document.querySelector('#ping-use-auth').getAttribute('aria-checked') === 'false'");
    assert.deepEqual(evaluate(`["username", "password", "database"].map(
      name => document.getElementById("ping-" + name).value
    )`), ["", "", ""]);
  }

  function assertRequest(index, expected) {
    waitFor(`window.__calls.length === ${index + 1}`);
    const call = evaluate(`window.__calls[${index}]`);
    assert.equal(call.url, "/api/ping");
    assert.deepEqual(JSON.parse(call.body), {
      mode: "database", target, port: 5432, timeoutMs: 3000, databaseType: "postgres",
      ...expected,
    });
  }

  browser("set", "viewport", "1440", "1000");
  // Fail closed if a page ever attempts a real Ping API request.
  browser("network", "route", "**/api/ping", "--abort");
  try {
    check("Ping commits a changed port on Enter and clears authorization before sending", () => {
      open(postgresUrl);
      installFixtures();
      armAuth();
      browser("fill", "#ping-port", "5433");
      assert.equal(evaluate("document.querySelector('#ping-use-auth').getAttribute('aria-checked')"), "true");
      browser("press", "Enter");
      assertRequest(0, { port: 5433 });
      assertAuthCleared();
    });

    check("Ping retains auth for its own URL echo and retry, then clears it on same-route history navigation", () => {
      open(mysqlUrl);
      installFixtures();
      browser("press", "Control+k");
      waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
      browser("fill", "input[role=combobox]", "ping");
      browser("press", "Enter");
      browser("wait", "--url", "**/ping");
      waitFor("document.querySelector('#ping-target').value === 'example.com'");
      clickRole("tab", "Database");
      browser("fill", "#ping-target", target);
      browser("fill", "#ping-timeout", "3200");
      armAuth();

      evaluate("window.__plan.push({ raw: 'Synthetic retry fixture' })");
      browser("click", "button[type=submit]");
      browser("wait", "--url", `**${postgresUrl}`);
      assertRequest(0, { timeoutMs: 3200, auth: credentials });
      clickRole("button", "Try again");
      assertRequest(1, { timeoutMs: 3200, auth: credentials });
      waitFor("window.__completed === 2");

      browser("back");
      browser("wait", "--url", `**${mysqlUrl}`);
      assertAuthCleared();
      assert.equal(evaluate("document.querySelector('#ping-timeout').value"), "3200");
      browser("click", "button[type=submit]");
      assertRequest(2, { timeoutMs: 3200, databaseType: "mysql" });
      assertHealthy();
    });
  } finally {
    browser("network", "unroute", "**/api/ping");
  }
}

function verifyBrowser() {
  browser("set", "viewport", "1440", "1000");
  open("/dns");
  browser("snapshot", "-i");
  installFixtures();

  check("empty search is disabled; one DNS request per submission", () => {
    assert.equal(evaluate("document.querySelector('button[type=submit]').disabled"), true);
    submit("example.com");
    waitFor("document.querySelector('h2')?.textContent.includes('DNS records for')");
    browser("wait", "--url", "**/dns?target=example.com");
    assert.equal(evaluate("window.__calls.length"), 1);
    assertHealthy();
  });

  check("TXT chunks are concatenated in the filtered record table", () => {
    clickRole("radio", "TXT");
    assert.ok(evaluate("document.body.innerText.includes('v=DKIM1; p=MIIBIjANBg')"));
  });

  check("DNS clipboard feedback follows the active filter and the latest attempt", () => {
    evaluate(`(() => {
      const attempts = [];
      const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: text => new Promise(resolve => attempts.push({text, resolve})) },
      });
      window.__clipboard = attempts;
      window.__restoreClipboard = () => {
        if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
        else delete navigator.clipboard;
      };
    })()`);
    const copied = "!!document.querySelector('button[aria-label=\"Copy raw output\"] .lucide-check')";
    try {
      clickRole("button", "Copy raw output");
      evaluate("window.__clipboard[0].resolve()");
      waitFor(copied);
      clickRole("radio", "All");
      assert.equal(evaluate(copied), false);

      clickRole("button", "Copy raw output");
      clickRole("radio", "A");
      clickRole("button", "Copy raw output");
      evaluate("window.__clipboard[1].resolve()");
      assert.equal(evaluate(copied), false);
      evaluate("window.__clipboard[2].resolve()");
      waitFor(copied);
      assert.deepEqual(evaluate("window.__clipboard.map(({text}) => JSON.parse(text).map(({type}) => type))"), [
        ["TXT"], ["A", "TXT"], ["A"],
      ]);
    } finally {
      evaluate("window.__restoreClipboard()");
    }
  });

  check("cancelled slow lookups cannot overwrite a newer result", () => {
    evaluate("window.__plan.push({hold:new Promise(resolve => { window.__finishOld = resolve; })},{delay:100})");
    browser("fill", "input[name=q]", "old.example.com");
    browser("press", "Tab");
    browser("press", "Enter");
    waitFor("!!document.querySelector('.app-search-form[aria-busy=true]')");
    assert.equal(evaluate("document.activeElement === document.querySelector('input[name=q]')"), true);
    browser("press", "Tab");
    browser("press", "Enter");
    waitFor("!!document.querySelector('.app-search-form[aria-busy=false]')");
    assert.equal(evaluate("document.activeElement === document.querySelector('input[name=q]')"), true);
    submit("new.example.com");
    waitFor("document.querySelector('h2')?.textContent.includes('new.example.com')");
    evaluate("window.__finishOld()");
    waitFor("window.__completed === window.__calls.length");
    assert.ok(evaluate("document.querySelector('h2')?.textContent.includes('new.example.com')"));
    assert.equal(evaluate("window.__calls.length"), 3);
    assertHealthy();
  });

  check("an unchanged query can be retried without a duplicate request", () => {
    submit("new.example.com");
    waitFor("window.__completed === 4 && !document.querySelector('button[type=submit]').disabled");
    assert.equal(evaluate("window.__calls.length"), 4);
  });

  check("gateway HTML becomes a recoverable translated API error", () => {
    evaluate("window.__plan.push(...Array(3).fill({raw:'<html>Bad gateway</html>'}))");
    submit("failed.example.com");
    waitFor("!!document.querySelector('[role=alert]')");
    assert.equal(evaluate("window.__calls.filter(call => call.url.includes('failed.example.com')).length"), 3);
    assert.ok(!evaluate("document.body.innerText.includes('<html>')"));
    assertHealthy();
  });

  check("long DNS results fit desktop and both narrow mobile widths", () => {
    const expected = evaluate("window.__calls.length") + 1;
    submit(`${"a".repeat(60)}.${"b".repeat(60)}.example.com`);
    waitFor(`window.__completed === ${expected} && !document.querySelector('button[type=submit]').disabled`);
    assertFits();
    browser("screenshot", join(artifacts, "dns-desktop-dark.png"));
    browser("set", "viewport", "390", "844");
    assertFits();
    browser("screenshot", join(artifacts, "dns-mobile-dark.png"), "--full");
    browser("set", "viewport", "320", "740");
    assertFits();
    assert.equal(evaluate("document.querySelector('.app-page-subtitle').scrollHeight <= document.querySelector('.app-page-subtitle').clientHeight + 1"), true);
  });

  check("DNS values use the row width at double text size without altering copyable text", () => {
    const original = evaluate("document.querySelector('tbody tr td:last-child').textContent");
    evaluate("document.documentElement.style.fontSize = '200%'");
    try {
      assertFits();
      assert.ok(evaluate(`(() => {
        const row = document.querySelector('tbody tr');
        return row.cells[1].clientWidth > row.clientWidth * 0.9
          && row.cells[1].scrollWidth <= row.cells[1].clientWidth + 1;
      })()`));
      assert.equal(evaluate("document.querySelector('tbody tr td:last-child').textContent"), original);
    } finally {
      evaluate("document.documentElement.style.removeProperty('font-size')");
    }
  });

  check("watch, round-watch and foldable widths keep every visible element inside the viewport", () => {
    const ipData = {
      ipv4: "85.215.154.255",
      ipv6: "2606:4700:4700::1111",
      ipVersion: 6,
      country: "Germany",
      countryCode: "DE",
      region: "",
      regionName: "",
      city: "",
      zip: "",
      lat: 0,
      lon: 0,
      timezone: "Europe/Berlin",
      isp: "Example ISP",
      org: "Example Org",
      as: "AS13335 Cloudflare",
      asname: "CLOUDFLARENET",
      reverse: "one.one.one.one",
      mobile: false,
      proxy: false,
      hosting: true,
      connectionType: "datacenter",
    };
    browser("network", "route", "**/api/ip*", "--body", JSON.stringify({ok:true,data:ipData}));
    browser("set", "viewport", "200", "200");
    open("/");
    waitFor("!!document.querySelector('.app-ip-card')");
    assertNothingClipped();
    browser("screenshot", join(artifacts, "ip-watch-200.png"), "--full");
    browser("set", "viewport", "184", "224");
    assertNothingClipped();
    browser("screenshot", join(artifacts, "ip-watch-184.png"), "--full");
    evaluate("document.documentElement.dataset.displayShape = 'round'");
    assertNothingClipped();
    const roundPadding = evaluate("parseFloat(getComputedStyle(document.querySelector('.app-mobile-nav')).paddingInlineStart)");
    assert.ok(roundPadding >= 20, `round watch padding was ${roundPadding}px`);
    browser("screenshot", join(artifacts, "ip-watch-184-round.png"), "--full");
    evaluate("delete document.documentElement.dataset.displayShape");
    browser("set", "viewport", "673", "841");
    assertNothingClipped();
    assert.ok(evaluate(`(() => {
      for (const sheet of document.styleSheets) {
        try {
          for (const rule of sheet.cssRules) {
            if (rule.cssText.includes('horizontal-viewport-segments')) return true;
          }
        } catch { /* cross-origin stylesheet */ }
      }
      return false;
    })()`));
    browser("screenshot", join(artifacts, "ip-foldable-673.png"), "--full");
    browser("network", "unroute", "**/api/ip*");
    browser("set", "viewport", "1440", "1000");
  });

  check("lazy command palette opens from keyboard, is named, and has a close button", () => {
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    assert.ok(evaluate("document.activeElement.getAttribute('aria-label')"));
    browser("fill", "[role=combobox]", "???____!");
    waitFor("document.querySelector('[role=combobox]').getAttribute('aria-expanded') === 'false'");
    assert.equal(evaluate("document.querySelector('[role=combobox]').hasAttribute('aria-activedescendant')"), false);
    assert.ok(evaluate("document.querySelector('[role=dialog] [role=status]')?.textContent.trim()"));
    clickRole("button", "Close");
    waitFor("!document.querySelector('[role=combobox]')");
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    browser("fill", "[role=combobox]", "whois");
    browser("press", "Enter");
    browser("wait", "--url", "**/whois");
    assertHealthy();
  });

  check("keyboard dismissal returns to the search field and language trigger", () => {
    open("/dns");
    browser("click", "input[name=q]");
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    browser("press", "Escape");
    waitFor("document.activeElement === document.querySelector('input[name=q]')");

    evaluate("document.querySelector('aside button[aria-haspopup=dialog]').focus()");
    browser("press", "Enter");
    waitFor("document.activeElement?.getAttribute('aria-controls') === 'language-list'");
    assert.ok(evaluate(`(() => {
      const input = document.activeElement;
      const panel = input.closest('[role=dialog]');
      panel.focus();
      const noPanelRing = panel.matches(':focus-visible') && getComputedStyle(panel).outlineStyle === 'none';
      input.focus();
      return noPanelRing;
    })()`));
    browser("press", "Tab");
    assert.ok(evaluate(`document.activeElement.matches('[role=dialog] button:focus-visible')
      && getComputedStyle(document.activeElement).boxShadow !== 'none'`));
    // Sample the exit in the page so short animations cannot finish between CLI calls.
    evaluate(`(() => {
      const scrim = document.querySelector('[data-slot=dialog-overlay]');
      scrim.addEventListener('animationstart', () => {
        if (scrim.dataset.state === 'closed') {
          window.__exitIsolated = getComputedStyle(document.querySelector('.app-shell')).pointerEvents === 'none'
            && document.elementFromPoint(1, 1) === scrim;
        }
      });
    })()`);
    browser("press", "Escape");
    waitFor("document.activeElement === document.querySelector('aside button[aria-haspopup=dialog]')");
    assert.ok(evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches || window.__exitIsolated"));
    assert.equal(evaluate("getComputedStyle(document.querySelector('.app-shell')).pointerEvents"), "auto");
  });

  check("the current language stays visible after opening and shrinking the picker", () => {
    const visible = `(() => {
      const row = document.querySelector('#language-list [aria-current=true][aria-selected=true]');
      if (!row) return false;
      const bounds = row.getBoundingClientRect();
      const list = row.closest('[role=listbox]').getBoundingClientRect();
      return row.dataset.locale === 'tr' && bounds.top >= list.top - 1 && bounds.bottom <= list.bottom + 1;
    })()`;
    browser("set", "headers", JSON.stringify({"accept-language":"tr"}));
    try {
      open("/dns");
      browser("click", "aside button[aria-haspopup=dialog]");
      waitFor(visible);
      browser("set", "viewport", "1440", "380");
      waitFor(visible);
      browser("press", "Control+k");
      // Escape during IME composition dismisses a candidate, not the picker.
      evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', isComposing: true, bubbles: true, cancelable: true
      }))`);
      assert.equal(evaluate("document.activeElement.name"), "language");
      browser("press", "Escape");
      waitFor("!document.querySelector('#language-list')");
    } finally {
      browser("set", "viewport", "1440", "1000");
      browser("set", "headers", "{}");
    }
  });

  check("Back dismisses the shell overlays and leaves the destination interactive", () => {
    open("/dns");
    for (const show of [
      () => browser("press", "Control+k"),
      () => browser("click", "aside button[aria-haspopup=dialog]"),
      () => browser("click", "aside button[aria-haspopup=menu]"),
    ]) {
      browser("click", "aside a[href='/whois']");
      browser("wait", "--url", "**/whois");
      show();
      waitFor("!!document.querySelector('[role=dialog], [role=menu]')");
      browser("back");
      browser("wait", "--url", "**/dns");
      waitFor("!document.querySelector('[role=dialog], [role=menu]')");
      assert.equal(evaluate("getComputedStyle(document.querySelector('.app-shell')).pointerEvents"), "auto");
    }
  });

  check("interrupted route fades keep the live form interactive and retire every header", () => {
    open("/dns");
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    browser("press", "Escape");
    waitFor("!document.querySelector('[role=dialog]')");
    const result = evaluate(`(async () => {
      const layer = document.querySelector('.tool-route-exit');
      const shell = document.querySelector('aside');
      const click = path => document.querySelector('nav a[href="' + path + '"]').click();
      const titles = [];
      const observed = [];
      // Extend the exit to keep the two commits overlapping even on busy CI.
      const style = document.createElement('style');
      style.textContent = '.tool-route-exit > header { animation-duration: 300ms }';
      document.head.append(style);
      const observer = new MutationObserver(() => {
        const copy = layer.firstElementChild;
        if (!copy) return;
        titles.push(copy.querySelector('h1')?.textContent);
        const input = document.querySelector('.tool-page-current input[name=q]');
        const rect = input?.getBoundingClientRect();
        observed.push({
          count: layer.childElementCount, inert: layer.inert,
          hidden: layer.getAttribute('aria-hidden'), ids: copy.querySelectorAll('[id]').length,
          formHit: !!rect && document.elementFromPoint(rect.left + 8, rect.top + 8) === input,
        });
        if (titles.length === 1) click('/dns');
      });
      observer.observe(layer, {childList:true});
      try {
        click('/whois');
        const until = performance.now() + 5000;
        while ((titles.length < 2 || layer.childElementCount) && performance.now() < until)
          await new Promise(resolve => requestAnimationFrame(resolve));
        return {titles, observed, empty: !layer.childElementCount, shell: !!shell && shell.isConnected};
      } finally { observer.disconnect(); style.remove(); }
    })()`);
    assert.deepEqual(result.titles, ["DNS Lookup", "WHOIS Lookup"]);
    assert.equal(result.empty && result.shell, true);
    for (const frame of result.observed) {
      assert.deepEqual(frame, {count:1, inert:true, hidden:"true", ids:0, formHit:true});
    }
  });

  check("paused and suppressed exits release the header in the commit", () => {
    for (const [css, path, title] of [
      ["animation-play-state:paused!important", "/whois", "WHOIS Lookup"],
      ["animation:none!important", "/dns", "DNS Lookup"],
    ]) {
      const count = evaluate(`(async () => {
        const style = document.createElement('style');
        style.textContent = '.tool-route-exit > header {' + ${JSON.stringify(css)} + '}';
        document.head.append(style);
        try {
          document.querySelector('nav a[href="' + ${JSON.stringify(path)} + '"]').click();
          const until = performance.now() + 5000;
          while (document.querySelector('.tool-page-current h1')?.textContent !== ${JSON.stringify(title)}) {
            if (performance.now() >= until) throw Error('Route failed to commit');
            await new Promise(resolve => requestAnimationFrame(resolve));
          }
          return document.querySelector('.tool-route-exit').childElementCount;
        } finally { style.remove(); }
      })()`);
      assert.equal(count, 0);
    }
  });

  check("query and hash updates retain the route boundary and skip entrance motion", () => {
    const same = evaluate(`(async () => {
      const route = document.querySelector('.tool-page-current');
      let starts = 0;
      const listener = event => { if (event.animationName.startsWith('route-')) starts++; };
      document.addEventListener('animationstart', listener);
      try {
        history.pushState(null, '', '?inspect=1#main-content');
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return route === document.querySelector('.tool-page-current') && starts === 0;
      } finally { document.removeEventListener('animationstart', listener); }
    })()`);
    assert.equal(same, true);
  });

  check("offscreen headers stay offscreen on history navigation", () => {
    browser("click", "footer a[href='/privacy-policy']");
    browser("wait", "--url", "**/privacy-policy");
    // The URL can update while the inert copy of the previous header is fading.
    waitFor("document.querySelector('.tool-page-current main')?.scrollHeight > innerHeight && !document.querySelector('.tool-route-exit header')");
    evaluate("window.scrollTo({top:document.body.scrollHeight,behavior:'instant'})");
    assert.ok(evaluate("document.querySelector('.app-page-header').getBoundingClientRect().bottom <= 0"));
    evaluate(`(() => {
      window.__offscreenCopies = 0;
      new MutationObserver(records => {
        for (const record of records) window.__offscreenCopies += record.addedNodes.length;
      }).observe(document.querySelector('.tool-route-exit'),{childList:true});
      history.back();
    })()`);
    waitFor("document.querySelector('.tool-page-current h1')?.textContent === 'DNS Lookup'");
    assert.equal(evaluate("window.__offscreenCopies"), 0);
  });

  check("reduced motion avoids route snapshot cloning and leaves no stale copy", () => {
    browser("set", "media", "light", "reduced-motion");
    open("/whois");
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    evaluate(`(() => {
      window.__routeClones=0;
      const original=Element.prototype.cloneNode;
      Element.prototype.cloneNode=function(...args){
        if(this.matches('.tool-page-current, .app-page-header')) window.__routeClones++;
        return original.apply(this,args);
      };
      const stale=document.createElement('div');
      stale.className='app-page-header';
      document.querySelector('.tool-route-exit').append(stale);
    })()`);
    browser("fill", "[role=combobox]", "dns");
    browser("press", "Enter");
    browser("wait", "--url", "**/dns");
    assert.equal(evaluate("window.__routeClones"), 0);
    // A commit that mounts no replacement copy must not leave the old one over the route.
    // The address bar updates a few ms before the route commits, so wait for the new page;
    // the cleanup runs in that same commit, so the layer must already be empty.
    waitFor("document.querySelector('.tool-page-current h1')?.textContent === 'DNS Lookup'");
    assert.equal(evaluate("document.querySelector('.tool-route-exit').childElementCount"), 0);
  });

  check("same-tool navigation and history restore or clear lookup state", () => {
    open("/dns");
    browser("snapshot", "-i");
    installFixtures();
    submit("first.example.com");
    waitFor("window.__completed === 1");
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    // Keep the pointer over a lower suggestion while new rows appear beneath
    // it. Typing must reset selection to the first row for keyboard navigation.
    const pointer = evaluate("(() => {const r=document.querySelector('#command-item-3').getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()");
    browser("mouse", "move", String(pointer.x), String(pointer.y));
    browser("fill", "[role=combobox]", "second.example.com");
    waitFor("document.querySelector('#command-item-0')?.getAttribute('aria-selected') === 'true'");
    browser("press", "ArrowDown");
    browser("press", "Enter");
    browser("wait", "--url", "**/dns?target=second.example.com");
    waitFor("window.__completed === 2");
    browser("back");
    waitFor("document.querySelector('h2')?.textContent.includes('first.example.com')");
    browser("forward");
    waitFor("document.querySelector('h2')?.textContent.includes('second.example.com')");
    assert.equal(evaluate("window.__calls.length"), 4);
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    browser("fill", "[role=combobox]", "dns");
    browser("press", "Enter");
    browser("wait", "--url", "**/dns");
    waitFor("document.querySelector('input[name=q]')?.value === ''");
    // The screen-reader-only field label also reads "DNS records for", so look for the result heading.
    assert.equal(evaluate("[...document.querySelectorAll('h2')].some(h=>h.textContent.includes('DNS records for'))"), false);
    assert.equal(evaluate("window.__calls.length"), 4);
    assertHealthy();
  });

  check("ASN pathname navigation starts only the destination lookup", () => {
    open("/asn");
    browser("snapshot", "-i");
    installFixtures();
    submit("13335");
    browser("wait", "--url", "**/asn/AS13335");
    waitFor("window.__completed === 1");
    assert.equal(evaluate("window.__calls.length"), 1);
    assertHealthy();
  });

  check("delayed DNS URL echoes preserve drafts; external navigation still resets them", () => {
    open("/dns");
    browser("snapshot", "-i");
    installFixtures();
    evaluate("window.__rscDelay=1500; window.__plan.push({delay:1800})");
    submit("submitted.example.com");
    clickRole("button", "Cancel");
    browser("fill", "input[name=q]", "draft.example.com");
    browser("wait", "--url", "**/dns?target=submitted.example.com");
    waitFor("window.__completed === window.__calls.length");
    assert.equal(evaluate("document.querySelector('input[name=q]').value"), "draft.example.com");
    assert.equal(evaluate("window.__calls.length"), 1);
    evaluate("window.__rscDelay=0");
    browser("press", "Control+k");
    waitFor("document.activeElement?.getAttribute('role') === 'combobox'");
    browser("fill", "[role=combobox]", "dns");
    browser("press", "Enter");
    browser("wait", "--url", "**/dns");
    waitFor("document.querySelector('input[name=q]')?.value === ''");
    browser("back");
    waitFor("document.querySelector('h2')?.textContent.includes('submitted.example.com')");
    assert.equal(evaluate("document.querySelector('input[name=q]').value"), "submitted.example.com");
    assert.equal(evaluate("window.__calls.length"), 2);
    assertHealthy();
  });

  check("Ping preserves explicitly edited preset ports and omits disabled credentials", () => {
    // Earlier checks leave the browser at a phone width; this form is a desktop flow.
    browser("set", "viewport", "1440", "1000");
    open("/ping");
    browser("snapshot", "-i");
    installFixtures();
    browser("fill", "#ping-port", "80");
    clickRole("tab", "TCP");
    browser("press", "ArrowRight");
    waitFor("document.querySelector('[role=tab][aria-selected=true]')?.textContent === 'UDP'");
    assert.equal(evaluate(`[...document.querySelectorAll('.app-ping-modes [role=tab]')].every(tab => {
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      return panel?.getAttribute('role') === 'tabpanel' && panel.getAttribute('aria-labelledby') === tab.id
        && panel.inert === (tab.getAttribute('aria-selected') === 'false');
    })`), true);
    assert.equal(evaluate("document.querySelector('#ping-port').value"), "80");
    clickRole("tab", "Database");
    // The database options expand with a short animation; clicking while they
    // move is rejected as "covered" by stricter agent-browser versions.
    browser("wait", "600");
    browser("click", "#ping-use-auth");
    browser("wait", "600");
    browser("fill", "#ping-username", "test-user");
    browser("fill", "#ping-password", "browser-test-secret");
    browser("click", "#ping-use-auth");
    browser("wait", "600");
    browser("click", "button[type=submit]");
    waitFor("window.__completed === 1");
    const request = JSON.parse(evaluate("window.__calls[0].body"));
    assert.equal(request.auth, undefined);
    assert.equal(request.port, 80);
    assertHealthy();
  });

  check("mode deep links choose the right default port", () => {
    open("/ping?mode=udp");
    waitFor("!!document.querySelector('#ping-port')");
    assert.equal(evaluate("document.querySelector('#ping-port').value"), "53");
  });

  verifyPingAuth();

  check("a delayed URL update cannot restart a cancelled IP lookup or overwrite a draft", () => {
    open("/check");
    browser("snapshot", "-i");
    installFixtures();
    evaluate("window.__rscDelay=1500; window.__plan.push({delay:1800})");
    submit("8.8.8.8");
    clickRole("button", "Cancel");
    browser("fill", "input[name=q]", "1.0.0.1");
    browser("wait", "--url", "**/check?q=8.8.8.8");
    waitFor("window.__completed === window.__calls.length");
    assert.equal(evaluate("window.__calls.length"), 1);
    assert.equal(evaluate("document.querySelector('input[name=q]').value"), "1.0.0.1");
    assert.equal(evaluate("document.body.innerText.includes('Queried IP address')"), false);
    assertHealthy();
  });

  check("repeated IP parameters render and repeat submissions rerun", () => {
    const ipData = {ipv4:'1.1.1.1',ipv6:null,ipVersion:4,country:'Australia',countryCode:'AU',region:'',regionName:'',city:'',zip:'',lat:0,lon:0,timezone:'',isp:'Cloudflare',org:'Cloudflare',as:'AS13335 Cloudflare',asname:'CLOUDFLARENET',reverse:'one.one.one.one',mobile:false,proxy:false,hosting:true,connectionType:'datacenter'};
    browser("network", "route", "**/api/ip*", "--body", JSON.stringify({ok:true,data:ipData}));
    open("/check?q=1.1.1.1&q=8.8.8.8");
    waitFor("document.querySelector('input[name=q]')?.value === '1.1.1.1'");
    waitFor("!document.querySelector('button[type=submit]').disabled");
    assertHealthy();
    const before = evaluate("performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/ip?')).length");
    submit("1.1.1.1");
    waitFor(`performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/ip?')).length > ${before}`);
    waitFor("!document.querySelector('button[type=submit]').disabled");
    assertFits();
    browser("network", "unroute");
  });

  check("light theme and mobile navigation remain usable", () => {
    browser("set", "viewport", "390", "844");
    // Scope to the phone header: the desktop sidebar keeps its own (hidden) copies
    // of these controls, which a role search can match first.
    const themeTrigger = ".app-mobile-nav button[aria-label='Toggle theme']";
    browser("click", themeTrigger);
    clickRole("menuitemradio", "Light");
    waitFor("document.documentElement.classList.contains('light')");
    waitFor("!document.querySelector('[role=menu]')");
    browser("click", themeTrigger);
    waitFor("!!document.querySelector('[role=menuitemradio]')");
    const choices = evaluate(`[...document.querySelectorAll('[role=menuitemradio]')]
      .map(item => [item.textContent.trim(), item.getAttribute('aria-checked')])`);
    assert.deepEqual(choices, [["Light", "true"], ["Dark", "false"], ["System", "false"]]);
    browser("press", "Escape");
    waitFor("!document.querySelector('[role=menu]')");
    assertFits();
    browser("screenshot", join(artifacts, "ip-mobile-light.png"));
    browser("click", ".app-mobile-nav button[aria-label='Menu']");
    waitFor("document.querySelector('[role=dialog]')?.getAnimations().length === 0");
    assert.equal(evaluate("document.activeElement.matches('.app-nav-sheet a[aria-current=page]')"), true);
    browser("click", "[role=dialog] a[href='/dns']");
    browser("wait", "--url", "**/dns");
    assertHealthy();
  });

  check("German WHOIS fallback notes and raw disclosure work", () => {
    browser("set", "headers", JSON.stringify({"accept-language":"de"}));
    open("/whois");
    browser("snapshot", "-i");
    installFixtures();
    const data = {
      target: "example.com", server: "rdap.org", raw: "Domain Name: EXAMPLE.COM\nStatus: active",
      noteCode: "rdap_fallback", summary: {status:["active"], nameservers:["ns.example.com"]},
    };
    evaluate(`window.__plan.push({data:${JSON.stringify(data)}})`);
    submit("example.com");
    waitFor("window.__completed === 1 && !document.querySelector('button[type=submit]').disabled");
    // The document language is the full BCP 47 tag (see getIntlLocale), not the registry key.
    assert.equal(evaluate("document.documentElement.lang"), "de-DE");
    assert.ok(evaluate("document.body.innerText.includes('WHOIS war nicht verfügbar.')"));
    clickRole("button", "Rohdaten anzeigen");
    assert.equal(evaluate("document.querySelector('#whois-raw-result').textContent"), data.raw);
    assert.equal(evaluate("document.querySelector('button[aria-controls=whois-raw-result]').getAttribute('aria-expanded')"), "true");
    assertFits();
    assertHealthy();
  });

  check("German tool descriptions fit at 320px", () => {
    browser("set", "headers", JSON.stringify({"accept-language":"de"}));
    browser("set", "viewport", "320", "740");
    for (const path of ["/", "/check", "/asn", "/dns", "/cdn", "/ping", "/whois", "/reputation"]) {
      open(path);
      assert.equal(evaluate("document.documentElement.lang"), "de-DE");
      assertFits();
      assert.equal(evaluate(`(() => {
        const subtitle = document.querySelector('.app-page-subtitle');
        return !!subtitle && subtitle.scrollHeight <= subtitle.clientHeight + 1;
      })()`), true, path);
    }
  });

  check("touch tabs fit inside their padded list", () => {
    browser("set", "device", "iPhone 12");
    open("/ping");
    assert.ok(evaluate("matchMedia('(pointer: coarse)').matches"));
    assert.ok(evaluate(`(() => {
      const list = document.querySelector('.app-ping-modes');
      const bounds = list.getBoundingClientRect();
      const tabs = [...list.querySelectorAll('[role=tab]')];
      return tabs.length === 4 && tabs.every(tab => {
        const rect = tab.getBoundingClientRect();
        return rect.height >= 44 && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
      });
    })()`));
  });

}

try {
  if (pingAuthOnly) verifyPingAuth();
  else verifyBrowser();
  const errors = browser("errors");
  assert.deepEqual(errors.errors ?? [], [], "No uncaught browser errors");
  writeFileSync(join(artifacts, "results.json"), JSON.stringify({baseUrl, passed, errors}, null, 2));
  console.log(`Browser verification: ${passed.length} checks passed. Evidence: ${artifacts}`);
} catch (error) {
  try { browser("screenshot", join(artifacts, "failure.png")); } catch { /* Keep the original failure. */ }
  console.error(`Browser evidence: ${artifacts}`);
  throw error;
} finally {
  browser("close");
}
