# Answer checking --------------------------------------------------------
#
# An answer is accepted when, after cleanup, it matches one of the
# question's accepted answers exactly or within a small typo allowance.
# Typo matching is blocked when the student's answer is at least as close
# to a *wrong* term used elsewhere in the bank (so "triploblastic" is never
# accepted as a typo of "diploblastic", or "radial" for "bilateral").

# Writing "@Mollusca" in the answers column of questions.csv expands to
# every name below. Add a phylum here to make "@Name" available.
phylum_aliases <- list(
  Porifera        = c("Porifera", "poriferan", "poriferans", "sponges", "sponge", "sea sponges"),
  Cnidaria        = c("Cnidaria", "cnidarian", "cnidarians", "Coelenterata", "coelenterates", "Coelenterate"),
  Ctenophora      = c("Ctenophora", "ctenophore", "ctenophores", "comb jellies", "comb jelly"),
  Platyhelminthes = c("Platyhelminthes", "Platyhelminthes", "platyhelminth", "platyhelminths",
                      "flatworms", "flatworm", "flat worms", "Platyhelminthe"),
  Nematoda        = c("Nematoda", "nematode", "nematodes", "roundworms", "roundworm", "Nemata", "round worms"),
  Rotifera        = c("Rotifera", "rotifer", "rotifers"),
  Nemertea        = c("Nemertea", "nemertean", "nemerteans", "ribbon worms", "ribbon worm"),
  Mollusca        = c("Mollusca", "mollusc", "molluscs", "mollusk", "mollusks", "molluscan", "molluscans"),
  Annelida        = c("Annelida", "annelid", "annelids", "segmented worms", "segmented worm", "annelid worms"),
  Arthropoda      = c("Arthropoda", "arthropod", "arthropods"),
  Tardigrada      = c("Tardigrada", "tardigrade", "tardigrades", "water bears", "water bear"),
  Onychophora     = c("Onychophora", "onychophoran", "velvet worms", "velvet worm"),
  Brachiopoda     = c("Brachiopoda", "brachiopod", "brachiopods", "lamp shells"),
  Echinodermata   = c("Echinodermata", "echinoderm", "echinoderms"),
  Hemichordata    = c("Hemichordata", "hemichordate", "hemichordates", "acorn worms", "acorn worm"),
  Chordata        = c("Chordata", "chordate", "chordates"),
  Bryozoa         = c("Bryozoa", "bryozoan", "bryozoans", "Ectoprocta", "ectoprocts", "moss animals"),
  Phoronida       = c("Phoronida", "phoronid", "phoronids", "horseshoe worms"),
  Chaetognatha    = c("Chaetognatha", "chaetognath", "chaetognaths", "arrow worms", "arrow worm"),
  Nematomorpha    = c("Nematomorpha", "nematomorph", "nematomorphs", "horsehair worms", "horsehair worm", "gordian worms"),
  Priapulida      = c("Priapulida", "priapulid", "priapulids", "penis worms"),
  Kinorhyncha     = c("Kinorhyncha", "kinorhynch", "kinorhynchs", "mud dragons"),
  Loricifera      = c("Loricifera", "loriciferan", "loriciferans"),
  Acanthocephala  = c("Acanthocephala", "acanthocephalan", "acanthocephalans", "thorny-headed worms", "spiny-headed worms"),
  Gastrotricha    = c("Gastrotricha", "gastrotrich", "gastrotrichs"),
  Entoprocta      = c("Entoprocta", "entoproct", "entoprocts", "Kamptozoa")
)

# Look-alike wrong terms that may not appear as an answer anywhere in the
# bank. They are never accepted as typos of a right answer.
confusable_terms <- c(
  "exoskeleton", "endoskeleton", "hydrostatic skeleton",
  "ectoderm", "endoderm", "mesoderm", "monoblastic",
  "protostome", "deuterostome", "coelomate", "eucoelomate",
  "radial", "biradial", "bilateral", "asymmetrical", "spherical",
  "open", "closed", "mouth", "anus",
  "polyp", "medusa", "nerve net", "nerve cord",
  "1", "2", "3", "4", "5", "one", "two", "three", "four", "five", "zero",
  # deep sea
  "photosynthesis", "epipelagic", "mesopelagic", "bathypelagic", "abyssopelagic",
  "hadopelagic", "photic zone", "aphotic zone", "smaller", "smaller eggs",
  "rise", "rises", "decrease", "decreases", "low", "hot", "warm", "warmer",
  "nitrogen", "ammonia", "countershading", "counterillumination",
  "hydrothermal vent", "cold seep", "upwelling", "photosynthetic bacteria"
)

# Answers longer than this are refused (the game asks for 1-3 words).
# A prompt whose accepted answers include a longer term, such as
# "dorsal hollow nerve cord", allows that many words instead.
MAX_ANSWER_WORDS <- 3

# Counts the words as typed (every word counts, including "the" or "they").
word_count <- function(answer) {
  a <- tolower(enc2utf8(answer))
  a <- gsub("[\u2018\u2019'`]", "", a)
  a <- trimws(gsub("[^a-z0-9]+", " ", a))
  if (!nzchar(a)) 0L else length(strsplit(a, " ", fixed = TRUE)[[1]])
}

# Words that flip the meaning of a phrase ("not high").
negation_words <- c("not", "no", "never", "isnt", "arent", "dont", "doesnt", "without")

# Lower-case, turn punctuation into spaces, drop leading "a/an/the".
normalize_answer <- function(x) {
  x <- tolower(enc2utf8(x))
  x <- gsub("[\u2018\u2019'`]", "", x)          # o'war -> owar, lion's -> lions
  x <- gsub("[^a-z0-9]+", " ", x)
  x <- trimws(gsub("\\s+", " ", x))
  x <- sub("^(because|since|so|to|it|they|its|theyre|it is|they are) ", "", x)
  x <- sub("^(a|an|the) ", "", x)
  x
}

# Crude singular form so "sponges" matches "sponge".
singular <- function(x) sub("(?<=[a-z]{3})s$", "", x, perl = TRUE)

# Split the pipe-separated answers column and expand @Phylum tokens.
expand_answers <- function(answer_field) {
  parts <- trimws(strsplit(answer_field, "|", fixed = TRUE)[[1]])
  parts <- parts[parts != ""]
  out <- unlist(lapply(parts, function(p) {
    if (startsWith(p, "@")) {
      key <- substring(p, 2)
      if (!key %in% names(phylum_aliases)) {
        stop("Unknown phylum token '", p, "' in questions.csv. ",
             "Add it to phylum_aliases in R/answer_check.R.")
      }
      phylum_aliases[[key]]
    } else {
      p
    }
  }))
  unique(singular(normalize_answer(out)))
}

# How many typos to forgive, based on the length of the answer.
typo_allowance <- function(n_chars) {
  ifelse(n_chars <= 4, 0L, ifelse(n_chars <= 8, 1L, 2L))
}

# Read the bank and pre-compute accepted and rejected terms per question.
load_question_bank <- function(path = "data/questions.csv") {
  bank <- utils::read.csv(path, stringsAsFactors = FALSE, encoding = "UTF-8",
                          strip.white = TRUE)
  # The grouping column can be called "group" or "phylum". Each round draws
  # one prompt from every group before repeating any group.
  if (!"phylum" %in% names(bank) && "group" %in% names(bank)) bank$phylum <- bank$group
  required <- c("id", "phylum", "topic", "prompt", "answers", "explanation")
  missing <- setdiff(required, names(bank))
  if (length(missing)) stop("questions.csv is missing columns: ", paste(missing, collapse = ", "))

  bank$accepted <- lapply(bank$answers, expand_answers)
  all_terms <- unique(c(unlist(bank$accepted),
                        singular(normalize_answer(unlist(phylum_aliases))),
                        singular(normalize_answer(confusable_terms))))
  bank$rejected <- lapply(bank$accepted, function(acc) setdiff(all_terms, acc))
  bank$max_words <- vapply(bank$answers, function(field) {
    parts <- trimws(strsplit(field, "|", fixed = TRUE)[[1]])
    parts <- parts[nzchar(parts) & !startsWith(parts, "@")]
    longest <- if (length(parts)) max(vapply(parts, word_count, integer(1))) else 0L
    as.integer(max(MAX_ANSWER_WORDS, longest))
  }, integer(1), USE.NAMES = FALSE)
  bank
}

# Returns TRUE/FALSE for one student answer against one question row.
check_answer <- function(answer, accepted, rejected, max_words = MAX_ANSWER_WORDS) {
  if (word_count(answer) > max_words) return(FALSE)
  a <- singular(normalize_answer(answer))
  if (!nzchar(a)) return(FALSE)
  if (a %in% accepted) return(TRUE)
  if (a %in% rejected) return(FALSE)

  allow <- typo_allowance(nchar(a))
  if (allow > 0) {
    d_ok  <- min(utils::adist(a, accepted))
    d_bad <- if (length(rejected)) min(utils::adist(a, rejected)) else Inf
    if (d_ok <= allow && d_ok < d_bad) return(TRUE)
  }

  contains_accepted_phrase(a, accepted, rejected, max_words)
}

# Accept a short phrase that contains a right answer, e.g. "they're
# generalists" for "generalists". It fails if the sentence also contains a wrong
# term or a negation that isn't part of the matched answer.
contains_accepted_phrase <- function(a, accepted, rejected, max_words = MAX_ANSWER_WORDS) {
  words <- strsplit(a, " ", fixed = TRUE)[[1]]
  if (length(words) < 2 || length(words) > max_words) return(FALSE)
  padded <- paste0(" ", a, " ")
  # also try each word in singular form, so "deposit feeders eat mud" works
  padded_sing <- paste0(" ", paste(singular(words), collapse = " "), " ")
  has <- function(term) {
    grepl(paste0(" ", term, " "), padded, fixed = TRUE) ||
      grepl(paste0(" ", term, " "), padded_sing, fixed = TRUE)
  }

  hits <- Filter(function(t) nchar(t) >= 4 && has(t), accepted)
  if (!length(hits)) return(FALSE)
  inside_hit <- function(t) any(vapply(hits, function(h) grepl(paste0(" ", t, " "), paste0(" ", h, " "), fixed = TRUE), logical(1)))

  bad <- Filter(function(t) has(t) && !inside_hit(t), rejected)
  if (length(bad)) return(FALSE)
  neg <- Filter(function(t) has(t) && !inside_hit(t), negation_words)
  length(neg) == 0
}
