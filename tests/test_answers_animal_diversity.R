# Run from the project folder:  source("tests/test_answers_animal_diversity.R")
# Checks that the answer checker accepts what it should and rejects
# common mix-ups. Add a line here whenever a student finds a bad call.

source("R/answer_check.R")
bank <- load_question_bank("data/questions_animal_diversity.csv")

expect <- function(id, answer, should_pass) {
  q <- bank[bank$id == id, ]
  got <- check_answer(answer, q$accepted[[1]], q$rejected[[1]], q$max_words)
  ok <- identical(got, should_pass)
  if (!ok) cat(sprintf("FAIL  #%d %-45s '%s' -> %s\n", id, q$prompt, answer, got))
  ok
}

results <- c(
  # Cnidaria representatives, incl. capitals, plurals, typos
  expect(7, "siphonophores", TRUE),
  expect(7, "Hydrocorals", TRUE),
  expect(7, "scyphozoans", TRUE),
  expect(7, "Man O' War", TRUE),
  expect(7, "Portuguese Man O' War", TRUE),
  expect(7, "jellyfsh", TRUE),
  expect(7, "a sea anemone", TRUE),
  expect(7, "sponge", FALSE),
  expect(7, "starfish", FALSE),
  # Tissue layers: numbers must be exact, diplo/triplo never confused
  expect(9, "2", TRUE),
  expect(9, "Two", TRUE),
  expect(9, "diploblastic", TRUE),
  expect(9, "diplobastic", TRUE),
  expect(9, "triploblastic", FALSE),
  expect(9, "3", FALSE),
  expect(17, "triploblastic", TRUE),
  expect(17, "diploblastic", FALSE),
  expect(2, "none", TRUE),
  # Symmetry
  expect(10, "radial", TRUE),
  expect(10, "bilateral", FALSE),
  expect(19, "bilateral", TRUE),
  expect(19, "radial", FALSE),
  expect(45, "pentaradial", TRUE),
  expect(46, "bilateral", TRUE),
  # Body cavities: coelomate vs pseudo vs acoelomate
  expect(23, "pseudocoelom", TRUE),
  expect(23, "coelom", FALSE),
  expect(18, "acoelomate", TRUE),
  expect(18, "pseudocoelomate", FALSE),
  expect(36, "true coelom", TRUE),
  # Phylum tokens and aliases
  expect(56, "molluscs", TRUE),
  expect(56, "Mollusca", TRUE),
  expect(56, "chordates", TRUE),
  expect(56, "nematodes", FALSE),
  expect(56, "platyhelminthes", FALSE),
  expect(57, "flatworms", TRUE),
  expect(57, "Platyhelmenthes", TRUE),
  expect(58, "Nematoda", TRUE),
  expect(58, "Annelida", FALSE),
  expect(61, "echinoderms", TRUE),
  expect(61, "arthropods", FALSE),
  expect(62, "annelids", TRUE),
  expect(62, "chordata", FALSE),
  expect(54, "cnidaria", TRUE),
  expect(54, "porifera", FALSE),
  # Features
  expect(4, "collar cells", TRUE),
  expect(4, "choanocytes", TRUE),
  expect(11, "nematocysts", TRUE),
  expect(29, "radula", TRUE),
  expect(40, "open", TRUE),
  expect(40, "closed", FALSE),
  expect(37, "closed", TRUE),
  expect(37, "open", FALSE),
  expect(48, "endoskeleton", TRUE),
  expect(48, "exoskeleton", FALSE),
  expect(53, "anus", TRUE),
  expect(53, "mouth", FALSE),
  expect(50, "notochord", TRUE),
  expect(50, "dorsal nerve cord", TRUE),
  expect(50, "dorsal hollow nerve cord", TRUE),
  expect(43, "crown of thorns starfish", TRUE),
  expect(9, "they have two layers", FALSE),  # 4 words: too long here
  # Junk
  expect(7, "", FALSE),
  expect(7, "   ", FALSE)
)

cat(sprintf("%d / %d answer checks passed\n", sum(results), length(results)))
