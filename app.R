# Jellyfish Zap: a marine biology study game (solo version)
#
# A jellyfish sits in the middle of a ring of organisms. Each prompt lights
# a 60-second fuse. Type a correct answer before it burns out, or you get
# zapped and lose a life. Any time left on the fuse carries over to the
# next prompt, so fast answers build up a time bank that is never lost.
# The score is the number of prompts answered correctly.
#
# Run in RStudio: open this file and click "Run App".

library(shiny)

# The page files (game.js, sprites.js, style.css, fonts) and the question bank
# live in docs/, which is also the folder GitHub Pages publishes for the
# online classroom version. Both versions share the same files.
addResourcePath("jz", "docs")

source("R/answer_check.R")

# Game settings -----------------------------------------------------------
FUSE_SECONDS      <- 60   # base time for each prompt
CARRY_OVER        <- TRUE # leftover time is added to the next prompt's fuse
STARTING_LIVES    <- 2
PROMPTS_PER_ROUND <- 20
QUESTION_FILE     <- "docs/questions.csv"
SUBTITLE          <- "Animal diversity, Porifera to Chordata: answer before the fuse burns out."

bank <- load_question_bank(QUESTION_FILE)

# Pick one prompt from each group (so a round covers every topic), then top up at random if the round is longer than the number
# of groups. The order is shuffled.
draw_round <- function(bank, n) {
  groups <- split(seq_len(nrow(bank)), bank$phylum)
  groups <- groups[sample(length(groups))]
  picks <- vapply(groups, function(ix) ix[sample.int(length(ix), 1)], integer(1))
  picks <- head(picks, n)
  if (length(picks) < n) {
    rest <- setdiff(seq_len(nrow(bank)), picks)
    picks <- c(picks, rest[sample.int(length(rest), min(n - length(picks), length(rest)))])
  }
  unname(picks[sample(length(picks))])
}


# A few accepted answers to show after a zap, using the bank's own spelling.
example_answers <- function(answer_field, n = 4) {
  parts <- trimws(strsplit(answer_field, "|", fixed = TRUE)[[1]])
  parts <- ifelse(startsWith(parts, "@"), substring(parts, 2), parts)
  parts <- unique(parts[nzchar(parts)])
  head(parts, n)
}

# Pixel-art organisms (drawn by docs/sprites.js, so no emoji are needed)
avatars <- c("sponge", "worm", "snail", "octopus", "crab", "shrimp", "fish", "seastar")

# UI ----------------------------------------------------------------------
avatar_buttons <- lapply(avatars, function(nm) {
  tags$button(type = "button", class = "avatar-pick", `data-avatar` = nm, title = nm)
})

# Note: no <form> or type="submit" buttons, and text boxes have no
# type="text", so Shiny doesn't defer or bind them. game.js sends events.
ui <- tagList(
  tags$head(tags$title("Jellyfish Zap")),
  tags$head(
    tags$meta(name = "viewport", content = "width=device-width, initial-scale=1"),
    tags$link(rel = "stylesheet", href = "jz/style.css"),
    tags$script(src = "jz/sprites.js"),
    tags$script(src = "jz/qrcode.js"),
    tags$script(src = "jz/game.js")
  ),
  tags$main(id = "app",

    # Start screen
    tags$section(id = "screen-start", class = "screen active",
      tags$div(id = "title-jelly", `aria-hidden` = "true"),
      tags$h1("JELLYFISH", tags$br(), "ZAP"),
      tags$p(class = "tagline",
             SUBTITLE),
      tags$label(`for` = "nickname", "Nickname"),
      tags$input(id = "nickname", class = "text", maxlength = "12",
                 placeholder = "e.g. Nematocyst Nat", autocomplete = "off"),
      tags$div(class = "label", "Pick your organism: ", tags$span(id = "avatar-name")),
      tags$div(id = "avatar-row", avatar_buttons),
      tags$button(id = "start-btn", class = "primary", type = "button", "PRESS START"),
      tags$button(id = "qr-btn", class = "secondary", type = "button", "TEACHER: SHOW CLASS QR CODE"),
      tags$ul(class = "rules",
        tags$li(sprintf("%d prompts. Each one gives you %d seconds.",
                        PROMPTS_PER_ROUND, FUSE_SECONDS)),
        if (CARRY_OVER) tags$li("Answer fast: any time you have left carries over to the next prompt, and it keeps stacking. You keep it even if you get zapped."),
        tags$li("Answer in 1-3 words. Wrong answers don't cost anything, so keep trying until you get it, but the fuse keeps burning."),
        tags$li(sprintf("If the fuse runs out, the jellyfish zaps you. You have %d lives.", STARTING_LIVES)),
        tags$li(sprintf("Your score is how many of the %d prompts you get right.", PROMPTS_PER_ROUND))
      )
    ),

    # Game screen
    tags$section(id = "screen-game", class = "screen",
      tags$header(class = "hud",
        tags$div(class = "hud-item", tags$span(class = "hud-label", "Prompt"),
                 tags$span(id = "hud-progress", "1 / 10")),
        tags$div(class = "hud-item", tags$span(class = "hud-label", "Lives"),
                 tags$span(id = "hud-lives")),
        tags$div(class = "hud-item", tags$span(class = "hud-label", "Bonus time"),
                 tags$span(id = "hud-bonus", "+0 s")),
        tags$div(class = "hud-item meter-wrap",
                 tags$span(class = "hud-label", "Score"),
                 tags$div(class = "meter", tags$div(id = "meter-fill")),
                 tags$span(id = "hud-score", "0"))
      ),
      tags$div(id = "arena"),   # SVG ring + jellyfish drawn by game.js
      tags$div(id = "prompt-box",
        tags$div(id = "prompt-tag"),
        tags$div(id = "prompt-text")
      ),
      tags$div(id = "answer-form",
        tags$input(id = "answer", class = "text", placeholder = "1-3 words, then Enter",
                   autocomplete = "off", autocapitalize = "off", spellcheck = "false"),
        tags$button(id = "go-btn", type = "button", class = "primary", "GO")
      ),
      tags$div(id = "answer-hint", class = "hidden"),
      tags$div(id = "feedback", class = "hidden",
        tags$div(id = "feedback-title"),
        tags$div(id = "feedback-body"),
        tags$button(id = "next-btn", class = "primary", type = "button", "NEXT >")
      )
    ),

    # QR code overlay for projecting in class
    tags$div(id = "qr-overlay", class = "hidden", role = "dialog", `aria-label` = "Class QR code",
      tags$div(class = "qr-card panel",
        tags$h2("SCAN TO PLAY"),
        tags$div(id = "qr-code"),
        tags$div(id = "qr-url"),
        tags$button(id = "qr-close", class = "primary", type = "button", "CLOSE")
      )
    ),

    # Results screen
    tags$section(id = "screen-results", class = "screen",
      tags$h2(id = "results-title"),
      tags$div(id = "results-summary"),
      tags$div(id = "results-table"),
      tags$button(id = "again-btn", class = "primary", type = "button", "PLAY AGAIN")
    )
  )
)

# Server ------------------------------------------------------------------
server <- function(input, output, session) {

  state <- new.env()
  reset_state <- function() {
    state$order    <- draw_round(bank, PROMPTS_PER_ROUND)
    state$idx      <- 0L
    state$lives    <- STARTING_LIVES
    state$score    <- 0L
    state$resolved <- TRUE
    state$attempts <- character(0)
    state$history  <- list()
    state$carry    <- 0    # seconds carried over from the last prompt
    state$fuse     <- FUSE_SECONDS
  }
  reset_state()

  send <- function(type, ...) {
    session$sendCustomMessage("jz", list(type = type, ...))
  }

  current_q <- function() bank[state$order[state$idx], ]

  send_prompt <- function() {
    state$idx      <- state$idx + 1L
    state$resolved <- FALSE
    state$attempts <- character(0)
    q <- current_q()
    state$fuse <- FUSE_SECONDS + state$carry
    send("prompt",
         index = state$idx, total = length(state$order),
         prompt = q$prompt, phylum = q$phylum, topic = q$topic,
         lives = state$lives, score = state$score,
         maxScore = length(state$order),
         fuse = state$fuse, bonus = round(state$carry, 1), base = FUSE_SECONDS)
  }

  record <- function(result, answer = NA, elapsed = NA, carried = 0) {
    q <- current_q()
    state$history[[length(state$history) + 1]] <- list(
      prompt = q$prompt, phylum = q$phylum, result = result,
      answer = answer, elapsed = elapsed,
      fuse = round(state$fuse, 1), carried = carried,
      attempts = state$attempts, examples = example_answers(q$answers)
    )
  }

  finish_round <- function() {
    hist <- state$history
    send("results",
         lives = state$lives,
         score = state$score,
         maxScore = length(state$order),
         survived = state$lives > 0,
         history = hist)
  }

  observeEvent(input$jz_event, {
    ev <- input$jz_event
    switch(ev$type,

      start = {
        reset_state()
        send_prompt()
      },

      answer = {
        if (state$resolved || !identical(as.integer(ev$index), state$idx)) return()
        elapsed <- suppressWarnings(as.numeric(ev$elapsed))
        if (is.na(elapsed) || elapsed > state$fuse) return()  # the timeout will follow
        text <- substr(as.character(ev$text), 1, 80)
        q <- current_q()
        if (word_count(text) > q$max_words) {
          send("toolong", answer = text, max = q$max_words)
          return()
        }
        if (check_answer(text, q$accepted[[1]], q$rejected[[1]], q$max_words)) {
          state$score    <- state$score + 1L
          state$resolved <- TRUE
          state$carry    <- if (CARRY_OVER) round(state$fuse - elapsed, 1) else 0
          record("correct", text, round(elapsed, 1), state$carry)
          send("correct", answer = text, elapsed = round(elapsed, 1),
               carry = state$carry,
               score = state$score, explanation = q$explanation,
               last = state$idx >= length(state$order))
        } else {
          state$attempts <- unique(c(state$attempts, text))
          send("wrong", answer = text)
        }
      },

      timeout = {
        if (state$resolved || !identical(as.integer(ev$index), state$idx)) return()
        q <- current_q()
        state$lives    <- state$lives - 1L
        state$resolved <- TRUE
        # The bonus time is kept: the next fuse is again base time + bank.
        record("zapped", carried = state$carry)
        send("zapped", lives = state$lives, carry = state$carry, explanation = q$explanation,
             examples = example_answers(q$answers),
             last = state$lives <= 0 || state$idx >= length(state$order))
      },

      `next` = {
        if (!state$resolved) return()
        if (state$lives <= 0 || state$idx >= length(state$order)) finish_round()
        else send_prompt()
      }
    )
  })
}

shinyApp(ui, server)
