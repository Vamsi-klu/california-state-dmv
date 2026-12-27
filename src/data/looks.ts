import type { RoadSignId, ShapeId } from './types'

/** What each sign looks like. Never what it means, because that is often the question. */
export const ROAD_LOOK: Record<RoadSignId, string> = {
  hill: 'Yellow diamond with a truck on a slope', 'lane-ends': 'Yellow diamond where the right line bends inward', slippery: 'Yellow diamond with a car and wavy tracks',
  divided: 'Yellow diamond with two arrows and a block between them at the top', 'divided-ends': 'Yellow diamond with two arrows and a block between them at the bottom',
  'two-way': 'Yellow diamond with one arrow up and one arrow down', merge: 'Yellow diamond with a side line joining an arrow', 'cross-road': 'Yellow diamond with a plus shape',
  'side-road': 'Yellow diamond with a line coming in from the right', 'sharp-turn': 'Yellow diamond with an arrow that turns at a square corner', curve: 'Yellow diamond with an arrow that bends right',
  'double-curve': 'Yellow diamond with an arrow that bends one way and then back', winding: 'Yellow diamond with an arrow that snakes back and forth', 'big-arrow': 'Yellow rectangle with one large arrow',
  dip: 'Yellow diamond with the word DIP', 'stop-ahead': 'Yellow diamond with a small red octagon under an arrow', 'yield-ahead': 'Yellow diamond with a small red and white triangle under an arrow',
  'signal-ahead': 'Yellow diamond with a red, a yellow and a green circle', pedestrian: 'Yellow diamond with a person walking', school: 'Five-sided sign with two children walking',
  roundabout: 'Yellow diamond with three arrows in a circle', railroad: 'Round yellow sign with an X and two letter Rs', workers: 'Orange diamond with a person digging',
  'slow-vehicle': 'Orange triangle with red edges', stop: 'Red eight-sided sign that says STOP', yield: 'Red and white triangle that says YIELD', 'do-not-enter': 'Red circle with a white bar',
  'wrong-way': 'Red rectangle that says WRONG WAY', 'no-right': 'Right arrow behind a red circle and line', 'no-left': 'Left arrow behind a red circle and line', 'no-u-turn': 'U-shaped arrow behind a red circle and line',
  'no-turn-on-red': 'White sign that says NO TURN ON RED', 'do-not-pass': 'White sign that says DO NOT PASS', 'one-way': 'Black and white arrow to the right that says ONE WAY',
  'left-only': 'White sign with a left arrow and the word ONLY beside another arrow', 'straight-or-left': 'White sign with one arrow that points up and left', 'u-turn-only': 'White sign with a U-shaped arrow and the word ONLY',
  'left-yield-green': 'White sign that says LEFT TURN YIELD ON GREEN', 'speed-limit': 'White sign that says SPEED LIMIT 50', 'center-lane': 'White sign with two curved arrows and the words CENTER LANE ONLY',
  hov: 'Black and white sign with a white diamond that says HOV 2+ ONLY, 24 HOURS', disabled: 'Blue sign with a white wheelchair symbol', 'no-parking': 'Letter P behind a red circle and line', 'no-parking-hours': 'Sign that says NO PARKING 8:30 AM TO 5:30 PM',
  hospital: 'Blue sign with a white H', phone: 'Blue sign with a telephone', county: 'Blue five-sided shield with yellow letters', 'exit-only': 'Yellow panel with a down arrow and the words EXIT ONLY', guide: 'Green sign with white place names',
}
export const SHAPE_LOOK: Record<ShapeId, string> = {
  octagon: 'Eight sides', triangle: 'Triangle pointing down', diamond: 'Diamond', pennant: 'Triangle on its side', pentagon: 'Five sides, pointed at the top', circle: 'Circle', rectangle: 'Tall rectangle',
}
