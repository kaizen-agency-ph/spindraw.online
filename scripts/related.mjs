// Hand-picked related pages, for internal linking. Pages sit in topic clusters:
//   games    – the seven playable pages
//   events   – office raffle, Secret Santa, classroom and the party / holiday posts
//   streams  – Facebook, TikTok, YouTube, OBS and the giveaway post
//   compare  – the alternatives pages and the fairness post
// Each page links mostly inside its own cluster, plus a bridge or two to another, so every page
// gets a handful of in-content links in and out. Keys and values are slugs; posts are
// 'blog/<slug>'. The build fails if a slug here doesn't exist, so this can't rot quietly.

export const RELATED = {
  // games: their "More ways" section already links every other game, so these add guides and posts
  'random-name-picker': ['classroom-name-picker', 'blog/pick-a-random-winner-in-excel-google-sheets', 'picker-wheel-alternative'],
  'ball-race-name-picker': ['blog/fun-ways-to-pick-a-winner', 'blog/are-name-picker-games-fair', 'blog/how-to-pick-a-random-winner-for-a-giveaway'],
  'horse-race-name-picker': ['blog/office-christmas-raffle-ideas', 'office-raffle', 'blog/fun-ways-to-pick-a-winner'],
  'battle-royale-name-picker': ['blog/are-name-picker-games-fair', 'tiktok-live-giveaway-wheel', 'blog/fun-ways-to-pick-a-winner'],
  'slot-machine-name-picker': ['classroom-name-picker', 'office-raffle', 'blog/pick-a-random-winner-in-excel-google-sheets'],
  'random-bracket-generator': ['blog/fun-ways-to-pick-a-winner', 'classroom-name-picker', 'blog/are-name-picker-games-fair'],
  'lucky-draw': ['office-raffle', 'blog/new-year-raffle-ideas', 'blog/pick-a-random-winner-in-excel-google-sheets'],
  'football-squares': ['office-raffle', 'blog/fun-ways-to-pick-a-winner', 'blog/are-name-picker-games-fair'],
  'online-bingo': ['blog/new-year-raffle-ideas', 'blog/office-christmas-raffle-ideas', 'classroom-name-picker'],

  // guides
  'office-raffle': ['lucky-draw', 'blog/office-christmas-raffle-ideas', 'blog/pick-a-random-winner-in-excel-google-sheets', 'blog/secret-santa-rules'],
  'secret-santa-name-picker': ['blog/secret-santa-rules', 'blog/office-christmas-raffle-ideas', 'office-raffle', 'random-name-picker'],
  'classroom-name-picker': ['slot-machine-name-picker', 'random-bracket-generator', 'random-name-picker', 'blog/fun-ways-to-pick-a-winner'],
  'facebook-live-raffle': ['blog/how-to-pick-a-random-winner-for-a-giveaway', 'tiktok-live-giveaway-wheel', 'youtube-live-giveaway', 'obs-spin-wheel'],
  'tiktok-live-giveaway-wheel': ['blog/how-to-pick-a-random-winner-for-a-giveaway', 'facebook-live-raffle', 'obs-spin-wheel', 'battle-royale-name-picker'],
  'obs-spin-wheel': ['youtube-live-giveaway', 'tiktok-live-giveaway-wheel', 'facebook-live-raffle', 'battle-royale-name-picker'],
  'youtube-live-giveaway': ['blog/how-to-pick-a-random-winner-for-a-giveaway', 'obs-spin-wheel', 'facebook-live-raffle', 'ball-race-name-picker'],
  'random-name-picker-alternatives': ['wheel-of-names-alternative', 'picker-wheel-alternative', 'blog/are-name-picker-games-fair', 'ball-race-name-picker'],
  'picker-wheel-alternative': ['random-name-picker-alternatives', 'wheel-of-names-alternative', 'random-name-picker', 'blog/are-name-picker-games-fair'],
  'wheel-of-names-alternative': ['random-name-picker-alternatives', 'picker-wheel-alternative', 'random-name-picker', 'blog/are-name-picker-games-fair'],

  // posts: the first three posts fill "Keep reading", the rest of the list goes under "Related guides"
  'blog/pick-a-random-winner-in-excel-google-sheets': ['blog/how-to-pick-a-random-winner-for-a-giveaway', 'blog/are-name-picker-games-fair', 'blog/office-christmas-raffle-ideas', 'random-name-picker', 'slot-machine-name-picker', 'office-raffle'],
  'blog/are-name-picker-games-fair': ['blog/how-to-pick-a-random-winner-for-a-giveaway', 'blog/fun-ways-to-pick-a-winner', 'blog/new-year-raffle-ideas', 'random-name-picker-alternatives', 'picker-wheel-alternative', 'ball-race-name-picker'],
  'blog/new-year-raffle-ideas': ['blog/office-christmas-raffle-ideas', 'blog/secret-santa-rules', 'blog/baby-shower-raffle-ideas', 'lucky-draw', 'online-bingo', 'horse-race-name-picker'],
  'blog/office-christmas-raffle-ideas': ['blog/secret-santa-rules', 'blog/new-year-raffle-ideas', 'blog/baby-shower-raffle-ideas', 'office-raffle', 'secret-santa-name-picker', 'online-bingo'],
  'blog/secret-santa-rules': ['blog/office-christmas-raffle-ideas', 'blog/new-year-raffle-ideas', 'blog/baby-shower-raffle-ideas', 'secret-santa-name-picker', 'office-raffle'],
  'blog/how-to-pick-a-random-winner-for-a-giveaway': ['blog/are-name-picker-games-fair', 'blog/pick-a-random-winner-in-excel-google-sheets', 'blog/fun-ways-to-pick-a-winner', 'facebook-live-raffle', 'tiktok-live-giveaway-wheel', 'youtube-live-giveaway'],
  'blog/fun-ways-to-pick-a-winner': ['blog/are-name-picker-games-fair', 'blog/baby-shower-raffle-ideas', 'blog/how-to-pick-a-random-winner-for-a-giveaway', 'football-squares', 'ball-race-name-picker', 'battle-royale-name-picker', 'online-bingo'],
  'blog/baby-shower-raffle-ideas': ['blog/fun-ways-to-pick-a-winner', 'blog/new-year-raffle-ideas', 'blog/office-christmas-raffle-ideas', 'random-name-picker', 'slot-machine-name-picker', 'online-bingo'],
};
