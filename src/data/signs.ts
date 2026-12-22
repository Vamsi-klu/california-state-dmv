import { illegal, legal, mc, order, rule, sign, signal } from './author'

const T = 'signs' as const

export const signs = [
  rule('s-stop', T, 35, 'Where to stop',
    [
      'Make a **full stop** at the limit line',
      'No limit line? Stop **before the crosswalk**',
      'Neither one? Stop **before the intersection**',
    ],
    'Line, crosswalk, corner. Stop at the first one you meet.',
    [
      mc('There is a stop sign, but no limit line and no crosswalk. Where do you stop?', 'Before entering the intersection', 'Level with the car on your left', 'With your front wheels just inside the intersection', sign('stop')),
      order('Which stopping point do you look for first? Put them in order.', ['Limit line', 'Crosswalk', 'Edge of the intersection'], { why: 'Stop at the limit line. No line? Before the crosswalk. No crosswalk? Before the intersection.' }),
      illegal('At a stop sign you slow to walking speed, see nobody, and keep rolling.', { ...sign('stop'), why: 'A stop sign means a full stop, even when nobody is around.' }),
    ], sign('stop')),
  rule('s-yield', T, 35, 'The yield sign',
    [
      '**Slow down** and be ready to stop',
      'Let vehicles, bicyclists and pedestrians pass first',
      'Then go',
    ],
    'Yield means "after you".',
    [
      mc('What does this sign tell you to do?', 'Slow down and be ready to stop for others', 'Stop fully every time, then go', 'Speed up and merge ahead of traffic', sign('yield')),
      legal('You reach a yield sign and nobody is coming. You slow down, look, and drive on without stopping.', { ...sign('yield'), why: 'Yield asks you to be ready to stop. If nobody is there to let through, you may go.' }),
    ], sign('yield')),
  rule('s-wrongway', T, 38, 'Going the wrong way',
    [
      '**DO NOT ENTER** or **WRONG WAY**: you are heading into oncoming traffic',
      'When it is safe, **back out or turn around**',
      'At night, reflectors that shine **red** mean you are going the wrong way',
    ],
    'Red reflectors are the road shouting "turn back".',
    [
      mc('At night, the road reflectors shine red in your headlights. What does that mean?', 'You are driving the wrong way', 'There is a stop sign ahead', 'You are in a construction zone'),
      mc('You have started down a ramp and see this sign. What now?', 'When it is safe, back out or turn around', 'Drive on slowly with your flashers on', 'Move to the shoulder and keep going', sign('wrongWay')),
      mc('What does this sign mean?', 'You may not enter the road or ramp here', 'Stop, then enter when clear', 'Only local traffic may enter', sign('doNotEnter')),
    ], sign('wrongWay')),
  rule('s-rail', T, 38, 'Railroad signs',
    [
      '**Round yellow sign** or **X-shaped sign**: a railroad crossing',
      'Look, listen, slow down and prepare to stop',
      'Let any train pass first',
    ],
    'X marks the tracks.',
    [
      mc('You see this sign ahead. What should you do?', 'Look, listen, slow down and prepare to stop', 'Speed up to clear the tracks quickly', 'Sound your horn and keep your speed', sign('rrAdvance')),
      mc('What does this X-shaped sign mark?', 'A railroad crossing', 'A four-way intersection', 'A closed road', sign('crossbuck')),
    ], sign('rrAdvance')),
  rule('s-school', T, 38, 'The five-sided sign',
    [
      '**Five sides**: you are near a school',
      'Drive slowly',
      'Stop for children in the crosswalk',
    ],
    'Five sides, like a little schoolhouse with a roof.',
    [
      mc('What does this five-sided sign tell you?', 'You are near a school', 'Pedestrians are not allowed here', 'A hospital is ahead', sign('school')),
      mc('A sign has five sides. What should you expect?', 'Children, so drive slowly', 'A railroad crossing', 'The end of a divided highway'),
    ], sign('school')),
  rule('s-shape', T, 38, 'What shapes mean',
    [
      '**Diamond**: warns you about road conditions and dangers ahead',
      '**White rectangle**: gives a rule you must obey',
    ],
    'Diamond means danger. Rectangle means rule.',
    [
      mc('What is a yellow diamond-shaped sign for?', 'Warning you about what is ahead', 'Telling you a law to obey', 'Showing the way to a city', sign('diamond')),
      mc('A white rectangular sign usually gives you:', 'An important rule you must obey', 'A warning about the road ahead', 'Directions to nearby services', sign('rectangle')),
    ], sign('diamond')),
  rule('s-circle', T, 38, 'Red circle, red line',
    [
      '**Red circle with a red line**: you may not do this',
      'The picture inside shows what is banned',
    ],
    'The red line crosses it out.',
    [
      mc('What does this sign mean?', 'No U-turn', 'No left turn', 'U-turns are allowed ahead', sign('noUturn')),
      mc('What does this sign mean?', 'No left turn', 'Left turn only', 'The road curves left', sign('noLeft')),
    ], sign('noUturn')),
  rule('s-lanesigns', T, 37, 'Merging and ending lanes',
    [
      'These signs warn you that the **lanes are about to change**',
      '**Merge**: traffic is coming in',
      '**Added lane**: a new lane starts',
      '**Lane ends**: your road loses a lane',
      'Adjust early and leave space',
    ],
    'Read the lines like a map of your lane. If a line bends in, somebody is moving over.',
    [
      mc('What is ahead?', 'Traffic merging from the right', 'The right lane is closed to trucks', 'A sharp right turn', sign('merge')),
      mc('What does this sign warn you about?', 'A lane ends, so get ready to merge', 'The road narrows to one-way traffic', 'A passing lane begins', sign('laneEnds')),
      mc('How is this sign different from the merging traffic sign?', 'A lane is added, so joining traffic gets its own lane', 'Joining traffic must stop first', 'Your lane is about to end', sign('addedLane')),
    ], sign('laneEnds')),
  rule('s-roadsigns', T, 37, 'Road shape signs',
    [
      'These signs warn you about **the road itself**',
      '**Slippery** when wet',
      '**Winding** road',
      '**Two-way** traffic',
      '**Divided highway** starting',
    ],
    'Imagine looking down from a helicopter. The picture is what you would see.',
    [
      mc('What does this sign warn you about?', 'The road is slippery when wet', 'A winding road ahead', 'Drunk drivers in the area', sign('slippery')),
      mc('What is ahead?', 'Two-way traffic', 'A one-way street', 'Two lanes going your direction', sign('twoWay')),
      mc('What is ahead?', 'A divided highway begins', 'The road splits into two cities', 'Two lanes merge into one', sign('divided')),
      mc('What does this sign show?', 'A winding road', 'A slippery road', 'A detour', sign('winding')),
    ], sign('slippery')),
  rule('s-red', T, 33, 'Solid red light',
    [
      'Red means **stop**',
      'You may turn **right** on a solid red light after a **full stop**',
      'Only if no sign forbids it',
      'Yield to pedestrians and all traffic before you turn',
    ],
    'Stop, look, yield, then turn. Skipping the stop is the mistake.',
    [
      legal('The light is solid red and no sign is posted. You stop fully, let a pedestrian cross, then turn right.', signal('red')),
      mc('You want to turn right on a solid red light. What must you do first?', 'Come to a complete stop', 'Slow down and check for cars', 'Wait for the green light every time', signal('red')),
    ], signal('red')),
  rule('s-redarrow', T, 33, 'Red arrow',
    [
      'A red arrow means **stop**',
      '**No turning**, even after you stop',
      'Wait for a green light or a green arrow',
    ],
    'A red arrow has no loophole.',
    [
      illegal('You face a red right arrow. You stop, the road is clear, and you turn right.', signal('redArrow')),
      mc('What does a red arrow mean?', 'Do not turn until you get a green light or green arrow', 'Turn after a full stop if it is clear', 'Turn only if no pedestrians are near', signal('redArrow')),
    ], signal('redArrow')),
  rule('s-flashred', T, 33, 'Flashing red light',
    [
      'Flashing red means **stop**',
      'After stopping, go when it is safe',
    ],
    'Flashing red is a stop sign with a light bulb.',
    [
      mc('How do you treat a flashing red light?', 'Like a stop sign', 'Like a yield sign', 'Like a red light you must wait out', signal('flashRed')),
      mc('You have stopped at a flashing red light. When can you go?', 'When it is safe', 'Only when it turns green', 'After ten seconds', signal('flashRed')),
    ], signal('flashRed')),
  rule('s-yellow', T, 33, 'Yellow lights',
    [
      '**Solid yellow**: the light is about to turn red. Stop if you can do so safely',
      '**Flashing yellow**: slow down and be alert. You do not need to stop',
    ],
    'Solid yellow: stop if safe. Flashing yellow: slow, not stop.',
    [
      mc('What does a flashing yellow light mean?', 'Slow down and be alert, no stop needed', 'Stop, then go when it is safe', 'The signal is broken', signal('flashYellow')),
      mc('The light ahead turns solid yellow. What should you do?', 'Stop, if you can do so safely', 'Speed up to beat the red', 'Brake hard, whatever is behind you', signal('yellow')),
    ], signal('flashYellow')),
  rule('s-yellowarrow', T, 34, 'Flashing yellow arrow',
    [
      'You may turn, but your turn is **not protected**',
      '**Yield** to oncoming traffic first',
      'Only a **green arrow** gives you a protected turn',
    ],
    'Green arrow: they stop. Flashing yellow arrow: you wait for them.',
    [
      mc('You want to turn left at this signal. What does it mean?', 'You may turn after yielding to oncoming traffic', 'Oncoming traffic is stopped, so go', 'No left turn right now', signal('flashYellowArrow')),
      mc('Which signal gives you a protected left turn?', 'A green arrow', 'A flashing yellow arrow', 'A solid green light'),
    ], signal('flashYellowArrow')),
  rule('s-dark', T, 34, 'Traffic light not working',
    [
      'Light is out? Stop as if there were **stop signs in every direction**',
      'Then go carefully when it is safe',
    ],
    'Dead light, four-way stop.',
    [
      mc('The traffic lights are out at a busy intersection. What do you do?', 'Stop as if every direction had a stop sign', 'Keep going if you are on the bigger road', 'Slow down and yield only to the left', signal('dark')),
      illegal('The signal is dark. You slow down, see nobody, and drive through without stopping.', signal('dark')),
    ], signal('dark')),
  rule('s-green', T, 34, 'Green light, blocked road',
    [
      'Go only if **the way is clear**',
      'Cannot get completely across before the light turns red? **Do not enter**',
      'Still stop for anyone in the intersection',
    ],
    'No room on the far side? Stay on this side.',
    [
      mc('Your light is green, but traffic is backed up on the far side. What do you do?', 'Wait until you can get completely across', 'Pull into the intersection and wait there', 'Go around the traffic on the shoulder', signal('green')),
      mc('Your light turns green while someone is still in the crosswalk. What do you do?', 'Let them finish crossing', 'Go, because you have the green', 'Tap your horn so they hurry', signal('green')),
      illegal('The light is green, so you enter the intersection and get stuck there when it turns red.', signal('green')),
    ], signal('green')),
]
