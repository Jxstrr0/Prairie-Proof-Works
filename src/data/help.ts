// The words for the help screen: the first-run tour, a few short
// lessons, and the glossary. Plain text only. Keep it short: a phone
// screen or two each.
//
// Sport and engineering only: no real gunsmithing, loads or measurements
// (a test in tests/data.test.ts checks the banned words here too).

import type { TabId } from '../ui/tabs';
import { SECOND_SHOOTER } from './matches';

export interface TourStep {
  /** The screen the tour shows behind this step. */
  tab: TabId;
  title: string;
  text: string;
}

export const TOUR: readonly TourStep[] = [
  {
    tab: 'shop',
    title: 'Welcome to the shop',
    text: 'You build sport rifles in a one-bay garage out past the grid roads. Build one, break it on the range, tune it, then hand it to your shooter for a season of matches. Paper and steel targets only.',
  },
  {
    tab: 'build',
    title: 'Build',
    text: 'Pick an action layout and a bore class, then a part for each slot. The meters show the stats, the weight and what the new parts cost. Parts you own are free to fit again.',
  },
  {
    tab: 'range',
    title: 'The range',
    text: 'Three tests: a grouping test on paper, a heat string to see when the zero walks, and the proof bench, fired remotely from behind the wall. Matches need the house proof stamp. Each test takes shop time.',
  },
  {
    tab: 'calendar',
    title: 'The Grid Road Series',
    text: 'Hire a shooter, then enter the dated matches from April to October, plus a winter biathlon. On match day you make the calls: steady on, wait for a lull, rest the barrel or push the pace. Medals pay a purse.',
  },
  {
    tab: 'standings',
    title: 'The points race',
    text: 'Four other shops shoot every match. Points by place, and the most points at season’s end is Builder of the Year. Spend your purses on workshop upgrades (Shop) to keep up. The game saves itself as you go.',
  },
];

export interface Lesson {
  id: string;
  title: string;
  paragraphs: readonly string[];
}

export const LESSONS: readonly Lesson[] = [
  {
    id: 'first-rifle',
    title: 'Your first rifle',
    paragraphs: [
      'The break-open single-shot is free on day one, but it won’t win much. Look at the first match on the Calendar and build for it: a bolt action in Mid bore is a good start for most summer matches.',
      'Keep an eye on the weight limit for the bore class, and on the bank. Buying the parts is a one-off: after that, they’re yours to fit to any build.',
    ],
  },
  {
    id: 'reading-a-group',
    title: 'Reading a group',
    paragraphs: [
      'The group is the spread of your shots: the distance between the two holes furthest apart. Smaller is better. Ten shots tell you more than five.',
      'Accuracy shrinks the group most. Stiffness keeps it tight as the barrel warms. The report card names the part most likely to help.',
    ],
  },
  {
    id: 'heat',
    title: 'Heat and the zero',
    paragraphs: [
      'Every shot warms the barrel. Past a point the zero starts to walk: shots drift away from where the rifle was aimed. Keep going and the action can jam.',
      'Cooling lets the heat out between shots, and a heavier barrel takes longer to warm up. The heat string shows where your rifle walks, so you know how hard to push it on match day.',
    ],
  },
  {
    id: 'proof',
    title: 'Proof loads and the stamp',
    paragraphs: [
      'The proof bench fires one shot at a raised load, from behind the wall. Hold at ×1.25 or more and the rifle earns the house proof stamp. Every match asks for it.',
      'Push the load higher for a better grade, but a barrel that lets go is scrap and must be bought again. Toughness is what holds. Change any part and the rifle needs proving again.',
    ],
  },
  {
    id: 'calls',
    title: 'Making the calls',
    paragraphs: [
      'Before each stage you see the wind. Steady on is the safe call. Waiting for a lull cuts the wind but rushes the shots, so the barrel heats faster, and the wind only drops twice a match: save your lulls for the windy stages. Resting the barrel cools it, but you only get a couple of rests a match.',
      'On timed stages you can push the pace: quicker shots, shakier hold. It pays for a fast, steady shooter on big plates, and costs misses on small ones. Each shooter is best at one kind of match, so hire the one who suits the season ahead. Later you can hire a second shooter and send the right one to each match.',
    ],
  },
  {
    id: 'growth',
    title: 'Shooters grow',
    paragraphs: [
      'Every match a shooter shoots for you counts towards a star at that kind of match, up to five. Each star steadies their hold and their wind reading a little. Open “Your shooters” on the Calendar to see them.',
      'Shooters also pick up traits from what happens on the line: waiting out lulls, shooting in strong wind, clearing jams, winning medals, seasons with the shop. Each shooter has a signature trait they learn in half the time. The rival shooters grow a little each season too.',
    ],
  },
  {
    id: 'money',
    title: 'Money and shop time',
    paragraphs: [
      'Between matches you get a few shop days, about one per week of the gap. Every range test uses some of it, and time you don’t use is gone on match day.',
      'Money comes from purses (gold pays the full purse, silver and bronze a share) and from your sponsor, signed on the Shop screen. It goes on parts, range fees, entry fees and workshop upgrades. Skipping a match is free and scores no points, but the shop takes repair jobs at the counter instead, so an empty bank is never the end.',
    ],
  },
  {
    id: 'orders',
    title: 'Custom orders',
    paragraphs: [
      'Customers come to the counter with a brief: a bore, sometimes a layout or a weight, a grade to reach on the range, and always the house proof. They’re on the Shop screen, and new ones come in after each match.',
      'Take one at a time. Its rifle goes on the order bench, so your match rifle stays put: switch benches at the top of the Build and Range screens. A test only counts for the exact rifle you tested, and grouping counts on the paper lane.',
      'Hand it over on the Shop screen once every line says Done. The rifle leaves with its parts (the plain starter parts stay), so your profit is the pay less what those parts cost. Hand it over before its match is shot, or the customer goes elsewhere.',
      'Beat a brief’s grade and the customer pays a bonus. Every order handed over builds the shop’s reputation (stars on the Shop screen); a late or dropped one costs some. More stars bring bigger briefs, a third customer at the counter, and the two clubs: the Windrow Long Range Team and the Rail Spur Cowboy Club.',
    ],
  },
  {
    id: 'parts-line',
    title: 'Your own parts line',
    paragraphs: [
      'The machine shop can make barrels and stocks to your own design (Shop screen, Your parts line). Pick a material, then set the sliders: a heavy barrel is stiffer and cools better but handles slower; a long one is more accurate; hand-lapping buys accuracy with money. Stocks trade heft for handling, and fitting one to the shooter costs money but helps both.',
      'Name it and make a prototype: the first copy, plus tooling and four hours of shop time. It then shows in the part lists on the Build screen like any other part, and more copies can be bought at its price. A design never changes once made; a better idea is a new design.',
      'Every range test and match with a rifle carrying your design goes on its record. A design is Proven once it has held a house proof, grouped B or better (or run a heat string at B or better), and shot a match. The book holds six; retire one you’re done with to make room (fit something else first if a rifle still uses it).',
      'A proven design can be sold to the rival shops. A shop only signs if your design suits its rifles; it pays a fee up front, then a royalty every match it fields your part, to the end of the season. Up to four licences at once. The catch: your part makes their rifle better, so they’re harder to beat in the points race.',
    ],
  },
  {
    id: 'workshop',
    title: 'Growing the workshop',
    paragraphs: [
      'Each workshop level unlocks parts and makes a test quicker, cheaper or new: the heat chamber, your own proof bench, a cold lane at −30 for the biathlon, a windy lane on the long-range lease, and finally a machine shop that makes your own barrels.',
      'The rival shops grow through the season too, so an upgrade or two by midsummer keeps you in the race.',
    ],
  },
];

export interface GlossaryEntry {
  term: string;
  meaning: string;
}

export const GLOSSARY: readonly GlossaryEntry[] = [
  { term: 'Action layout', meaning: 'How the rifle is put together and loaded: break-open, bolt, lever, pump and so on. It sets the base stats and how quickly the next shot is ready.' },
  { term: 'Barrel life', meaning: 'Every shot wears the barrel a little: bigger bores, hot heat strings and proof loads wear it faster. Fresh, it shoots to its stats; past half its life it starts losing accuracy; shot out, it has lost a lot. Heavy and stainless barrels last longest. The Build screen shows how much is left.' },
  { term: 'Bedding', meaning: 'How the action sits in the stock. Good bedding helps accuracy and stiffness.' },
  { term: 'Bore class', meaning: 'Small bore, Mid bore or Long range. It sets the weight limit, heat per shot, wind drift and kick. Game classes, not real sizes.' },
  { term: 'Builder of the Year', meaning: 'The shop with the most points at the end of the season.' },
  { term: 'Championship', meaning: 'The Hoarfrost Championship, in February at the Snowfence Nordic Centre, closes the season. Only the top three shops in the points race are invited. Five stages, one of each kind, all in the cold. No points, just trophies: the Hoarfrost Cup for the winner, a Finalist’s Plate for the rest of the podium, and the Cold Barrel Award for a clean ski-and-shoot stage.' },
  { term: 'Custom order', meaning: 'A customer’s brief for a rifle of their own (Shop screen). Build it on the order bench, meet the brief on the range, and hand it over for the pay. Its parts leave with it.' },
  { term: 'Cease fire', meaning: 'The range officer’s call to stop shooting. Everyone unloads and steps back.' },
  { term: 'Cooling', meaning: 'How quickly the barrel sheds heat between shots.' },
  { term: 'Entry fee', meaning: 'What it costs to enter a match. Skipping is free, and repair jobs pay a little instead.' },
  { term: 'Group', meaning: 'The spread of a string of shots on paper, measured between the two holes furthest apart.' },
  { term: 'Handling', meaning: 'How easy the rifle is to hold and shoot quickly. Matters most standing and on timed stages.' },
  { term: 'Heat string', meaning: 'Shot after shot until the zero walks or the action jams.' },
  { term: 'House proof stamp', meaning: 'Earned by holding a proof load of ×1.25 or more. Every match asks for it.' },
  { term: 'Jam', meaning: 'The action stops working when it gets too hot. Clear it and let it cool.' },
  { term: 'Lull', meaning: 'A drop in the wind. Waiting for one means less wind but quicker, hotter shooting. Two a match.' },
  { term: 'Logbook', meaning: 'Every match rifle keeps one, from its first match: matches and medals, trophies, proof stamps, bursts, re-barrels and rounds fired. A rifle is its action and bore, so new parts don’t start a new book. Read it, rename the rifle, or hang it on the wall, from the Build screen.' },
  { term: 'Licence', meaning: 'A rival shop’s right to use one of your proven designs for the rest of the season. It pays a fee to sign and a royalty each match it fields your part.' },
  { term: 'Prototype', meaning: 'The first copy of your own design, made in the machine shop. It costs the part’s price plus tooling and four hours of shop time.' },
  { term: 'Proof load', meaning: 'A deliberately strong shot fired remotely from behind the wall, to test the rifle holds. Shown as ×1.00 to ×1.60.' },
  { term: 'Purse', meaning: 'Prize money. Gold takes the full purse; silver and bronze take a share.' },
  { term: 'Range officer', meaning: 'Runs the line and makes the safety calls. At the proof bench, that’s Marg Halvorsen.' },
  { term: 'Re-barrel', meaning: 'Fitting a fresh copy of a worn barrel, on the Build screen. It costs part of the barrel’s price and a little shop time, less with the machine shop. Customers want a fresh barrel on their orders.' },
  { term: 'Reputation', meaning: 'Your shop’s name with customers, up to five stars (Shop screen, Custom orders). Handing over orders builds it, beating the brief builds it faster, and a late or dropped order costs some. More stars bring bigger orders and the clubs.' },
  { term: 'Second shooter', meaning: `A second shooter joins from season ${SECOND_SHOOTER.fromSeason}, or sooner after ${SECOND_SHOOTER.medals} medals in a season, for a one-off signing fee. With two, you pick who goes on the line for each match on the Calendar.` },
  { term: 'Skill stars', meaning: 'A shooter’s level at one kind of match, up to five stars. They come from shooting that kind of match for you, and each one steadies the hold and the wind reading.' },
  { term: 'Shop time', meaning: 'Working hours before the next match. Range tests use it up.' },
  { term: 'Sponsor', meaning: 'A local business that pays a little for every match you enter, and more for a medal. One at a time, signed on the Shop screen to the end of the season. The bigger names want medals first.' },
  { term: 'Stiffness', meaning: 'How little the rifle flexes. Keeps groups tight as it heats and fights the zero walking.' },
  { term: 'Trait', meaning: 'A knack a shooter picks up from what happens on the line, like Reads the wind or Jam drill. Each helps in one kind of moment. Their signature trait comes in half the time.' },
  { term: 'Toughness', meaning: 'How much the barrel and action can take. It decides what proof load the rifle holds.' },
  { term: 'The wall', meaning: 'Where retired rifles hang, on the Standings screen, each with its logbook and medals. Its parts go back on your shelf for the next rifle.' },
  { term: 'Weather', meaning: 'How well the rifle copes with cold and wet. Matters at the winter biathlon.' },
  { term: 'Workshop level', meaning: 'Your shop’s size, from the garage bay to the machine shop. Each level unlocks parts and better testing.' },
  { term: 'X ring', meaning: 'The smallest ring in the middle of the target. X count breaks ties on paper.' },
  { term: 'Zero', meaning: 'Where the rifle’s shots land when it’s cold. When the zero walks, shots drift away from it.' },
];
