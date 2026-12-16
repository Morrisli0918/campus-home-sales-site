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
