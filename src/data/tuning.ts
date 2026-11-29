// Tuning numbers for the range sim (shot groups and barrel heat). Change
// these to make the game easier or harder; the tests in tests/sim.test.ts
// check that the model still behaves sensibly.
//
// Units are game units: shot positions are millimetres on the target card
// at the paper lane; heat is "heat points", 0 being a cold barrel.

export const TUNING = {
  /** Handling lost per point of bore kick (kick runs 0 to 1). */
  kickHandling: 10,

  group: {
    /** Shot spread (one standard deviation, mm) at accuracy 0. */
    spreadWorst: 22,
    /** Shot spread (mm) at accuracy 100. */
    spreadBest: 1.4,
    /** Bends the accuracy curve: above 1 makes the top end harder to reach. */
    curve: 1.4,
    /** A floppy rifle (stiffness 0) spreads this much more than a stiff one (×). */
    floppyExtra: 0.35,
    /** Each heat point over the walk start widens the spread by this share. */
    heatSpreadPerPoint: 0.012,
    /** Sideways push per km/h of wind (mm), for a mid bore. */
    windMmPerKmh: 1.1,
  },

  /** The extra grouping-test lanes the workshop unlocks. */
  lanes: {
    /** The cold chamber at −30: spread grows by up to this share, less with a high weather stat (as on match day). */
    coldSpread: 0.6,
    /** The long-range lease: wind across the lane (km/h) and how gusty it is (0 to 1). */
    windKmh: 20,
    gust: 0.4,
  },

  heat: {
    /** Heat added by one shot from a mid bore (bores scale it by heatPerShot). */
    perShot: 10,
    /** A heavy, cool-running rifle (cooling 100) takes this share of that heat per shot; cooling 0 takes the first. */
    perShotWorst: 1.3,
    perShotBest: 0.55,
    /** Seconds for the heat to halve, for cooling 0 and cooling 100. */
    halfLifeWorstS: 150,
    halfLifeBestS: 40,
    /** Heat where the zero starts to walk, for the worst and best rifle. */
    walkStartWorst: 15,
    walkStartBest: 90,
    /** How far the zero walks (mm) per heat point past the walk start, for a floppy rifle. */
    walkMmPerPoint: 0.3,
    /** How much stiffness (at 100) cuts the walk. */
    stiffWalkCut: 0.65,
    /** Heat where the action jams, for the weakest and toughest rifle. */
    jamWorst: 70,
    jamBest: 190,
    /** Fast-cycling actions (cycle 100) jam this share sooner. */
    fastCycleJamCut: 0.3,
  },

  /** The paper target card at the 50 m lane. */
  card: {
    /** Width of each scoring ring (mm). Ten rings, so the card is 160 mm across. */
    ringMm: 8,
    /** Radius of the X ring inside the 10 (mm), the tie-breaker. */
    xRingMm: 3,
    /** Hole size (mm across) for each bore class. */
    holeMm: { small: 4.5, mid: 6, long: 7.5 },
  },

  /** The grouping test's report card. */
  report: {
    /** Group sizes (mm) for grades A, B, C and D on a 5-shot group. Wider is an F. */
    gradeMm: [12, 22, 36, 66],
    /** A 10-shot group gets this much more room for each grade. */
    tenShotScale: 1.25,
    /** A zero walk past this (mm) gets a note on the card. */
    walkNoteMm: 1.5,
    /** A stat under this gets called out as the weak spot. */
    lowStat: 45,
    /** Seconds between shots in the grouping test: slow, careful fire. */
    groupingSecondsBetween: 30,
  },

  /** The heat string: shots in a row until the zero walks off or it jams. */
  heatString: {
    /** The most shots in one string. */
    maxShots: 40,
    /** The range officer calls the string when a shot's zero has walked this far (mm). */
    walkLimitMm: 3,
    /** Paces to pick from, and the shots held for grades A, B, C and D at each. */
    paces: [
      { id: 'rapid', name: 'Rapid', seconds: 3, gradeShots: [14, 10, 7, 5] },
      { id: 'steady', name: 'Steady', seconds: 10, gradeShots: [30, 18, 10, 6] },
      { id: 'slow', name: 'Slow', seconds: 16, gradeShots: [40, 26, 14, 8] },
    ],
  },

  /** The proof bench. Loads are shares of a normal shot (×1.25 = 25% over). */
  proof: {
    minLoad: 1,
    maxLoad: 1.6,
    step: 0.05,
    /** The load a rifle must hold for the house proof stamp. */
    houseStandard: 1.25,
    /** Strength at toughness 0 and 100 (stiffness counts a little too). */
    strengthWorst: 0.75,
    strengthBest: 1.6,
    stiffShare: 0.2,
    /** Each build's metal is up to this share stronger or weaker, fixed per build. */
    metalSpread: 0.04,
    /** Heaviest load held for grades A, B and C (C is the house standard). Under it is a D; a burst is an F. */
    gradeLoads: [1.45, 1.35, 1.25],
  },

  /**
   * Match day. Shots are worked out as if on a 50 m card (targets further
   * out are bigger, so a 50 m-sized miss is a miss at any distance), then
   * the shooter's own wobble and the wind are added.
   */
  match: {
    /** The shooter's hold wobble (mm on a 50 m card, one standard deviation) for each position. */
    wobbleMm: { bench: 1.2, prone: 2.4, standing: 16 },
    /** Shooter skill, 0 to 1: everyone's base, and in the match type they're best at. */
    skillBase: 0.55,
    skillBest: 0.85,
    /** Wobble is cut by this share of the skill. */
    skillCut: 0.6,
    /** Prone and standing wobble grow this much with poor handling. */
    handlingWobble: 0.8,
    /** Standing straight after skiing: the heart is pounding. */
    heartStanding: 1.3,
    /** Each stage's wind is the match's typical wind times something in this range. */
    windRange: [0.5, 1.5],
    /** How much each 100 m of distance multiplies the wind's push. */
    windPer100m: 0.5,
    /** Shooters hold off for the average wind; this share of it they misjudge (cut by skill). */
    windReadError: 0.5,
    /** Seconds between stages, when the barrel cools a little. */
    resetS: 90,
    restsPerMatch: 2,
    /** The wind only drops so often: this many lulls a match, so save them for the windy stages. */
    lullsPerMatch: 2,
    /** Holding for a lull leaves this share of the wind, and the shots come this much closer together. */
    lullWind: 0.35,
    lullPace: 0.25,
    /**
     * Pushing the pace: splits shrink to this share, wobble grows by this much.
     * Balanced so pushing pays for a fast, steady shooter on big plates and
     * costs misses on small ones (it used to win every time, 1.14).
     */
    pushSplit: 0.75,
    pushWobble: 1.55,
    /** Split time multipliers: slow to fast cycling, poor to good handling. */
    cycleSplit: [1.3, 0.75],
    handlingSplit: [1.15, 0.9],
    /** Seconds lost clearing a jam in a timed match. */
    jamClearS: 15,
    /** In the cold, spread grows by up to this share for a rifle with no weather proofing. */
    coldSpread: 0.6,
    /** Ski time grows by this share for each kg over the light rifle weight. */
    skiPerKg: 0.04,
    skiLightKg: 4,
  },
} as const;
