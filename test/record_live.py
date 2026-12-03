"""Record a real MergeCrew run. Requires the live runner, code-server, and Playwright."""
import os
import pathlib
import time
import urllib.request
from playwright.sync_api import expect, sync_playwright

runner = os.getenv("MERGECREW_DEMO_URL", "http://127.0.0.1:8787")
editor = os.getenv("MERGECREW_EDITOR_URL", "http://127.0.0.1:18787")
media = pathlib.Path("docs/media")
media.mkdir(parents=True, exist_ok=True)

def title(page):
    expect(page.locator("#mode")).to_contain_text("Qwen",timeout=12000)
    expect(page.locator("#status")).to_contain_text("Runner connected")

def main():
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
        recording=browser.new_context(viewport={"width":1152,"height":864},
            record_video_dir=os.environ["MERGECREW_RECORD_DIR"],
            record_video_size={"width":1152,"height":864})
        board=recording.new_page()
        board.goto(runner)
        title(board)
        tasks=[
            ("normalize.js","Write a JavaScript CommonJS file containing a single exported function. Given a string, replace every semicolon with a comma and return the new string. Use only module.exports and no Markdown."),
            ("total.js","Write a JavaScript CommonJS file containing a single exported function. Given an array of numbers return their sum, or zero for an empty array. Use module.exports. Do not use Markdown."),
            ("label.js","Write a JavaScript CommonJS file containing a single exported function. Given a number n, return the string Total: followed by one space and n. For example, for 12 return Total: 12. Use module.exports and no Markdown."),
        ]
        for idx,(file,task) in enumerate(tasks,1):
            board.get_by_label("Task",exact=True).fill(task)
            board.get_by_label("Target file",exact=True).fill(file)
            if idx==3: board.get_by_label("Start after").select_option(label="Agent 1")
            board.get_by_role("button",name="Add agent",exact=True).click()
            expect(board.locator(".card")).to_have_count(idx)
        board.locator("#cards").scroll_into_view_if_needed()
        board.screenshot(path=media/"live-agents-running.png",full_page=False)
        expect(board.locator("#summary")).to_contain_text("3 completed",timeout=150000)
        card=board.locator(".card").filter(has_text="Agent 1")
        card.get_by_role("button",name="View diff").click()
        expect(card.locator(".patch")).to_contain_text("module.exports")
        board.screenshot(path=media/"live-agents-completed.png",full_page=False)
        time.sleep(5)
        video=board.video
        recording.close()
        video.save_as(pathlib.Path(os.environ["MERGECREW_RECORD_DIR"])/"live.webm")
        editorPage=browser.new_page(viewport={"width":1300,"height":930})
        editorPage.goto(editor)
        editorPage.locator('input[name=password]').fill(os.environ["MERGECREW_EDITOR_TEST_PASSWORD"])
        editorPage.locator('input[name=password]').press("Enter")
        button=editorPage.get_by_role("tab",name="MergeCrew",exact=True)
        expect(button).to_be_visible(timeout=25000)
        button.click()
        webview=editorPage.frame_locator("iframe.webview").first.frame_locator("iframe#active-frame")
        expect(webview.locator("#summary")).to_contain_text("3 completed",timeout=20000)
        expect(webview.locator(".card")).to_have_count(3)
        editorPage.keyboard.press("Control+Alt+b")
        sash=editorPage.locator(".part.sidebar + .monaco-sash").first
        if sash.count() and sash.is_visible():
            pos=sash.bounding_box()
            if pos:
                editorPage.mouse.move(pos["x"]+2,pos["y"]+pos["height"]/2)
                editorPage.mouse.down()
                editorPage.mouse.move(pos["x"]+300,pos["y"]+pos["height"]/2,steps=8)
                editorPage.mouse.up()
        expect(webview.get_by_text("Agent 1",exact=True).last).to_be_visible()
        editorPage.screenshot(path=media/"mergecrew-in-vscode.png")
        browser.close()
    print("Captured 3 live coding tasks, completed diffs, and installed VS Code extension attached to the real runner.")

if __name__=="__main__":
    main()
