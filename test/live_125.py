"""Opt-in 125-live-task smoke test. Uses the configured provider and its quota."""
import json
import os
import re
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

root = os.getenv("MERGECREW_DEMO_URL", "http://127.0.0.1:8787")
out = Path("docs/media")
out.mkdir(parents=True, exist_ok=True)

def board_json():
    with urllib.request.urlopen(root + "/board", timeout=10) as response:
        return json.load(response)

def main():
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
        page=browser.new_page(viewport={"width":1152,"height":864})
        page.goto(root)
        page.locator("#check-provider").click()
        page.locator("#continue-agents").click(timeout=25000)
        expect(page.locator("#live-indicator")).to_contain_text("Runner connected")
        state=board_json()
        assert state["mode"]=="live" and state["requiresTarget"] and not state["agents"],state["summary"]
        page.get_by_role("button",name="Queue multiple agents",exact=True).click()
        lines=[]
        for i in range(1,126):
            payload=json.dumps({"agent":i,"status":"ready"},separators=(",",":"))
            lines.append(f"checks/agent-{i:03}.json | Write a JSON file. Return exactly this one-line JSON object, with no Markdown: {payload}")
        page.get_by_label("Tasks, one per line").fill("\n".join(lines))
        start=time.monotonic()
        page.get_by_role("button",name="Queue batch").click()
        expect(page.locator("#summary")).to_contain_text("125 agents")
        expect(page.locator("#batch-dialog")).not_to_be_visible()
        expect(page.locator("#page-range")).to_contain_text("of 125 agents")
        page.screenshot(path=out/"live-125-queue.png")
        peak=0
        elapsed=0
        while elapsed<300:
            state=board_json();summary=state["summary"];peak=max(peak,summary["running"])
            elapsed=time.monotonic()-start
            if summary["completed"]+summary["failed"]+summary["cancelled"]==125:
                break
            if int(elapsed)%10==0: print("Live progress:",summary,flush=True)
            time.sleep(.5)
        failed_outputs=[]
        verified=0
        workspaces=Path(os.environ["MERGECREW_TEST_WORKSPACES"])
        for a in state["agents"]:
            n=a["ordinal"]
            try:
                result=a.get("result")
                if a["phase"]!="done" or result["files"]!=[f"checks/agent-{n:03}.json"]:
                    raise ValueError("Not a single completed target edit")
                data=json.loads((workspaces/result["workspace"]/a["targetFile"]).read_text())
                if data!={"agent":n,"status":"ready"}:
                    raise ValueError("Unexpected JSON")
                verified+=1
            except (ValueError,KeyError,OSError) as e:
                failed_outputs.append({"agent":n,"reason":str(e)})
        page.get_by_label("Filter agents").select_option("done")
        expect(page.locator("#summary")).to_contain_text(f'{summary["completed"]} completed')
        page.screenshot(path=out/"live-125-finished.png")
        page.get_by_label("Agents per page").select_option("all")
        expect(page.locator(".agent-row")).to_have_count(summary["completed"])
        page.get_by_label("Search agents").fill("125")
        expect(page.locator(".agent-row")).to_have_count(1)
        page.get_by_role("button",name=r"Agent 125: Completed · 100%").click()
        expect(page.get_by_role("dialog")).to_be_visible()
        expect(page.get_by_role("heading",name="Agent 125")).to_be_visible()
        page.get_by_role("button",name="View diff").click()
        expect(page.locator(".patch")).to_contain_text(re.compile(r'"agent"\s*:\s*125'))
        page.screenshot(path=out/"live-125-agent-detail.png")
        page.get_by_role("button",name="Close",exact=True).click()
        page.get_by_label("Search agents").fill("")
        page.get_by_label("Agents per page").select_option("12")
        page.set_viewport_size({"width":390,"height":844})
        expect(page.locator(".agent-row")).to_have_count(12)
        assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        page.get_by_role("button",name="Runner and appearance").click()
        page.locator("#theme").select_option("dark")
        page.get_by_role("button",name="Close",exact=True).click()
        expect(page.locator("html")).to_have_attribute("data-theme","dark")
        page.screenshot(path=out/"live-125-mobile-dark.png")
        browser.close()
    report={"provider":state["provider"],"configured_concurrency":state["maxActive"],"peak_active_observed":peak,"elapsed_seconds":round(elapsed,1),**summary,"verified_outputs":verified,"invalid_outputs":failed_outputs}
    (out/"live-125-results.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report),flush=True)
    if verified!=125: raise SystemExit(1)

if __name__=="__main__":
    main()
