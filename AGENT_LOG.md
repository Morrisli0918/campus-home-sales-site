# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```

## 2026-11-11: Compare median home sale prices by city

- **Asked:** "Read AGENTS.md and docs/data_description_sheet.md first. Replace the placeholder index.html with a page comparing median home sale prices by city, computed from data/college_town_home_sales.csv. Use city and state together if needed to distinguish cities. Exclude sale prices below $10,000 and explain that filter on the page. Format median prices as whole dollars and include the number of eligible sales for each city. Keep all five original files in data/ unchanged and record this session in AGENT_LOG.md. Verify the calculations against the source CSV and report what you checked. Make the changes on a working branch and show them for review before opening a pull request or merging."
- **Agent produced:** Created branch `compare-city-median-prices` and replaced the placeholder with a plain HTML/CSS/JavaScript page that reads the source CSV, groups by city and state, excludes prices below `$10,000`, calculates medians in the browser, and shows whole-dollar medians with eligible-sale counts.
- **Checked or changed:** The first log update used the file's existing outline but did not satisfy its required dated entry format, so it was replaced with this entry. Independently checked the CSV with Python's standard-library CSV reader: 35,442 total rows, 40 excluded sales, 35,402 eligible sales, 18 city/state groups, and the same medians and counts used by the page. Confirmed the five original files in `data/` were not modified.

## 2026-12-15: Complete the final college-town home sales website

- **Asked:** “可以直接幫我完成這份作業嗎？”
- **Agent produced:** Built Q1–Q10, the interactive explorer, city comparison, sortable results, methods and insights. Refined chart scales, map controls, shareable settings and mobile readability in separate review rounds.
- **Checked or changed:** Matched the input CSV byte-for-byte against its GitHub blob, then cross-checked 413 numerical and label fields across Q1–Q10 with independently written SQLite queries. Verified 35,442 source rows, 35,371 in-scope sales, and inclusive price boundaries. Corrected the initial control lookup so every interdependent question selector could populate separately.

## 2026-12-15: Implement the Claude review checklist

- **Asked (key excerpts):** “從最新的 main 建立新分支 review-fixes。不要直接改 main，不要合併 PR，不要改寫或 squash 現有 commit。” “Q1–Q10 的計算已用原始 CSV 獨立驗證正確，不要改計算規則。analysis.mjs 除非必要不要動。” “如果有任何一項留白，不要動 P2，最後提醒我。”
- **Review source and implementation:** Claude supplied the review checklist. Local Codex (GPT-6.2 Sol) implemented the filter reset, linked Explore price histogram, Q10 distance histogram and median, map zoom and tile handling, and chart and copy refinements. Updated the README and left P2 unchanged because the personal-experience fields were blank.
- **Checked:** Ran JavaScript syntax checks and compared the input CSV Git blob with the original. Used a local Chromium preview with the same source CSV to verify all specified answers, both Q10 cases, the one-click reset, histogram counts, focus tooltips, and all 18 city selections by map hit-testing. At 390, 768, and 1440 pixels, the checks found no horizontal overflow in either theme or uncaught JavaScript errors. Reopened the Davis, CA and 2024 filtered URL in a new tab and verified that it restored the 295 matching sales.

## 2026-12-15: Test the review fixes and polish the site with Claude

- **Asked (key excerpts):** “反正大方向就是請你幫我驗證處理剩餘問題，並且優化美化網站” “不要改 data/、Q1–Q10 的計算規則或 analysis.mjs。” “只有 A–D 的親身經驗都由我填好後，才可以改寫 P2。現在請保留原文。”
- **Agent produced:** Claude Opus 5.5 worked on branch `claude-final-polish`, started from `review-fixes`. It fixed touch selection on the map, tile-failure cleanup, and Q10 phone labels. It then refined the layout, controls, loading state, and dark map, and added filter tags, key-number comparisons, a quarterly city trend, extra table columns, and a filtered CSV download.
- **Problems found in testing:** On an emulated phone, ten cities needed three taps, and a quick second tap was read as a double-click zoom. An uncaught Leaflet error appeared when every map tile failed. In Claude's own first draft of the two-handle slider, the handles could not be pulled left after meeting; a drag test caught it. The planned 2024 versus 2023 comparison was dropped because recorded sales begin on March 27, 2023.
- **Checked:** Compared Q1–Q10 in headless Chrome with separate pandas calculations, including every Q7 and Q9 option, 162 Q8 ranges, and 277 Q10 settings. Tested all 18 cities with emulated touch, partial and total tile failure, tooltips, the one-click reset, a shared link, slider dragging and keyboard use, the quarterly values, and the downloaded CSV against the source. Checked 320, 390, 768, 1024, and 1440 pixel widths in both themes. No physical phone or other browser was tested. The data files, `analysis.mjs`, and P2 were not changed.

## 2026-12-15: Rewrite P2 from Morris's answers

- **Asked:** “1. chat gpt claude 2. 針對這個問題你可以幫我回覆嗎？ 3. 我自己檢查了網站頁面以及功能，另外提供美化排版上得建議 4. 我偏好透過AI協作處理，因為能夠精準處理問題並且效率高，在debug上也能處理”
- **Agent produced:** Claude rewrote P2 from these answers. The mistake described is the Reset filters problem recorded in the review.
- **Checked or changed:** Removed the old statement that Codex built Part 1, because pull request #1 shows GitHub Copilot. Confirmed the length is between 150 and 300 words.

## 2026-12-15: Fix the Q3 chart on wide screens

- **Asked:** “可以請你以一位視覺設計師的身份來看，這個網站有什麼可以優化美化的地方嗎？”
- **Agent produced:** Claude's full-page review showed the Q3 rank chart covering part of Q4 on desktop. The earlier layout checks had missed it because they tested sideways overflow and label overlap, not charts extending below their cards. Limited the chart row to its intended height.
- **Checked or changed:** Added a check that no chart extends past its card and ran it from 320 to 1920 pixels in both themes.

## 2026-12-15: Give the questions an editorial layout

- **Asked:** “就這些範例選擇適合我這網站內容的模板去優化美化”
- **Agent produced:** Claude looked at Minimal Gallery, Httpster, Seesaw, One Page Love, Lapa Ninja, and Saaspo for direction. No template or artwork was copied. Q1-Q10 now sit in three groups, with a large answer beside each chart on wide screens. The unchanged ranks in Q3 are quieter and name every city, Q5 and Q6 use thin guide lines, P1 shows its main figures, and the hero plots the 18 city medians from the data.
- **Checked or changed:** Moved the Q2 legend below its chart title and tightened the rows after viewing the full page. Repeated the Q1-Q10, feature, and layout checks from 320 to 1920 pixels in both themes.
