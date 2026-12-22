import { dial, illegal, legal, mc, order, rule, scene, sign, signal, tap } from './author'
import type { Scene } from './types'

const T = 'yield' as const
const YOU = '#ffc72c'
const RED = '#d8412f'
const BLUE = '#2f7dd1'

const tieRight: Scene = {
  k: 'cross', shape: 'four', control: 'stop', order: ['red', 'you'],
  cars: [
    { id: 'you', from: 'S', to: 'N', color: YOU, label: 'You', you: true },
    { id: 'red', from: 'E', to: 'W', color: RED, label: 'Red' },
  ],
}
const tieLeft: Scene = {
  k: 'cross', shape: 'four', control: 'none', order: ['you', 'blue'],
  cars: [
    { id: 'you', from: 'S', to: 'N', color: YOU, label: 'You', you: true },
    { id: 'blue', from: 'W', to: 'E', color: BLUE, label: 'Blue' },
  ],
}
const arrived: Scene = {
  k: 'cross', shape: 'four', control: 'stop', order: ['blue', 'you', 'red'],
  cars: [
    { id: 'you', from: 'S', to: 'N', color: YOU, label: 'You', you: true },
    { id: 'blue', from: 'W', to: 'E', color: BLUE, label: 'Blue, first' },
    { id: 'red', from: 'E', to: 'W', color: RED, label: 'Red, last' },
  ],
}
const tee: Scene = {
  k: 'cross', shape: 'tee', control: 'none', order: ['red', 'you'],
  cars: [
    { id: 'you', from: 'S', to: 'E', color: YOU, label: 'You', you: true },
    { id: 'red', from: 'W', to: 'E', color: RED, label: 'Red' },
  ],
}
const leftTurn: Scene = {
  k: 'cross', shape: 'four', control: 'none', order: ['blue', 'you'],
  cars: [
    { id: 'you', from: 'S', to: 'W', color: YOU, label: 'You turn left', you: true },
    { id: 'blue', from: 'N', to: 'S', color: BLUE, label: 'Blue, straight' },
  ],
}
const walker: Scene = {
  k: 'cross', shape: 'four', control: 'none', ped: true, order: ['ped', 'you'],
  cars: [{ id: 'you', from: 'S', to: 'E', color: YOU, label: 'You turn right', you: true }],
}

export const yielding = [
  rule('y-fourway', T, 39, 'Four-way stops',
    [
      '**First to arrive** goes first',
      'Same time? The one on your **right** goes first',
      'That can be a vehicle, a bicyclist or a pedestrian',
    ],
    'First come, first served. Tie? Right is right.',
    [
      tap('You both stop at the same time. Tap who goes first.', tieRight, 'red', { why: 'It is a tie, and red is on your right. Red goes first.' }),
      tap('No signs, and you both arrive together. Tap who goes first.', tieLeft, 'you', { why: 'Blue is on your left, so you are on their right. You go first.' }),
      tap('A four-way stop. Blue got here first. Tap who goes first.', arrived, 'blue', { why: 'Arriving first beats being on the right.' }),
      mc('Two cars reach a four-way stop at the same time. Who goes first?', 'The car on the right', 'The car on the left', 'The bigger vehicle'),
    ], scene(tieRight)),
  rule('y-tee', T, 39, 'T intersections',
    [
      'This is for T intersections **without signs**',
      'Traffic on the **through road** has the right-of-way',
    ],
    'The top of the T goes first.',
    [
      tap('No signs at this T intersection. Tap who goes first.', tee, 'red'),
      mc('At a T intersection with no signs, who has the right-of-way?', 'Traffic going straight on the through road', 'Traffic on the road that ends', 'Whoever is turning'),
    ], scene(tee)),
  rule('y-left', T, 39, 'Turning left across traffic',
    [
      'Give way to **pedestrians**',
      'Give way to any approaching vehicle close enough to be dangerous',
      'Oncoming car signaling right? Wait until it **actually starts to turn**',
    ],
    'Left turn waits. A blinker is a rumor, a turn is a fact.',
    [
      tap('You want to turn left. Tap who goes first.', leftTurn, 'blue'),
      mc('You are turning left. An oncoming car has its right signal on. What do you do?', 'Wait until it actually starts turning', 'Go now, it is about to turn', 'Flash your lights and go'),
      mc('You are turning left on a solid green light. Who must you yield to?', 'Oncoming traffic close enough to be dangerous', 'Nobody, green means go', 'Only large trucks'),
    ], scene(leftTurn)),
  rule('y-ped', T, 41, 'Pedestrians and crosswalks',
    [
      'Pedestrians have the right-of-way in **marked and unmarked** crosswalks',
      '**Never pass** a vehicle that is stopped at a crosswalk',
      'You may not see who is crossing',
    ],
    'A stopped car is hiding somebody.',
    [
      tap('You are turning right. Tap who goes first.', walker, 'ped'),
      mc('In which crosswalks do pedestrians have the right-of-way?', 'Marked and unmarked crosswalks', 'Only crosswalks with white lines', 'Only crosswalks with signals'),
      illegal('The car ahead has stopped at a crosswalk. You drive around it.'),
      mc('DON\'T WALK is flashing and someone is still crossing in front of you. What do you do?', 'Yield and let them finish', 'Go, their time is up', 'Edge forward so they hurry'),
    ], scene(walker)),
  rule('y-blind', T, 42, 'Blind pedestrians',
    [
      '**White cane or guide dog**: they always have the right-of-way',
      'Do not honk at them',
      'Do not stop in the middle of the crosswalk',
      'They pull in the cane and step back? You may usually go',
    ],
    'Cane out, wait. Cane in, go.',
    [
      mc('A blind person at the corner pulls in their cane and steps away from the road. What does it usually mean?', 'You may go', 'They are about to cross', 'They need help crossing'),
      mc('A person with a white cane is waiting to cross. What should you never do?', 'Honk to tell them it is safe', 'Stop before the crosswalk', 'Wait until they have crossed', { why: 'A horn is confusing and frightening when you cannot see where it comes from.' }),
    ]),
  rule('y-round', T, 40, 'Roundabouts',
    [
      'Slow down and **yield** to traffic already inside',
      'Enter to the **right** and travel **counterclockwise**',
      'Do not stop or pass inside',
      'Signal when you exit',
      'Missed your exit? Go around again',
    ],
    'The circle owns the road. You are the guest.',
    [
      tap('You are about to enter the roundabout. Tap who goes first.', { k: 'round', order: ['red', 'you'] }, 'red'),
      order('Put a roundabout in order.', ['Slow down as you approach', 'Yield to traffic already inside', 'Enter to the right when there is a gap', 'Signal and exit']),
      mc('You miss your exit in a roundabout. What do you do?', 'Go around again until you reach it', 'Stop and back up', 'Cut across to the exit'),
      mc('Which way does traffic move in a roundabout?', 'Counterclockwise', 'Clockwise', 'Either way, depending on signs'),
    ], scene({ k: 'round', order: ['red', 'you'] })),
  rule('y-hill', T, 42, 'Meeting on a steep, narrow road',
    [
      'Two vehicles meet, and neither can pass',
      'The one facing **uphill** has the right-of-way',
      'The one facing **downhill** backs up, because it has more control',
    ],
    'Up wins. Down backs.',
    [
      tap('The road is too narrow for both. Tap who has the right-of-way.', { k: 'hill', order: ['up', 'down'] }, 'up'),
      mc('Two cars meet on a steep road too narrow to pass. Who backs up?', 'The one facing downhill', 'The one facing uphill', 'The smaller one'),
    ], scene({ k: 'hill', order: ['up', 'down'] })),
  rule('y-siren', T, 45, 'Emergency vehicles',
    [
      'Red lights and a siren? Drive to the **right edge** and **stop** until the vehicle passes',
      'In an intersection? Get through it first',
      'Never follow within **300 feet** of an **emergency vehicle** with its siren or lights on',
    ],
    'Right side, full stop, 300 feet back.',
    [
      mc('An ambulance with a siren comes up behind you. What do you do?', 'Drive to the right edge of the road and stop', 'Speed up to stay ahead of it', 'Stop right where you are in your lane'),
      mc('You are in the middle of an intersection when you hear a siren. What do you do?', 'Go through the intersection, then pull right and stop', 'Stop immediately', 'Back out of the intersection'),
      dial('How far back must you stay from a fire engine with its siren on?', 300, 'feet', [50, 600, 50], [100, 500]),
    ]),
  rule('y-moveover', T, 49, 'Move over and slow down',
    [
      '**Move over** a lane if you can, and **slow down**',
      'Do it for stopped emergency vehicles, tow trucks and road work vehicles with flashing lights',
      'Since January 2026, also for **any stopped vehicle** showing its hazard lights',
    ],
    'Flashing on the side? Slide over and slow down.',
    [
      mc('A tow truck is stopped on the shoulder with amber lights flashing. What do you do?', 'Move over if it is safe, and slow down', 'Keep your speed and stay in your lane', 'Honk to warn the driver'),
      illegal('A regular car is stopped on the freeway shoulder with hazard lights on. The next lane is empty, but you stay beside it at full speed.', { why: 'The rule used to list emergency, tow and road work vehicles. From January 1, 2026 it covers any stopped vehicle with hazard lights.' }),
    ]),
  rule('y-bus', T, 50, 'School buses',
    [
      '**Flashing yellow**: slow down and prepare to stop',
      '**Flashing red**: stop, from either direction, until the lights stop flashing',
      'Bus on the other side of a **divided or multilane highway**: you do not need to stop',
    ],
    'Yellow: get ready. Red: stop. Divider between you: drive on.',
    [
      mc('This school bus is flashing its red lights. What do you do?', 'Stop until the lights stop flashing', 'Slow down and pass carefully', 'Stop for three seconds, then go', scene({ k: 'bus', divided: false })),
      mc('The bus is flashing red on the other side of a divided highway. What do you do?', 'Keep going, you do not need to stop', 'Stop until the lights go off', 'Pull over and turn on your flashers', scene({ k: 'bus', divided: true })),
      mc('A school bus ahead starts flashing yellow lights. What do you do?', 'Slow down and prepare to stop', 'Pass it before it stops', 'Stop at once and wait'),
    ], scene({ k: 'bus', divided: false })),
  rule('y-truck', T, 42, 'Trucks and their blind spots',
    [
      'Cannot see the truck\'s **side mirrors**? The driver cannot see you',
      'At 55 mph, a large vehicle can take up to **400 feet** to stop',
      'Pass on the **left**',
      'Never cut in front and slow down',
    ],
    'No mirror, no driver, no idea you are there.',
    [
      tap('Three of these cars are invisible to the truck driver. Tap the one the driver can see.', { k: 'truck' }, 'seen'),
      mc('How do you know a truck driver can see you?', 'You can see the truck\'s side mirrors', 'Your headlights are on', 'You are right beside the trailer'),
      dial('At 55 mph, a large vehicle can need up to how many feet to stop?', 400, 'feet', [100, 700, 50], [200, 600]),
      mc('A large truck is signaling right but moving left. What is probably happening?', 'It is swinging wide to turn right', 'The driver used the wrong signal', 'It is letting you pass on the right'),
    ], scene({ k: 'truck' })),
  rule('y-bike', T, 48, 'Passing bicyclists',
    [
      '**Change lanes** to pass if you can',
      'If you cannot, leave at least **3 feet**',
      'No room for 3 feet? Wait behind until there is',
    ],
    'Three feet, or wait a beat.',
    [
      dial('What is the least space you must leave when passing a bicyclist?', 3, 'feet', [1, 10, 1], [1, 6]),
      mc('You cannot give a bicyclist three feet of space. What do you do?', 'Stay behind until you can', 'Pass slowly and closely', 'Honk so they move over'),
    ]),
  rule('y-moto', T, 44, 'Motorcycles',
    [
      'Follow motorcycles at a **3-second** distance',
      '**Lane splitting**, a **motorcycle** riding between lanes, is legal in California',
      'Never try to pass a motorcycle in the same lane',
    ],
    'They can share your lane. You cannot share theirs.',
    [
      legal('A motorcyclist rides between two lanes of slow freeway traffic.', { why: 'This is lane splitting, and it is legal for motorcycles in California.' }),
      dial('What following distance should you leave behind a motorcycle?', 3, 'seconds', [1, 10, 1], [1, 8]),
      illegal('A motorcycle is in your lane, riding to one side. You squeeze past it without changing lanes.'),
    ]),
  rule('y-rail', T, 43, 'Buses, streetcars and light rail',
    [
      'Bus or streetcar stopped at a safety zone or traffic light? Pass at no more than **10 mph**',
      'Never drive through a **safety zone**',
      'Never turn in front of a light rail vehicle',
    ],
    'People stepping off? Ten, tops.',
    [
      dial('A streetcar is stopped at a safety zone. What is the fastest you may pass it?', 10, 'mph', [5, 40, 5], [20, 25]),
      mc('What is a safety zone?', 'A space set aside for people waiting for buses and streetcars', 'A place to park in an emergency', 'A lane for slow vehicles'),
      illegal('A light rail train is approaching. You turn left in front of it because you think you have time.'),
    ]),
  rule('y-work', T, 49, 'Work zones',
    [
      'Slow down and leave extra space',
      'Follow the workers\' signs and directions',
      'Fines are **doubled** when workers are present',
      'They can reach **$1,000** or more',
    ],
    'Orange means people. People means slow.',
    [
      mc('A flagger in a work zone is directing traffic. What do you do?', 'Follow the flagger\'s directions', 'Follow the posted speed limit only', 'Pass once your side looks clear', sign('workAhead')),
      mc('What happens to traffic fines when workers are present in a work zone?', 'They are doubled', 'They stay the same', 'They are paid by the construction company', sign('workAhead')),
    ], sign('workAhead')),
  rule('y-officer', T, 45, 'When an officer directs you',
    [
      'Follow any direction from a **law enforcement officer or firefighter**',
      'Do it even if it goes against signs, signals or laws',
    ],
    'A person in uniform outranks a light on a pole.',
    [
      mc('Your light is red, but a police officer waves you through. What do you do?', 'Follow the officer', 'Wait for the green light', 'Stop and ask the officer first', signal('red')),
      mc('An officer\'s directions conflict with a traffic sign. Which do you follow?', 'The officer', 'The sign', 'Whichever is safer for you'),
    ]),
]
