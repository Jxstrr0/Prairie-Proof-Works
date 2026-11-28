// The words between matches: rival builders talking in the pits, and
// your shooters' story beats as they grow with the shop. Plain text,
// sport only (tests/data.test.ts checks these with the other words).
//
// Every name here is already on docs/NAMES.md. A new person goes on that
// list first, for Kelbo's OK.
//
// sim/story.ts picks which line is said, from a seeded stream, so the
// same match always gets the same line.

/** When a rival builder says something. */
export type BanterMoment =
  /** They finished ahead of you. */
  | 'beatYou'
  /** You finished ahead of them. */
  | 'lostToYou'
  /** They won a match you sat out. */
  | 'wonIt'
  /** They're Builder of the Year. */
  | 'wonSeason'
  /** You're Builder of the Year. */
  | 'youWonSeason';

/** Each rival builder's lines, by rival id (data/rivals.ts). Two or more per moment. */
export const BANTER: Readonly<Record<string, Readonly<Record<BanterMoment, readonly string[]>>>> = {
  // Ingrid Gustafson, Fieldstone Rifleworks: the old master. Dry, sure, a little proud.
  gustafson: {
    beatYou: [
      'A stiff rifle forgives a lot. Yours will learn.',
      'Weight in the right places. That’s all it was today.',
      'Thirty years at the bench. Give it time.',
    ],
    lostToYou: [
      'Hm. Somebody’s been doing their homework.',
      'Good group. Don’t let it go to your head, it goes to your trigger.',
      'I’ll be looking at your bedding when you’re not around.',
    ],
    wonIt: ['Nice of you to leave us the line today.', 'Quiet day without your shop. Too quiet.'],
    wonSeason: ['Same plaque, same wall. Come take it off me.', 'The old way still works. Mostly.'],
    youWonSeason: ['Well built, all year. I mean that.', 'Enjoy the plaque. I want it back.'],
  },
  // Lyle Trask, Baling Wire Rifle Co.: cheap and cheerful, runs everything hot.
  fencepost: {
    beatYou: [
      'Half your budget and twice the fun! Ha!',
      'Told you. Light and hot, every time.',
      'Bought my stock off a guy at the swap meet. Still beat you.',
    ],
    lostToYou: [
      'My barrel’s still smoking. Guess that’s the problem.',
      'Next time I’m letting it cool. Maybe.',
      'You spent how much on a trigger? Fine. It worked.',
    ],
    wonIt: ['Where were you? Never mind, I took the purse.', 'Didn’t see your truck today. Didn’t mind either.'],
    wonSeason: ['Builder of the Year, on a shoestring. Put that on the poster!', 'Cheap and cheerful, all the way to the plaque.'],
    youWonSeason: ['Fair’s fair. Buy you a coffee off the truck?', 'All right, you earned it. I’m still not buying a heat chamber.'],
  },
  // Corinne Lalonde, Brass Rail Match Rifles: the money shop. Polished, a bit flashy.
  hailstone: {
    beatYou: [
      'You get what you pay for, darling.',
      'Matching case, matching groups. Presentation matters.',
      'Our new scope came in this week. Can you tell?',
    ],
    lostToYou: [
      'Lovely shooting. Who does your finish?',
      'Hm. I’ll have a word with the shop about that trigger.',
      'Don’t get used to that view of my back.',
    ],
    wonIt: ['We missed you today. Well, the scoreboard didn’t.', 'Another purse for the polishing fund.'],
    wonSeason: ['Builder of the Year looks good on brass.', 'Pie at the Gravy Boat, on us. Well, on the plaque.'],
    youWonSeason: ['Well done. Truly. We’re buying better parts.', 'Congratulations. Enjoy it before next season.'],
  },
  // Bo Nakamura, Breaker Bar Custom: the young upstart. Wild ideas, wins or breaks.
  quarterline: {
    beatYou: [
      'Tried a thing. The thing worked!',
      'Nobody told me you can’t do that, so I did it.',
      'Three new ideas this week. One of them was great.',
    ],
    lostToYou: [
      'Okay, that idea did not work. Back to the bench.',
      'Marg says I can’t bring that rifle back. Fair.',
      'I’m learning. Loudly, but learning.',
    ],
    wonIt: ['You missed the best match of my life!', 'Won it with a rifle I built last night. Don’t tell Marg.'],
    wonSeason: ['Builder of the Year? Me? Somebody check the math.', 'Wild ideas, one plaque. Worth it.'],
    youWonSeason: ['Teach me your ways. Or don’t, I’ll figure it out.', 'Next year it’s mine. I’ve got a plan. Sort of.'],
  },
};

/** A shooter's story beat: a moment in their time with the shop. */
export type BeatId = 'first' | 'firstMedal' | 'topLevel' | 'veteran';

/** What each of your shooters says at their story beats. `{type}` is the kind of match, in lower case. */
export const BEATS: Readonly<Record<string, Readonly<Record<BeatId, string>>>> = {
  jo: {
    first: 'New shop, new rifle. I’ll take my time with it.',
    firstMedal: 'One shot at a time. That’s all it ever is.',
    topLevel: 'I don’t hurry at {type}. I don’t need to any more.',
    veteran: 'Third season. This bench feels like home now.',
  },
  dev: {
    first: 'Let’s see how fast this thing can go!',
    firstMedal: 'Medal! I told you the barrel was fine. Mostly.',
    topLevel: 'Nobody’s quicker at {type}. Nobody.',
    veteran: 'Three seasons, and I finally let the barrel cool. Sometimes.',
  },
  annika: {
    first: 'It’s warm out. I’ll manage.',
    firstMedal: 'A medal. Now, when’s the next snow?',
    topLevel: 'My legs know {type} now, and so do my hands.',
    veteran: 'Three seasons out past the grid roads. Still my favourite cold.',
  },
  ray: {
    first: 'Grass is leaning left. Good sign.',
    firstMedal: 'The wind told me where to hold. I just listened.',
    topLevel: 'I can read {type} like the back of my hand now.',
    veteran: 'Three seasons. I know every gust on every range by name.',
  },
  hank: {
    first: 'Did I ever tell you about my first match? Long story.',
    firstMedal: 'Back in my day, a medal came with a pie. This’ll do.',
    topLevel: 'Been shooting {type} since before you were born. Feels like it, anyway.',
    veteran: 'Three seasons with this shop. That’s three more stories.',
  },
  priya: {
    first: 'One, two, three... I count everything. Even new shops.',
    firstMedal: 'Counted every plate. Counted the medal too. One.',
    topLevel: 'At {type} I don’t even have to count out loud any more. I still do.',
    veteran: 'Three seasons. I’ve counted every match. Want the number?',
  },
};
