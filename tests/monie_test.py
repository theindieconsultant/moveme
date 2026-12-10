"""Run the golden Monie conversations against the site in a real browser.

    pip install playwright && python -m playwright install chromium
    python3 tests/monie_test.py            # all cases
    python3 tests/monie_test.py singles    # only cases whose name contains "singles"

Serves the repo locally and blocks every outside request, so nothing reaches the Sheet.
Exits 1 if any case fails.
"""
import functools, http.server, json, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CASES = json.loads((ROOT / "tests" / "monie-golden.json").read_text())["cases"]
only = sys.argv[1].lower() if len(sys.argv) > 1 else ""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_address[1]}/index.html"

def settle(pg):
    """Wait until Monie has stopped typing."""
    quiet = 0
    for _ in range(120):
        pg.wait_for_timeout(150)
        quiet = 0 if pg.query_selector("#mcLog .mc-dots") else quiet + 1
        if quiet >= 5: return

AXE = ROOT / "node_modules" / "axe-core" / "axe.min.js"
def a11y(pg):
    """Screen-reader basics in the chat, plus axe-core (serious and critical issues) when it's installed."""
    out = []
    chk = pg.evaluate(r"""() => {
      const log = document.getElementById('mcLog'), dots = document.querySelector('#mcLog .mc-dots'), chips = document.getElementById('mcChips');
      const msgs = [...document.querySelectorAll('#mcLog .mc-msg:not(.mc-dots)')];
      return { role: log.getAttribute('role'), live: log.getAttribute('aria-live'), dotsHidden: !dots || dots.getAttribute('aria-hidden') === 'true',
        group: chips.getAttribute('role') === 'group' && !!chips.getAttribute('aria-label'),
        speakers: msgs.every(m => /^(Monie|You): $/.test((m.querySelector('.sr-only') || {}).textContent || '')),
        emojiHidden: [...document.querySelectorAll('#mcLog .mc-msg')].every(m => !/[\u{1F300}-\u{1FAFF}]/u.test([...m.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join(''))),
        focus: document.activeElement && document.activeElement.id };
    }""")
    if chk["role"] != "log" or chk["live"] != "polite": out.append("log needs role=log, aria-live=polite")
    if not chk["dotsHidden"]: out.append("typing dots are not hidden from screen readers")
    if not chk["group"]: out.append("answer buttons need a labeled group")
    if not chk["speakers"]: out.append("messages need a hidden speaker name")
    if not chk["emojiHidden"]: out.append("emoji in messages are read aloud")
    if chk["focus"] != "mcIn": out.append("opening the chat should focus the message box (got %s)" % chk["focus"])
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    if pg.evaluate("document.activeElement && document.activeElement.id") != "mcFab": out.append("Escape should return focus to the ask Monie button")
    pg.click("#mcFab"); settle(pg)
    if AXE.exists():
        pg.add_script_tag(path=str(AXE))
        res = pg.evaluate("async () => (await axe.run('#mcPanel', { resultTypes: ['violations'] })).violations.filter(v => ['serious','critical'].includes(v.impact)).map(v => v.id + ': ' + v.nodes.length + ' (' + v.help + ')')")
        out += ["axe: " + r for r in res]
    return out

fails = 0
with sync_playwright() as p:
    b = p.chromium.launch()
    for c in CASES:
        if only and only not in c["name"].lower(): continue
        ctx = b.new_context(viewport={"width": 1280, "height": 860}, reduced_motion="reduce")
        block = c.get("blockFeed")
        def route(r, block=block):   # Playwright calls this with (route, request): keep block out of the call
            return r.abort() if "127.0.0.1" not in r.request.url or (block and "monie-feed" in r.request.url) else r.continue_()
        ctx.route("**/*", lambda r, req=None: route(r))
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)));
        pg.goto(URL); pg.wait_for_timeout(600); pg.click("#mcFab"); settle(pg)
        mark, problems = 0, []
        try:
            for st in c["steps"]:
                mark = pg.eval_on_selector_all("#mcLog .mc-msg", "e => e.length")
                if isinstance(st, dict) and "click" in st: pg.locator(st["click"]).last.click(timeout=4000)
                elif isinstance(st, dict): pg.locator("#mcChips .mc-chip", has_text=st["chip"]).first.click(timeout=4000)
                else: pg.fill("#mcIn", st); pg.press("#mcIn", "Enter")
                settle(pg)
        except Exception as e:
            problems.append("step failed: %s" % str(e).splitlines()[0])
        msgs = pg.eval_on_selector_all("#mcLog .mc-msg.m:not(.mc-dots)", "e => e.map(x => x.innerText.replace(/\\s+/g, ' ').trim())")
        allm = pg.eval_on_selector_all("#mcLog .mc-msg", "e => e.map(x => x.innerText.replace(/\\s+/g, ' ').trim())")
        scope = " \n ".join(msgs if c.get("anywhere") or not c["steps"] else [m for m in allm[mark:]])
        chips = pg.eval_on_selector_all("#mcChips .mc-chip", "e => e.map(x => x.innerText)")
        problems += ["missing /%s/" % x for x in c.get("expect", []) if not re.search(x, scope, re.I | re.M)]
        problems += ["unwanted /%s/" % x for x in c.get("not", []) if re.search(x, scope, re.I | re.M)]
        problems += ["no button /%s/" % x for x in c.get("chips", []) if not any(re.search(x, t, re.I) for t in chips)]
        problems += ["page error: " + e for e in errs]
        if c.get("a11y"): problems += a11y(pg)
        print(("PASS  " if not problems else "FAIL  ") + c["name"])
        if problems:
            fails += 1
            for x in problems: print("        " + x)
            print("        monie said: " + " | ".join(allm[mark:])[:600])
        ctx.close()
    b.close()
print(f"\n{fails} failing" if fails else "\nall passing")
sys.exit(1 if fails else 0)
