# Run from the project folder:  source("tests/test_answers.R")
# Checks the answer checker against the deep-sea question bank: it should
# accept right answers (including typos and short phrases of 1-3 words) and reject
# common mix-ups. Add a line here whenever a student finds a bad call.

source("R/answer_check.R")
bank <- load_question_bank("data/questions_deep_sea.csv")

expect <- function(id, answer, should_pass) {
  q <- bank[bank$id == id, ]
  got <- check_answer(answer, q$accepted[[1]], q$rejected[[1]], q$max_words)
  ok <- identical(got, should_pass)
  if (!ok) cat(sprintf("FAIL  #%d %-50.50s '%s' -> %s\n", id, q$prompt, answer, got))
  ok
}

results <- c(
  # Zones must not be confused with each other
  expect(2, "mesopelagic", TRUE),
  expect(2, "twilight zone", TRUE),
  expect(2, "mesopelagc", TRUE),
  expect(2, "bathypelagic", FALSE),
  expect(2, "epipelagic", FALSE),
  expect(3, "abyssopelagic", TRUE),
  expect(3, "mesopelagic", FALSE),
  expect(4, "hadal zone", TRUE),
  expect(4, "abyssopelagic", FALSE),
  # Physical environment
  expect(1, "light", TRUE),
  expect(1, "not enough light", TRUE),
  expect(1, "pressure", FALSE),
  expect(8, "thermohaline circulation", TRUE),
  expect(8, "ocean conveyor belt", TRUE),
  expect(8, "great ocean conveyor belt", TRUE),  # 4-word term allowed
  expect(9, "it depends on salinity", FALSE),  # 4 words: too long here
  expect(8, "upwelling", FALSE),
  expect(9, "salinity", TRUE),
  expect(10, "it sinks", TRUE),
  expect(10, "rises", FALSE),
  expect(11, "oxygen minimum zone", TRUE),
  expect(11, "OMZ", TRUE),
  expect(12, "increases", TRUE),
  expect(12, "decreases", FALSE),
  expect(13, "high pressure", TRUE),
  expect(13, "temperature", FALSE),
  # Mesopelagic concepts
  expect(16, "photophores", TRUE),
  expect(17, "counterillumination", TRUE),
  expect(17, "counter illumination", TRUE),
  expect(17, "countershading", FALSE),
  expect(18, "countershading", TRUE),
  expect(18, "transparency", TRUE),
  expect(20, "blue", TRUE),
  expect(20, "red", FALSE),
  expect(21, "generalists", TRUE),
  expect(21, "they are generalists", TRUE),
  expect(24, "diel vertical migration", TRUE),
  expect(25, "to avoid predators", TRUE),
  expect(25, "hide from predators", TRUE),
  expect(25, "they hide from predators", FALSE),  # 4 words: too long
  expect(28, "it saves energy", TRUE),
  expect(41, "any mate", TRUE),
  expect(41, "self-fertilization", TRUE),
  expect(29, "burglar alarm", TRUE),
  expect(29, "attract mates", TRUE),
  expect(31, "burglar alarm", TRUE),
  expect(31, "counterillumination", FALSE),
  # Deep pelagic
  expect(33, "too far", TRUE),
  expect(33, "too much energy", TRUE),
  expect(34, "expandable stomach", TRUE),
  expect(35, "growth", TRUE),
  expect(36, "larger", TRUE),
  expect(36, "smaller", FALSE),
  expect(38, "finding a mate", TRUE),
  expect(39, "hermaphroditism", TRUE),
  expect(39, "hermaphrodism", TRUE),
  expect(40, "male parasitism", TRUE),
  expect(42, "larger eggs", TRUE),
  expect(42, "smaller eggs", FALSE),
  expect(43, "yolk", TRUE),
  # Benthos
  expect(46, "deposit feeding", TRUE),
  expect(46, "suspension feeding", FALSE),
  expect(47, "suspension feeders", TRUE),
  expect(47, "filter feeding", TRUE),
  expect(47, "deposit feeding", FALSE),
  expect(48, "meiofauna", TRUE),
  expect(49, "high", TRUE),
  expect(49, "low", FALSE),
  expect(49, "not high", FALSE),
  expect(50, "gigantism", TRUE),
  expect(50, "deep sea gigantism", TRUE),
  expect(51, "whale fall", TRUE),
  expect(52, "hagfish", TRUE),
  expect(53, "slow decomposition", TRUE),
  expect(54, "1,000", TRUE),
  expect(54, "1000x", TRUE),
  expect(54, "100", FALSE),
  # Vents and seeps
  expect(55, "chemosynthesis", TRUE),
  expect(55, "chemosynthsis", TRUE),
  expect(55, "photosynthesis", FALSE),
  expect(56, "hydrogen sulfide", TRUE),
  expect(56, "H2S", TRUE),
  expect(56, "methane", FALSE),
  expect(57, "high", TRUE),
  expect(57, "low", FALSE),
  expect(58, "2\u00b0C", TRUE),
  expect(58, "20", FALSE),
  expect(59, "zonation", TRUE),
  expect(60, "symbiotic bacteria", TRUE),
  expect(61, "CO2", TRUE),
  expect(63, "archaea", TRUE),
  expect(64, "azoic theory", TRUE),
  expect(65, "methane", TRUE),
  expect(65, "hydrogen sulfide", FALSE),
  expect(66, "they are cold", TRUE),
  expect(66, "no plate boundary", TRUE),
  expect(67, "mussels", TRUE),
  # Junk
  expect(55, "", FALSE),
  expect(55, "idk", FALSE)
)

cat(sprintf("%d / %d answer checks passed\n", sum(results), length(results)))
