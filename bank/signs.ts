import { R, S, dial, fact, group, illegal, legal, mc, pick, road, shape } from './make.ts'

const DIAMOND = 'laws/Diamond-shaped Sign'
const WHITE = 'laws/White Rectangular Sign'

export const warn = group('warn', 'Warning signs', 'Yellow and orange signs that tell you what is ahead', [
  fact('hill', '1.8 3.6 4.10 8.11 9.10 12.35 14.8 16.29 18.31', 'A truck on a slope means a steep downhill ahead. Slow down and shift to a lower gear.', DIAMOND, [
    mc('What does this sign warn you about?', 'A steep downhill', 'Trucks entering the road', 'A road closed to trucks', road('hill')),
    mc('You see this sign ahead. What is the smart move?', 'Slow down and shift to a lower gear', 'Speed up so you do not get stuck behind a truck', 'Move left so trucks can merge', road('hill')),
    pick('Tap the sign that warns of a steep hill.', R('hill'), R('cross-road'), R('winding'), R('dip')),
  ]),
  fact('lane-ends', '4.31 7.33 8.4 9.5 10.24 11.24 19.16', 'The right lane ends ahead, so merge left early.', DIAMOND, [
    mc('What does this sign tell you to do?', 'Merge left, because the right lane ends', 'Merge right, because the left lane ends', 'Get ready for a narrow bridge', road('lane-ends')),
    pick('Tap the sign that says a lane is about to end.', R('lane-ends'), R('merge'), R('divided'), R('two-way')),
  ]),
  fact('slippery', '2.23 3.25 6.26 14.23 19.21', 'This road gets slippery when wet. Slow down and avoid sudden moves.', DIAMOND, [
    mc('What does this sign warn you about?', 'A road that is slippery when wet', 'A winding road ahead', 'Drunk drivers in the area', road('slippery')),
    mc('When does this sign matter most?', 'In the rain', 'At night', 'In heavy traffic', road('slippery')),
  ]),
  fact('divided', '1.28 5.7 13.33 15.22 16.5 20.29', 'A divided highway starts ahead. A strip or barrier will separate the two directions.', DIAMOND, [
    mc('What starts ahead?', 'A divided highway', 'Two-way traffic with no divider', 'A one-way street', road('divided')),
    pick('Tap the sign that says a divided highway begins.', R('divided'), R('divided-ends'), R('two-way'), R('merge')),
  ]),
  fact('divided-ends', '4.20 5.6 16.27', 'The divided highway ends ahead. Soon nothing will separate you from oncoming traffic.', DIAMOND, [
    mc('What does this sign tell you?', 'The divided highway ends ahead', 'A divided highway begins ahead', 'Keep right to leave the highway', { ...road('divided-ends'), why: 'The divider is drawn at the bottom, so you are leaving it behind. At the top, it is about to start.' }),
    pick('Tap the sign that says the divided highway is ending.', R('divided-ends'), R('divided'), R('lane-ends'), R('merge')),
  ]),
  fact('two-way', '1.31 6.31 7.18 10.12 11.27', 'Two-way traffic is ahead. You will soon face oncoming vehicles, so keep right.', DIAMOND, [
    mc('You are on a one-way road and see this sign. What changes?', 'You will soon face oncoming traffic', 'You may drive either way in your lane', 'A divided highway begins', road('two-way')),
    pick('Tap the sign that means two-way traffic ahead.', R('two-way'), R('divided'), R('lane-ends'), R('merge')),
  ]),
  fact('merge', '2.19 3.2 4.22 5.15 17.14', 'Traffic joins from the right ahead. Watch for it, and change lanes to make room if it is safe.', DIAMOND, [
    mc('What should you expect after this sign?', 'Cars entering from the right', 'Your own lane coming to an end', 'A sharp curve to the left', road('merge')),
    mc('You see this sign on the freeway. How can you help?', 'Change lanes if it is safe', 'Stop and let the others in', 'Speed up and hold your place', road('merge')),
  ]),
  fact('cross-road', '4.23 6.11 7.15 9.29', 'Another road crosses yours ahead. Watch for cross traffic.', DIAMOND, [
    mc('What is ahead?', 'Another road crossing yours', 'A railroad crossing', 'A church or a hospital', road('cross-road')),
    pick('Tap the sign that says another road crosses yours ahead.', R('cross-road'), R('side-road'), R('railroad'), R('merge')),
  ]),
  fact('side-road', '3.7 12.12 13.19', 'A road joins yours from the side shown. Watch for vehicles turning in and out.', DIAMOND, [
    mc('What does this sign warn you about?', 'A road joining from the right', 'A sharp right turn', 'A lane for right turns only', road('side-road')),
    pick('Tap the sign that shows a road meeting yours from one side.', R('side-road'), R('cross-road'), R('curve'), R('sharp-turn')),
  ], { note: 'California\'s handbook labels this picture "T Intersection". The practice site calls it "Side road" and marks "T intersection" wrong. On the real test, take whichever of the two is offered.' }),
  fact('sharp-turn', '6.21 8.36 16.8 17.1', 'The road makes a sharp turn to the right. Slow down first.', DIAMOND, [
    mc('What is the road about to do?', 'Make a sharp right turn', 'Meet a side road on the right', 'Curve gently to the right', { ...road('sharp-turn'), why: 'A square corner in the arrow means a sharp turn. A rounded bend means a curve.' }),
    pick('Tap the sign for a sharp turn, not a curve.', R('sharp-turn'), R('curve'), R('double-curve'), R('side-road')),
  ]),
  fact('curve', '12.33 18.15', 'The road curves to the right ahead.', DIAMOND, [
    mc('What does this sign tell you?', 'The road curves to the right', 'You must turn right at the corner', 'Right turns are not allowed', road('curve')),
  ]),
  fact('double-curve', '8.22', 'The road curves right, then left. Slow down before the first bend.', DIAMOND, [
    mc('What should you do at this sign?', 'Slow down for two curves in a row', 'Signal right, then signal left', 'Move over to the left lane', road('double-curve')),
  ]),
  fact('winding', '15.34 20.16', 'The road winds through several curves. Slow down.', DIAMOND, [
    mc('What kind of road is ahead?', 'A winding road', 'A road with one sharp left turn', 'A road with a soft shoulder', road('winding')),
  ]),
  fact('big-arrow', '12.16 15.36', 'One big arrow means the road changes direction sharply. Slow down as if you were turning at a corner.', DIAMOND, [
    mc('You see this sign beside the road. What does it mean?', 'The road turns sharply this way', 'Traffic is one-way from here', 'Slower traffic must move right', { ...road('big-arrow'), why: 'A one-way sign is black and white. A yellow arrow warns you about the road itself. Slow down as if you were turning at a corner.' }),
  ]),
  fact('dip', '18.30', 'DIP warns of a low spot in the road ahead. Slow down.', DIAMOND, [
    mc('What does this sign mean?', 'A low spot in the road', 'The start of a long downhill', 'A low bridge ahead', road('dip')),
  ]),
  fact('stop-ahead', '5.14 15.4', 'A stop sign is coming up. Get ready to stop there, not here.', DIAMOND, [
    mc('What should you do at this sign?', 'Get ready to stop at the sign ahead', 'Stop here, then drive on', 'Slow down only if you see cross traffic', road('stop-ahead')),
  ]),
  fact('yield-ahead', '12.23', 'A yield sign is coming up. Slow down and get ready to let others go first.', DIAMOND, [
    mc('What is coming up?', 'A yield sign', 'A side road on the left', 'A no-passing zone', road('yield-ahead')),
  ]),
  fact('signal-ahead', '10.23 12.6', 'A traffic light is ahead. Be ready to stop.', DIAMOND, [
    mc('What does this sign mean?', 'A traffic light is ahead', 'The traffic light ahead is broken', 'The next intersection has no signals', road('signal-ahead')),
  ]),
  fact('pedestrian', '2.25 5.29 18.7', 'People cross the road ahead. Slow down and be ready to stop for them.', DIAMOND, [
    mc('What does this sign warn you about?', 'A place where people cross the road', 'A sidewalk that is closed', 'A school zone', road('pedestrian')),
    mc('You see this sign. What should you do?', 'Slow down and be ready to stop for people', 'Honk so people know you are coming', 'Stop and wait, even if nobody is there', road('pedestrian')),
  ]),
  fact('school', '7.9 9.17 10.35 13.32', 'Five sides means a school is near. Drive slowly and stop for children in the crosswalk.', 'laws/5-sided Sign', [
    mc('You see this sign. What should you do?', 'Drive slowly and stop for children crossing', 'Always stop at the crosswalk, even when it is empty', 'Sound your horn as you pass', road('school')),
    pick('Tap the sign that tells you a school is near.', R('school'), R('pedestrian'), R('workers'), R('signal-ahead')),
  ]),
  fact('roundabout-sign', '3.28 8.17', 'A roundabout is ahead. Slow down and get ready to yield.', 'laws/Roundabouts', [
    mc('What is ahead?', 'A roundabout', 'A set of sharp curves', 'A place to make a U-turn', road('roundabout')),
  ]),
  fact('railroad-sign', '4.1 7.16 9.15 16.23 17.13', 'A round yellow sign always means a railroad crossing is ahead. Slow down, look, listen and be ready to stop.', 'laws/Yellow and Black Circular Sign or X-shaped Sign', [
    mc('What does this sign tell you?', 'Railroad tracks are ahead', 'The road ahead is closed', 'Fines are doubled here', road('railroad')),
    pick('Which shape is used for the sign that warns of railroad tracks ahead?', S('circle'), S('diamond'), S('pennant'), S('pentagon')),
  ]),
  fact('orange', '6.22 16.22 8.2 16.3', 'Orange signs mean road work. Watch for workers, equipment and closed lanes.', 'laws2/Road Workers and Work Zones', [
    mc('What does an orange sign tell you?', 'There is road work ahead', 'There is a school nearby', 'The freeway is about to end', road('workers')),
    mc('You see orange signs and cones on the freeway. What should you do?', 'Get ready for workers and equipment', 'Keep your speed and change lanes', 'Make a U-turn before the lane ends'),
  ]),
  fact('slow-vehicle', '2.9 6.17 10.34 11.25 15.14 19.15 6.28 13.35 20.23 7.22 14.22 17.4 18.1', 'An orange triangle with red edges marks a slow vehicle, usually 25 mph or less. Slow down early.', 'laws2/Slow-moving Vehicles', [
    mc('A vehicle ahead has this on the back. What does it mean?', 'It is a slow-moving vehicle', 'It has the right-of-way over you', 'It is carrying something dangerous', road('slow-vehicle')),
    dial('How fast does a vehicle with this triangle go, at most?', 25, 'mph', [5, 65, 5], [40, 10], road('slow-vehicle')),
    pick('Tap the sign you would see on the back of a tractor.', R('slow-vehicle'), R('yield'), R('workers'), R('railroad')),
  ]),
  fact('nev', '7.10', 'NEV ROUTE signs mean small electric vehicles use this road. They go 25 mph at most.', 'laws2/Neighborhood Electric Vehicles (NEV) and Low-speed Vehicles (LSV)', [
    mc('A sign says NEV ROUTE. What should you watch for?', 'Slow-moving vehicles', 'Nevada police cars', 'Horse-drawn carts'),
  ]),
])

export const rules = group('rules', 'Stop, yield and rule signs', 'Red signs and white signs you must obey', [
  fact('stop', '7.12 13.13 17.17 8.16', 'Stop fully at the limit line or crosswalk. Check every direction, then go when it is clear.', 'laws/STOP Sign', [
    mc('You have stopped at this sign. What comes next?', 'Check every direction, then go when clear', 'Look only the way you plan to turn, then go', 'Let every car you can see go first, near or far', road('stop')),
    illegal('You slow to walking speed at this sign, see nobody, and roll through.', road('stop')),
  ]),
  fact('octagon', '4.16 13.11 18.32 5.20 2.12', 'Eight sides always means stop. No other sign has that shape.', 'laws/STOP Sign', [
    pick('Tap the shape that is used only for stop signs.', S('octagon'), S('triangle'), S('diamond'), S('pentagon')),
    mc('Which of these signs has white letters on a red background?', 'Stop', 'Yield', 'School zone'),
  ]),
  fact('yield', '1.11 6.29 2.8', 'Slow down and be ready to stop. Cars, bicycles and people crossing your path go first.', 'laws/Red YIELD Sign', [
    mc('What does this sign ask you to do?', 'Slow down and let others go first', 'Come to a full stop every time', 'Keep your speed through the intersection', road('yield')),
    legal('You slow down at this sign, see that nobody is coming, and go on without stopping.', road('yield')),
  ]),
  fact('yield-shape', '3.16 12.7 11.29 13.3 19.12', 'A yield sign is a triangle pointing down. It is red and white, with red letters.', 'laws/Red YIELD Sign', [
    pick('Tap the shape of a yield sign.', S('triangle'), S('octagon'), S('pennant'), S('diamond')),
    mc('What does a yield sign look like?', 'Red and white with red letters', 'Yellow with black letters', 'Red all over with white letters'),
  ]),
  fact('yield-place', '15.12', 'Yield signs usually stand where a smaller road joins a bigger one.', '', [
    mc('Where do you usually find yield signs?', 'Where a smaller road joins a bigger one', 'Where a bigger road joins a smaller one', 'At every corner without a limit line'),
  ], { extra: true }),
  fact('do-not-enter', '3.1 4.5 5.23 18.10 20.6 1.17', 'Do not drive past this sign. Traffic on this road or ramp comes toward you.', 'laws/Red and White Regulatory Sign', [
    mc('You are about to turn onto a road with this sign. What does it mean?', 'You may not go in from this side', 'The road is closed in both directions', 'Stop first, then go in with care', road('do-not-enter')),
    mc('Where are you most likely to see this sign?', 'At the end of a freeway off-ramp', 'At the start of a freeway on-ramp', 'At a four-way stop', { ...road('do-not-enter'), why: 'It keeps you from driving up an off-ramp into oncoming freeway traffic.' }),
  ]),
  fact('wrong-way', '15.17 17.5', 'This rectangle means you are driving against traffic. When it is safe, back out or turn around.', 'laws/WRONG WAY Sign', [
    mc('You pass this sign on a ramp. What should you do?', 'Back out or turn around when it is safe', 'Pull over and wait for the road to open', 'Keep going slowly with your flashers on', road('wrong-way')),
    mc('What shape is a WRONG WAY sign?', 'A rectangle', 'A diamond', 'A circle'),
  ]),
  fact('no-right', '8.35 12.29 13.2 19.30 20.7', 'A right arrow behind a red line means no right turn.', 'laws/Red Circle with a Red Line Through It', [
    mc('What does this sign forbid?', 'Turning right', 'Turning right, but only on a red light', 'Going straight', road('no-right')),
    pick('Tap the sign that says you may not turn right.', R('no-right'), R('no-left'), R('no-u-turn'), R('sharp-turn')),
  ]),
  fact('no-u-turn', '1.12 20.31', 'A U-shaped arrow behind a red line means no U-turn.', 'laws/Red Circle with a Red Line Through It', [
    mc('What does this sign mean?', 'No U-turn', 'No left turn', 'Sharp turn ahead', road('no-u-turn')),
  ]),
  fact('red-circle', '3.24', 'A red circle with a red line through it means you may not do what the picture shows.', 'laws/Red Circle with a Red Line Through It', [
    mc('A sign shows a picture inside a red circle with a line through it. What does it mean?', 'You may not do what the picture shows', 'You may do it after you yield', 'Do it with extra care', road('no-left')),
  ]),
  fact('no-turn-on-red', '1.14 14.26', 'Wait for green. You may not turn while the light is red, even after a full stop.', 'roads/Right Turn Against a Red Light', [
    illegal('The light is red and this sign is posted. You stop, see nobody, and turn right.', road('no-turn-on-red')),
    mc('This sign is posted and the light is red. When may you turn right?', 'When the light turns green', 'After a full stop', 'When nobody is crossing', road('no-turn-on-red')),
  ]),
  fact('do-not-pass', '17.29', 'Do not pass other vehicles here for any reason.', WHITE, [
    mc('When may you pass another vehicle where this sign is posted?', 'Never', 'When the road ahead is clear', 'When the other car is below the limit', road('do-not-pass')),
  ]),
  fact('pennant', '2.18 9.1 18.20', 'A yellow pennant on its side marks a no-passing zone. Stay behind the vehicle ahead.', '', [
    mc('What does a sign with this shape tell you?', 'You are in a no-passing zone', 'The road curves to the right', 'Traffic on the right goes first', shape('pennant')),
    pick('Tap the shape that marks a no-passing zone.', S('pennant'), S('triangle'), S('diamond'), S('pentagon')),
  ], { extra: true }),
  fact('one-way', '14.36', 'Drive only the way the arrow points.', WHITE, [
    mc('What does this sign tell you?', 'Drive only the way the arrow points', 'Turn right at the next corner', 'Keep to the right side of the street', road('one-way')),
  ]),
  fact('left-only', '1.36 19.24', 'The left lane must turn left. Change lanes early if you want to go straight.', WHITE, [
    mc('You are in the left lane and want to go straight. What does this sign mean for you?', 'Change lanes, because the left lane must turn', 'Go straight, because the left lane may do either', 'Stop, because left turns go first', road('left-only')),
  ]),
  fact('straight-or-left', '4.35 9.3', 'From this lane you may go straight or turn left.', WHITE, [
    mc('What may you do from a lane with this sign?', 'Go straight or turn left', 'Turn left only', 'Go straight only', road('straight-or-left')),
  ]),
  fact('u-turn-only', '17.34', 'A U-turn is the only move allowed from this lane.', WHITE, [
    mc('What does this sign tell you?', 'You must make a U-turn', 'You may make a U-turn if you like', 'A hairpin curve is ahead', road('u-turn-only')),
  ]),
  fact('left-yield-green', '1.34 10.2 11.10 13.5', 'You may turn left on a green light, but oncoming traffic goes first.', 'laws/Intersections', [
    mc('Your light is green and you want to turn left at this sign. What do you do?', 'Let oncoming traffic pass, then turn', 'Turn at once, because green means go', 'Wait for a green arrow', road('left-yield-green')),
    legal('Your light is green and this sign is posted. You wait for a gap in oncoming traffic, then turn left.', road('left-yield-green')),
  ]),
  fact('speed-limit-sign', '5.18 10.21 10.22', 'The number is the fastest legal speed in good conditions.', 'safe3/Manage Your Speed', [
    mc('What does the number on this sign mean?', 'The fastest you may go in good conditions', 'The speed you should always drive', 'The slowest you may go', road('speed-limit')),
    mc('When may you drive at exactly the number on this sign?', 'When conditions are good', 'In any weather', 'Only while you pass someone', road('speed-limit')),
  ]),
  fact('min-speed', '17.18', 'Minimum speed signs keep traffic moving smoothly.', '', [
    mc('Why do some roads post a minimum speed?', 'To keep traffic moving smoothly', 'To show the fastest speed allowed', 'To keep trucks in the right lane'),
  ], { extra: true }),
  fact('center-lane-sign', '5.22 20.36', 'This center lane is for turning left from either direction. You may also start a U-turn from it.', 'roads/Center Left Turn Lanes', [
    mc('What may you do from the lane this sign describes?', 'Turn left or make a U-turn', 'Turn left, but never make a U-turn', 'Pass slower vehicles', road('center-lane')),
  ], { note: 'The practice site accepts only "make left turns". California\'s handbook says left turns and U-turns.' }),
  fact('diamond-lane-sign', '2.26 15.11', 'A white diamond means the lane is reserved, usually for carpools with the posted number of people.', 'roads/Carpool/High-Occupancy Vehicle (HOV) Lanes', [
    mc('What does the diamond on this sign mean?', 'The lane is reserved for certain vehicles', 'The lane is closed for repairs', 'The lane is only for passing', road('hov')),
  ]),
])

export const colors = group('colors', 'Sign colors and shapes', 'Know what a sign wants before you can read it', [
  fact('diamond', '9.8 16.12 7.1 9.6 19.2 8.12', 'A yellow diamond warns you about a danger or a change ahead.', DIAMOND, [
    pick('Tap the shape that warns you about dangers ahead.', S('diamond'), S('rectangle'), S('octagon'), S('triangle')),
    mc('What is a yellow diamond-shaped sign for?', 'Warning you about what is ahead', 'Giving a rule you must obey', 'Showing the way to a city', { visual: { t: 'sign', id: 'diamond' } }),
  ]),
  fact('warning-color', '11.33 18.9 20.20', 'Black on yellow or orange is a warning.', DIAMOND, [
    mc('A sign has black letters on yellow or orange. What kind is it?', 'A warning sign', 'A guide sign', 'A sign that gives a rule'),
    mc('You see a yellow sign with a black symbol you do not know. What can you be sure of?', 'It warns you about something ahead', 'It gives a rule you must obey', 'It points to a service nearby'),
  ]),
  fact('rule-color', '6.33 11.5', 'Signs that give traffic rules are usually white.', WHITE, [
    mc('What color are most signs that give traffic rules?', 'White', 'Yellow', 'Green'),
  ]),
  fact('rule-shape', '14.14 2.29', 'A white rectangle gives a rule you must obey.', WHITE, [
    pick('Tap the shape that usually gives a rule you must obey.', S('rectangle'), S('diamond'), S('pentagon'), S('circle')),
  ]),
  fact('green-sign', '8.19 14.19', 'Green signs give directions and distances.', 'laws/Signs', [
    mc('What do green signs with white letters tell you?', 'Directions and distances', 'Dangers on the road ahead', 'Where road work starts', road('guide')),
  ]),
  fact('blue-sign', '9.18 19.3', 'Blue signs point to services such as gas, food and rest areas.', '', [
    mc('You need gas. What color sign do you look for?', 'Blue', 'Green', 'White'),
  ], { extra: true }),
  fact('hospital', '12.21 19.32', 'A white H on blue means a hospital is near.', '', [
    mc('What does this sign mean?', 'A hospital is near', 'A highway entrance is near', 'A helicopter landing area is near', road('hospital')),
  ], { extra: true }),
  fact('phone-sign', '20.27', 'A telephone on a blue sign means a public phone is ahead.', '', [
    mc('What does this sign point to?', 'A telephone', 'A cell phone store', 'A place where calls are banned', road('phone')),
  ], { extra: true }),
  fact('county-route', '11.36', 'A blue five-sided shield with yellow numbers marks a county road.', '', [
    mc('What kind of sign is this?', 'A county route marker', 'A state route marker', 'A school warning', road('county')),
  ], { extra: true }),
  fact('exit-only', '17.8', 'This lane leaves the freeway. Stay in it only if you want the exit.', 'roads/End of Lane Markings', [
    mc('This sign hangs over your lane. What happens if you stay in it?', 'You must take the exit', 'You may exit or go straight on', 'You may not exit from this lane', road('exit-only')),
  ]),
])
