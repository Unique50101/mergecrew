"""Opt-in VS Code editor, sidebar, and live model smoke test for MergeCrew."""
import json
import os
import re
import urllib.request
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

root = os.getenv("MERGECREW_DEMO_URL", "http://127.0.0.1:8787")
editor = os.getenv("MERGECREW_EDITOR_URL", "http://127.0.0.1:18787")
media = Path("docs/media")
media.mkdir(parents=True, exist_ok=True)

def board_json():
    with urllib.request.urlopen(root + "/board", timeout=5) as response:
        return json.load(response)

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
    page=b.new_page(viewport={"width":1440,"height":960})
    page.goto(editor)
    page.locator('input[name=password]').fill(os.environ["MERGECREW_EDITOR_TEST_PASSWORD"])
    page.locator('input[name=password]').press("Enter")
    expect(page.get_by_role("tab",name="MergeCrew",exact=True)).to_be_visible(timeout=25000)
    panelClose=page.get_by_role("button",name=re.compile("Hide Secondary Side Bar"))
    if panelClose.count(): panelClose.click()
    page.keyboard.press("F1")
    chooser=page.locator("input.quick-input-box input, .quick-input-widget input").last
    chooser.fill(">MergeCrew: Open Agent Board")
    page.keyboard.press("Enter")
    panel=page.frame_locator("iframe.webview").first.frame_locator("iframe#active-frame")
    panel.locator("#check-provider").click()
    panel.locator("#continue-agents").click(timeout=25000)
    expect(panel.get_by_role("heading",name="What should the crew work on?")).to_be_visible(timeout=20000)
    expect(panel.locator("#live-indicator")).to_have_text("Runner connected")
    panel.get_by_role("button",name="Write tests",exact=True).click()
    expect(panel.get_by_label("Task composer",exact=True)).to_have_value(re.compile("focused tests"))
    panel.get_by_label("Number of agents").fill("3")
    panel.get_by_label("Task composer",exact=True).fill("Build three small JSON fixtures for the workspace.")
    panel.get_by_role("button",name="Send task").click()
    expect(panel.get_by_role("heading",name="Review agent assignments")).to_be_visible()
    assert board_json()["summary"]["total"]==0
    expect(panel.locator("[data-plan-task]")).to_have_count(3)
    for i in range(1,4):
        expected=json.dumps({"agent":i,"status":"ready"},separators=(",",":"))
        panel.get_by_label(f"Assignment {i}",exact=True).fill(f"Return exactly this small JSON object without Markdown: {expected}")
        panel.get_by_label(f"Target file {i}",exact=True).fill(f"checks/agent-{i}.json")
    page.screenshot(path=media/"v040-workspace-agent-plan.png")
    panel.get_by_role("button",name="Queue 3 agents").click()
    expect(panel.locator("#summary")).to_contain_text("3 completed",timeout=90000)
    expect(panel.get_by_label("Task composer",exact=True)).to_have_value("")
    state=board_json()
    assert [a["ordinal"] for a in state["agents"]]==[1,2,3]
    workspaces=Path(os.environ["MERGECREW_TEST_WORKSPACES"])
    for a in state["agents"]:
        assert json.loads((workspaces/a["result"]["workspace"]/a["targetFile"]).read_text())=={"agent":a["ordinal"],"status":"ready"}
    page.screenshot(path=media/"v040-workspace-live-results.png")
    panel.get_by_role("button",name="Agent 3: Completed · 100%",exact=True).click()
    panel.get_by_role("button",name="View diff").click()
    expect(panel.locator(".patch")).to_contain_text(re.compile(r'"agent"\s*:\s*3'))
    panel.get_by_role("button",name="Close",exact=True).click()
    page.get_by_role("tab",name="MergeCrew",exact=True).click()
    expect(page.locator("iframe.webview")).to_have_count(2)
    sidebar=page.frame_locator("iframe.webview").last.frame_locator("iframe#active-frame")
    if not sidebar.locator("#full-view").count():
        sidebar=page.frame_locator("iframe.webview").first.frame_locator("iframe#active-frame")
    # The sidebar alone shows the Open workspace affordance.
    sidebar=page.frame_locator("iframe.webview").last.frame_locator("iframe#active-frame") if sidebar.locator("body").get_attribute("data-view")!="sidebar" else sidebar
    sidebar.locator("#check-provider").click()
    sidebar.locator("#continue-agents").click(timeout=25000)
    expect(sidebar.get_by_role("button",name="Open workspace")).to_be_visible()
    expect(sidebar.locator("#summary")).to_contain_text("3 completed")
    browser=b.new_page(viewport={"width":320,"height":740})
    browser.goto(root)
    browser.locator("#check-provider").click()
    browser.locator("#continue-agents").click(timeout=25000)
    expect(browser.locator("#summary")).to_contain_text("3 completed")
    assert browser.evaluate("document.documentElement.scrollWidth===window.innerWidth")
    expect(browser.get_by_label("Number of agents")).to_be_visible()
    b.close()
print("Verified installed VS Code workspace and sidebar, three live outputs from the agent-count composer, real diff, and narrow browser layout.")
