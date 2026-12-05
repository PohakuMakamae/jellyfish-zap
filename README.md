# Jellyfish Zap

A fast-paced study game for marine biology. The live question bank is `docs/questions.csv` (currently animal diversity, Porifera to Chordata). Other banks are saved in `data/`. A jellyfish sits in the middle of a ring of organisms. Each prompt lights a 20-second fuse, and time left over fills a life bar that earns lives. Type a correct answer before it burns out, or you get zapped and lose one of your two lives. The score is how many of the 20 prompts you get right.

This is the **solo version**. The other organisms in the ring are placeholders for classmates in a future multiplayer version.

There are two ways to run the same game:

- **Online classroom version** (the `docs/` folder): runs entirely in the browser, so it can be hosted free on GitHub Pages with no time limits. Students scan a QR code and play on their phones. See "Use it in class" below.
- **RStudio version** (`app.R`): runs on your computer with Shiny, which is handy for testing questions before class.

Both use the same questions (`docs/questions.csv`), pixel art and answer rules.

## Use it in class (free, with a QR code)

GitHub Pages hosts the `docs/` folder as a website for free. Do this once:

1. **Put the project on GitHub.** Create an empty repository called `jellyfish-zap` on github.com (don't add a README). Then, in RStudio's **Terminal** tab with the project open:

   ```bash
   git init
   git add .
   git commit -m "Jellyfish Zap"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/jellyfish-zap.git
   git push -u origin main
   ```

2. **Turn on GitHub Pages.** On the repository's page, go to **Settings → Pages**. Under "Build and deployment", set **Source** to *Deploy from a branch*, choose branch **main** and folder **/docs**, then **Save**.
3. **Wait a minute or two.** The page then shows your game's address, which looks like `https://YOUR-USERNAME.github.io/jellyfish-zap/`.

**In class:** open that address on the classroom computer and click **TEACHER: SHOW CLASS QR CODE**. Project the QR code, and students scan it with their phone cameras. Each student plays their own round. Press Esc or **CLOSE** to hide the code.

**To update the questions later:** edit `docs/questions.csv`, then in the Terminal run `git add .`, `git commit -m "Update questions"` and `git push`. The live game updates within a couple of minutes.

Good to know:

- Nothing is sent anywhere. Answers and scores stay on each student's phone and disappear when they close the page.
- The game's settings for the online version (timer, lives, prompts per round, subtitle) are at the top of `docs/engine.js`. The RStudio version's are at the top of `app.R`.
- Opening `docs/index.html` by double-clicking it won't load the questions, because browsers block that for files on your computer. Use the GitHub Pages address, or test questions with the RStudio version.
- Test the address on the school Wi-Fi and on a phone before class.

## Class ranking (Google Sheet)

After a round, students see two pages:

1. **Final score and answer review.** Score = correct answers x 100 + lives left x 50. The review table is the same as before.
2. **Class ranking.** An arcade-style high-score list with each student's animal, nickname and score, best score per student, for today and the current question bank. It refreshes every 10 seconds, so you can project it with **TEACHER: SHOW CLASS RANKING** on the start screen.

To rank the whole class, the scores need a shared place to live: a Google Sheet. Set it up once (about 5 minutes):

1. Go to [sheets.new](https://sheets.new) to make a new Google Sheet. Name it something like "Jellyfish Zap scores".
2. In the sheet, open **Extensions → Apps Script**. Delete the code in the editor, paste in everything from `scoreboard/Code.gs`, and click **Save**.
3. Click **Deploy → New deployment**. Click the gear next to "Select type" and choose **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then click **Deploy**.
4. Google asks you to authorize the script. Click through and allow it. It only uses this one spreadsheet. If you see "Google hasn't verified this app", click **Advanced**, then **Go to (project name)**, because it's your own script.
5. Copy the **Web app URL** (it ends in `/exec`).
6. Paste it into `docs/config.js` as the `scoreboardUrl`, between the quotation marks, and push the change. Or send the URL to Claude to do it.

Good to know:

- **What's saved:** each finished round adds a row to the **Scores** tab (time, nickname, animal, correct answers, lives left, score, bank). No names or emails, only the nicknames students type.
- **Clearing the ranking:** the ranking only shows today's scores, so it starts fresh each day. To clear it during class, delete the rows in the Scores tab (keep row 1).
- **Switching banks:** when you switch question banks, also change `bankName` in `docs/config.js`, so each bank has its own ranking.
- **School Google accounts:** some schools block "Anyone" access for scripts. If **Anyone** isn't offered in step 3, use a personal Gmail account instead.
- **Before the Sheet is set up:** the ranking shows only scores played on the same device, with a note saying so.

## Run it in RStudio

1. Unzip the folder and double-click `jellyfish-zap.Rproj` to open it in RStudio.
2. Install Shiny once: `install.packages("shiny")`. It's the only package the game needs.
3. Open `app.R` and click **Run App**. For the best experience, choose *Run External* from the dropdown so it opens in your web browser.

## How a round works

- There are 20 prompts. Each round draws one prompt from every group in the `group` column (for the deep-sea bank: environment, mesopelagic, bathypelagic & abyssopelagic, benthos, and vents & seeps), fills the rest at random, then shuffles them.
- Each prompt gives 20 seconds.
- **Time left over fills the life bar** (shown at the top). For example, answering in 5 seconds adds 15 seconds to the bar. When the bar reaches 60 seconds, the student gets a life back, or an extra life if they still have both, and the bar starts filling again. Lives top out at 5.
- Getting zapped costs a life but doesn't empty the life bar.
- The score is the number of prompts answered correctly, out of 20. If a student loses both lives, the round ends and the remaining prompts count as not answered.
- Answers are limited to 1–3 words. A longer answer gets a "too long" message and doesn't count, so students have to retype it while the fuse burns. If a prompt's accepted answers include a longer term (like "dorsal hollow nerve cord"), that prompt allows that many words. The default limit is `MAX_ANSWER_WORDS` in `R/answer_check.R`.
- Wrong answers cost nothing. Students keep typing until they get one right, but the fuse keeps burning.
- After each prompt, a short explanation appears. If the student was zapped, they also see example answers.
- The results screen reviews every prompt and lists any answers that weren't accepted, so students can flag answers that should have counted.

Timer length, life bar size, starting and maximum lives, prompts per round and the start-screen subtitle are set at the top of `docs/engine.js` for the online version and `app.R` for the RStudio version.

## The 8-bit look

All artwork is pixel art drawn in code, so it looks the same in every browser. No emoji or image files are used.

- **Sprites** live in `docs/sprites.js`. There are 25 organisms to choose from (sponge, worm, snail, octopus, crab, luna moth, butterflyfish, sea star, owl, sea bunny, seagull, moon jelly, whale shark, clownfish, pufferfish, anglerfish, tortoise, seahorse, leaf sheep slug (Costasiella), seal, sea pig, fruit bat, kangaroo, penguin and ladybird beetle), each a 24×24 grid of letters where each letter is one pixel and `.` is transparent. They're drawn from simple shapes by `tools/sprites24.py` (run `python3 tools/sprites24.py docs/sprites.js` to rebuild them after editing a drawing). The picker on the start screen lists whatever organisms are in `sprites.js`.
- **Fonts** are bundled in `docs/fonts`: Press Start 2P for headings and VT323 for reading text. Both are free under the SIL Open Font License (see `docs/fonts/LICENSE.txt`) and work offline.
- **Colours and effects** are in `docs/style.css`. The jellyfish changes colour from blue to red as the fuse burns down, and the fuse is a ring of blocks that go out one by one.

## Music and sound effects

The game makes its own chiptune music and sound effects in code (`docs/audio.js`), with no audio files:

- **Music:** three original looping tracks, one each for the home screen, the play screen (it speeds up when the fuse is nearly out) and the score and ranking pages.
- **Sound effects:** a rising chime for a correct answer, a low "nope" for a wrong one, and a crackling buzz for the zap.
- **On/off buttons:** **MUSIC** and **SFX** sit in the bottom-right corner of every screen. Each student's choice is remembered on their device.
- **Defaults:** music starts off and effects start on, so a classroom doesn't start with 30 phones playing music at once. Change `musicOnByDefault`, `sfxOnByDefault` or `volume` in `docs/config.js`.
- Browsers only allow sound after a tap, so sound starts when a student first taps something, such as PRESS START.

## Editing the questions

Both versions read `docs/questions.csv`, which opens in Excel or Google Sheets. Each row is one prompt:

| column | what it's for |
|---|---|
| `id` | any unique number |
| `group` | the group used to balance rounds (one prompt per group per round). Older banks may call this column `phylum`, which also works |
| `topic` | small label shown above the prompt |
| `prompt` | the question |
| `answers` | every accepted answer, separated by `\|` |
| `explanation` | shown after the prompt is answered or zapped |

Tips:

- **Answers are forgiving.** Matching ignores capital letters, punctuation, "a/the" at the start and a trailing "s", and it allows a typo or two in longer words. You don't need to list "Sponges" and "sponge" separately.
- **Keep accepted answers to 1–3 words** unless the term itself needs more. A longer term raises the word limit for that prompt only.
- **Short phrases count.** An answer like "they're generalists" is accepted if it contains an accepted answer ("generalists"), as long as it doesn't also contain a wrong term or a "not".
- **Phylum shortcuts.** Writing `@Mollusca` in the answers column accepts "Mollusca", "mollusc", "mollusks" and so on. The list of shortcuts is in `R/answer_check.R` (`phylum_aliases`).
- **Look-alikes are never accepted as typos.** Even though "triploblastic" is only two letters away from "diploblastic", it won't count for the cnidarian question, and "radial" won't count for "bilateral". The checker does this by refusing any answer that is closer to a wrong term used elsewhere in the bank. Add extra look-alike terms to `confusable_terms` in `R/answer_check.R`.
- **Missing answers are rejected.** If students find a correct answer the game doesn't accept, add it to that row's `answers` column.
- If you save the CSV from Excel, choose **CSV UTF-8** so apostrophes and special characters survive.

### Switching question banks

Saved banks live in `data/`: `questions_animal_diversity.csv` and `questions_deep_sea.csv` (Lecture 26, The Ocean Depths). The game always plays `docs/questions.csv`, so to switch banks, copy the one you want over `docs/questions.csv` and change the subtitle at the top of `docs/engine.js` (and `app.R`). Keep each bank saved in `data/` too, so nothing is lost when you switch. To make a bank for another lecture, copy either CSV and replace the rows.

After editing, run the checker tests to make sure nothing broke:

```r
source("tests/test_answers_deep_sea.R")           # deep-sea bank
source("tests/test_answers_animal_diversity.R")   # animal diversity bank
```

## Other hosting options

The online version is a plain website, so any free static host works (GitHub Pages, Netlify, Cloudflare Pages): upload the contents of `docs/`. The RStudio version can also be hosted on shinyapps.io or Posit Connect Cloud, but their free plans limit active hours each month, so GitHub Pages is the better fit for class.

## Project layout

```
docs/               the online classroom version (what GitHub Pages publishes)
  index.html        page layout
  questions.csv     the live question bank, used by both versions
  engine.js         game logic, scoring and answer rules for the online version
  config.js         settings: Google Sheet URL, bank name, points, sound defaults (shared)
  audio.js          chiptune music and sound effects (shared)
  game.js           pixel arena, fuse timer, animations, QR code and end pages (shared)
  sprites.js        pixel-art organisms, jellyfish and hearts (shared)
  style.css         8-bit look and feel (shared)
  qrcode.js         QR code library (MIT license)
  fonts/            bundled pixel fonts (SIL Open Font License)
app.R               RStudio version: game logic and page layout
scoreboard/Code.gs  Google Apps Script for the class ranking (paste into your Sheet)
tools/sprites24.py  draws the 24x24 organism sprites (Python + Pillow)
R/answer_check.R    RStudio version: answer rules (kept identical to engine.js)
data/questions_animal_diversity.csv  animal diversity bank (68 prompts)
data/questions_deep_sea.csv          deep-sea bank, Lecture 26 (67 prompts)
tests/              checks the answer matcher against each bank
```
