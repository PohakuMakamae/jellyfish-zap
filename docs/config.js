// Jellyfish Zap: class settings shared by the online and RStudio versions.
window.JZ_CONFIG = {
  // The web app URL from your Google Apps Script deployment (see the README,
  // "Class ranking"). Leave it empty and the ranking only shows scores played
  // on the same device.
  scoreboardUrl: "https://script.google.com/macros/s/AKfycbyhYVJg-Dy_YV2x_bM2j0nDEc93iYMpwOKjZVtTKV0yHL3VX2Dp7_ON7g5itcolHTug/exec",

  // Shown on the ranking. Scores are ranked separately for each bank name,
  // so change this when you switch question banks.
  bankName: "Animal diversity",

  // Final score = correct answers x pointsPerCorrect + lives left x pointsPerLife.
  // If you change these, change the same two numbers in scoreboard/Code.gs.
  pointsPerCorrect: 100,
  pointsPerLife: 50,

  // How often the ranking page checks for new scores (seconds).
  refreshSeconds: 10,

  // Sound. Each player can switch music and sound effects on or off with
  // the buttons in the corner; these are the settings before they choose.
  musicOnByDefault: false,
  sfxOnByDefault: true,
  volume: 0.5            // 0 (silent) to 1 (full)
};
