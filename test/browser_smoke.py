"""Optional smoke test. Requires Python Playwright and Chromium."""
import os
import pathlib
import subprocess
import tempfile
import time
import urllib.request
from playwright.sync_api import sync_playwright, expect

def main():
    with tempfile.TemporaryDirectory() as work:
        port = os.getenv("MERGECREW_TEST_PORT", "18878")
        url = f"http://127.0.0.1:{port}"
        env = dict(os.environ, PORT=port, MERGECREW_MAX_ACTIVE="2",
                   MERGECREW_STATE=str(pathlib.Path(work) / "state.json"),
                   MERGECREW_HOST="127.0.0.1", MERGECREW_TOKEN="")
        runner = subprocess.Popen(["node", "src/server.js"], env=env)
        try:
            for _ in range(100):
                try:
                    with urllib.request.urlopen(url, timeout=1):
                        break
                except OSError:
                    time.sleep(0.05)
            else:
                raise RuntimeError("runner failed to start")
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
                page = browser.new_page(viewport={"width":390,"height":844})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(url)
                expect(page.locator("#status")).to_contain_text("Runner connected")
                page.get_by_role("button", name="Add 100 demo agents").click()
                expect(page.locator("#summary")).to_contain_text("100 agents")
                page.get_by_label("Name",exact=True).fill("Custom Agent")
                page.get_by_label("Task",exact=True).fill("Write CSV unit tests")
                page.get_by_role("button",name="Add agent",exact=True).click()
                card=page.locator(".card").filter(has_text="Custom Agent")
                card.get_by_role("textbox").fill("Include an empty CSV.")
                card.get_by_role("button", name="Send", exact=True).click()
                card.get_by_text("Activity & comments").click()
                expect(card.get_by_text("Include an empty CSV. (queued)")).to_be_visible()
                page.reload()
                expect(page.locator("#summary")).to_contain_text("101 agents")
                page.get_by_label("Filter").select_option("active")
                expect(page.locator(".card")).to_have_count(2)
                assert not errors, errors
                browser.close()
        finally:
            runner.terminate()
            runner.wait(timeout=5)
    print("Chromium smoke test passed: 100 demo tasks, add and comment, reload, active filter, narrow viewport.")

if __name__ == "__main__":
    main()
