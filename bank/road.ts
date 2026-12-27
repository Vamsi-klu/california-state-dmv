import { FIRST, LEFT, TEE, TIE, dial, fact, group, hand, illegal, legal, lines, mc, order, signal, tap } from './make.ts'

const CROSS = 'laws/Intersections'
const TURNS = 'roads/Examples of Turns'
const UTURN = 'roads/U-TURN'
const SIGNAL = 'intro/Signaling'
const flashHand = { visual: { t: 'hand-light' } } as const

export const lights = group('lights', 'Traffic lights', 'Solid, flashing, arrows, broken and blocked', [
  fact('red', '12.36 10.15', 'A steady red light means stop, and stay stopped until it turns green.', 'laws/Solid Red Light', [
    mc('The light is steady red and you want to go straight. What do you do?', 'Stop and wait for green', 'Stop, then go if the way is clear', 'Slow down and let cross traffic go first', signal('red')),
  ]),
  fact('right-on-red', '14.28', 'You may turn right on red after a full stop. Check that no sign forbids it. Yield to everyone first.', 'roads/Right Turn Against a Red Light', [
    mc('When may you turn right on a solid red light?', 'After a full stop, once you have yielded', 'After slowing down and looking left', 'Only when a green arrow comes on', signal('red')),
    illegal('The light is red. You slow down, see no cars, and turn right without stopping.', signal('red')),
    legal('No sign forbids it. You stop fully at the red light, let someone cross, then turn right.', signal('red')),
  ]),
  fact('red-arrow', '14.35', 'A red arrow means no turn at all. Wait for a green light or a green arrow.', 'laws/Red Arrow', [
    illegal('The arrow is red. You stop fully, see that it is clear, and turn right.', signal('redArrow')),
    mc('You want to turn right and the arrow is red. When may you go?', 'When you get a green light or arrow', 'After a full stop', 'When no cars are coming from the left', signal('redArrow')),
  ]),
  fact('arrow-with-red', '2.7', 'A green arrow lets you go its way, even while the round light is red. You must be in the lane for that turn. The way must be clear.', 'laws/Green Arrow', [
    mc('The round light is red, but a green arrow points left. You are in the left turn lane. What may you do?', 'Turn left when the way is clear', 'Stop fully, then turn left', 'Wait until the round light turns green'),
  ]),
  fact('green-arrow', '17.2', 'On a green arrow your turn is protected. Oncoming traffic has a red light.', 'laws/Green Arrow', [
    mc('You have a green left arrow. What do oncoming drivers have?', 'A red light', 'A green light', 'A flashing yellow light', signal('greenArrow')),
  ]),
  fact('green-arrow-yield', '9.27', 'Even on a green arrow, let anyone already in the intersection finish.', 'laws/Solid Green Light', [
    mc('Your arrow turns green, but someone is still in the crosswalk. What do you do?', 'Let them finish, then turn', 'Turn, because the arrow protects you', 'Count to three, then turn', signal('greenArrow')),
  ]),
  fact('yellow', '8.32', 'A steady yellow light means red is about to come.', 'laws/Solid Yellow Light', [
    mc('What does a steady yellow light tell you?', 'The light is about to turn red', 'You have time to speed up', 'Cross traffic has stopped', signal('yellow')),
  ]),
  fact('yellow-stop', '14.33 16.10', 'On yellow, stop if you can do it safely. If you are too close, go through with care.', 'laws/Solid Yellow Light', [
    mc('The light turns yellow as you come up to it. What should you do?', 'Stop, if you can do it safely', 'Speed up to beat the red light', 'Keep your speed whatever happens', signal('yellow')),
    mc('The light turns yellow and you are too close to stop safely. What now?', 'Go through with care', 'Brake as hard as you can', 'Stop in the crosswalk', signal('yellow')),
  ]),
  fact('yellow-arrow', '3.9', 'A steady yellow arrow means your protected turn is ending. Treat it like a yellow light for your lane.', 'laws/Yellow Arrow', [
    mc('What does a steady yellow arrow mean?', 'Your protected turn is about to end', 'A green arrow is about to come', 'You may turn only after a full stop'),
  ]),
  fact('flash-red', '1.10 10.13 11.9 13.16', 'Treat a flashing red light like a stop sign: stop, yield, then go when it is safe.', 'laws/Flashing Red Light', [
    mc('How do you treat a flashing red light?', 'Like a stop sign', 'Like a yield sign', 'Like a steady red light', signal('flashRed')),
    mc('You have stopped at a flashing red light. When may you go?', 'When it is safe', 'When it turns green', 'After ten seconds', signal('flashRed')),
  ]),
  fact('flash-yellow', '5.11 8.1 7.26 12.11', 'Flashing yellow means slow down and be careful. You do not have to stop.', 'laws/Flashing Yellow Light', [
    mc('What does a flashing yellow light ask you to do?', 'Slow down and be alert', 'Stop, then go when it is clear', 'Get ready, because red comes next', signal('flashYellow')),
    legal('The light is flashing yellow. You slow down, look both ways, and drive through without stopping.', signal('flashYellow')),
  ]),
  fact('light-out', '4.32 11.21 12.32', 'A dead traffic light is a stop sign for everyone.', 'laws/Traffic Light Not Working', [
    mc('The traffic light is out. What do you do?', 'Stop, then go when it is safe', 'Slow down and go through with care', 'Drive on if you are on the bigger road', signal('dark')),
    illegal('The light is out and the road looks empty. You slow down and drive through.', signal('dark')),
  ]),
  fact('fresh-green', '14.1 7.24', 'Green means go only when the intersection is clear. Let people and vehicles still in it finish first.', 'laws/Solid Green Light', [
    mc('Your light has just turned green, but a car is still crossing. What do you do?', 'Wait until it has cleared the intersection', 'Go, because you have the green light', 'Go around it if there is room', signal('green')),
  ]),
  fact('blocked-green', '9.36 18.23 20.14', 'Traffic stopped on the far side? Stay out of the intersection, even on green.', 'laws/Solid Green Light', [
    mc('Your light is green, but cars are backed up across the intersection. What do you do?', 'Stay behind the line until there is room', 'Move into the middle to keep your turn', 'Go around them in the next lane', signal('green')),
    mc('Your light is green, but the far side of the intersection is full. When do you go?', 'When your whole car fits across', 'When half of your car fits across', 'As soon as the car ahead rolls forward'),
  ]),
  fact('never-block', '13.7 18.36 6.20 15.21 19.28 7.36 20.12', 'Never enter an intersection you cannot clear before the light turns red. Rush hour is no excuse.', CROSS, [
    illegal('It is rush hour. You enter on green, get stuck, and block the intersection when the light turns red.'),
    mc('When is it legal to block an intersection?', 'Never', 'When you entered on a green light', 'During rush hour'),
  ]),
  fact('flash-hand', '6.6 13.15', 'A flashing hand means do not start crossing. If you are already crossing, finish.', 'laws/Flashing Don’t Walk or Flashing Raised Hand', [
    mc('You are on foot, halfway across, when this starts flashing. What do you do?', 'Finish crossing the street', 'Go back to the curb', 'Stop where you are', flashHand),
    mc('You are still on the curb when this starts flashing. What do you do?', 'Wait for the next walk signal', 'Run across', 'Cross, because cars must wait', flashHand),
  ]),
])

export const markings = group('lines', 'Road lines and lanes', 'What the paint on the road is telling you', [
  fact('yellow-lines', '14.10 13.36', 'Yellow lines separate traffic going in opposite directions. White lines separate traffic going the same way.', 'roads/Lane Markings', [
    mc('What do yellow lines in the middle of the road separate?', 'Traffic going in opposite directions', 'Lanes going the same direction', 'The road from the bike lane', lines('brokenYellow')),
  ]),
  fact('broken-yellow', '4.13 16.33 17.30', 'A broken yellow line on your side means you may pass when it is safe.', 'roads/Broken Yellow Line', [
    mc('The center line is broken and yellow. What may you do?', 'Pass when the way is clear', 'Turn left, but never pass', 'Pass only in daylight', lines('brokenYellow')),
    legal('The road ahead is clear. You cross this line to pass a slow tractor.', lines('brokenYellow')),
  ]),
  fact('mixed-yellow', '5.30 18.5 6.35', 'A solid and a broken yellow line side by side work differently for each direction. Only the side next to the broken line may pass.', 'roads/Broken Yellow Line', [
    mc('You are in the yellow car. Who may pass here?', 'You may, but oncoming drivers may not', 'Oncoming drivers may, but you may not', 'Nobody may', lines('brokenYours')),
    legal('The broken line is on your side and nobody is coming. You cross it to pass a slow car.', lines('brokenYours')),
  ]),
  fact('solid-yours', '15.13', 'A solid yellow line on your side means no passing. You may still cross it to turn left.', 'roads/Single Solid Yellow Line', [
    illegal('The solid yellow line is on your side. You cross it to get past a slow truck.', lines('solidYours')),
  ]),
  fact('cross-to-turn', '8.13', 'You may cross a solid yellow line to turn, but not to pass.', 'roads/Double Solid Yellow Lines', [
    mc('When may you cross a solid yellow line?', 'To turn left when it is safe', 'To pass a slow vehicle', 'To drive around heavy traffic'),
    legal('The line on your side is solid yellow. Nobody is coming, so you cross it to turn left into a driveway.'),
  ]),
  fact('double-yellow', '19.27', 'Two solid yellow lines mean no passing from either side. You may cross one set to turn left or make a U-turn.', 'roads/Double Solid Yellow Lines', [
    legal('You turn left across one set of double yellow lines to get into a driveway.', lines('doubleYellow')),
    mc('Two solid yellow lines run down the center. Who may pass?', 'Nobody', 'Drivers going uphill', 'Whoever has a clear view', lines('doubleYellow')),
  ]),
  fact('barrier', '2.3 16.17 14.4 18.25', 'Two sets of double yellow lines, two feet or more apart, count as a wall. Cross only at a marked opening.', 'roads/Double Solid Yellow Lines', [
    mc('Two sets of double yellow lines are two feet apart. How do you treat them?', 'Like a wall you may not cross', 'Like a shared left turn lane', 'Like one set, so you may turn left across them', lines('barrier')),
    illegal('The road is empty, so you make a U-turn across these lines.', lines('barrier')),
  ]),
  fact('broken-white', '3.14 17.7 15.6', 'Broken white lines separate lanes going your way. Cross them when it is safe.', 'roads/Broken White Lines', [
    mc('When may you cross a broken white line?', 'When it is safe to change lanes', 'Only to leave the freeway', 'Never, if other cars are near', lines('dashedWhite')),
    legal('You signal, check your blind spot, and cross this line into the next lane.', lines('dashedWhite')),
  ]),
  fact('solid-white', '1.20 12.34', 'A solid white line separates lanes going the same way, or marks the edge of the road. Do not cross it unless you must avoid a hazard.', 'roads/Single Solid White Line', [
    mc('Which line can run between two lanes that go the same way?', 'A solid white line', 'A solid yellow line', 'A double yellow line'),
  ], { note: 'The handbook covers the lane part. The edge of the road and the hazard part come from the practice tests.' }),
  fact('right-edge', '9.32', 'A solid white line marks the right edge of the road.', '', [
    mc('What marks the right edge of the road?', 'A solid white line', 'A broken white line', 'A solid yellow line'),
  ], { extra: true }),
  fact('edge-slant', '11.13', 'An edge line that slants toward the middle means the road gets narrower.', '', [
    mc('The white edge line ahead slants toward the center of the road. What does that mean?', 'The road gets narrower', 'You must turn right', 'A passing lane begins'),
  ], { extra: true }),
  fact('exit-lane', '14.27 15.5', 'Thick broken white lines mean your lane is about to exit or end.', 'roads/End of Lane Markings', [
    mc('You are in the far right freeway lane, next to these thick white dashes. What do they tell you?', 'Your lane will soon exit or end', 'You are in the carpool lane', 'Slow vehicles must use this lane', lines('exitLane')),
  ]),
  fact('bike-line', '18.11', 'A bike lane is marked with a white line, solid or broken.', 'roads/Bicycle Lanes', [
    mc('What separates a bike lane from the car lanes?', 'A solid or broken white line', 'A solid yellow line', 'Two yellow lines'),
  ]),
  fact('bike-lane-200', '3.15 14.18 4.15 6.23 10.18 11.22', 'To turn right, you may drive in the bike lane for the last 200 feet before the corner.', 'roads/Bicycle Lanes', [
    dial('You want to turn right. How close to the corner must you be before you enter the bike lane?', 200, 'feet', [50, 500, 50], [100, 400]),
    illegal('The bike lane is empty, so you use it to get past a line of stopped cars.'),
    mc('When may you drive in a bike lane?', 'Within 200 feet of a right turn', 'When you go under 15 mph', 'When there are no bicycles in it'),
    legal('Your corner is 150 feet away. You check for bicycles and move into the bike lane to turn right.'),
  ]),
  fact('bike-lane-turn', '13.31', 'Before a right turn, check for bicycles and move into the bike lane. Do not turn across it.', 'roads/Right Turns', [
    mc('There is a bike lane on your right and you want to turn right. What is the correct way?', 'Check for bicycles, then move into the bike lane', 'Stay in your lane and turn across the bike lane', 'Stop in your lane until the bike lane ends'),
  ]),
  fact('sharrow', '13.34', 'A bicycle with two arrows above it means bicycles and cars share the lane.', 'roads/Bicycle Lanes', [
    mc('What does this marking in your lane mean?', 'Bicycles and cars share this lane', 'Only bicycles may use this lane', 'A bike path crosses ahead', lines('sharrow')),
  ]),
  fact('center-turn', '19.36 7.19', 'Move fully into the center lane before you turn left. Drive in it for 200 feet at most, and never use it to pass.', 'roads/Center Left Turn Lanes', [
    mc('You want to turn left on a road like this one. What do you do first?', 'Move completely into the center lane', 'Stay in your lane and turn from there', 'Stop with half your car in the center lane', lines('centerTurn')),
    dial('How far may you drive in a center left turn lane?', 200, 'feet', [50, 500, 50], [100, 300], lines('centerTurn')),
  ]),
  fact('carpool', '16.34 1.1 7.28', 'A white diamond on the road or on a sign marks a carpool lane.', 'roads/Carpool/High-Occupancy Vehicle (HOV) Lanes', [
    mc('A white diamond is painted on the left lane. Who is that lane for?', 'Carpools and other allowed vehicles', 'Large trucks and buses only', 'Drivers who want to go faster', lines('hov')),
    mc('The lane with the diamond is empty and you are alone in your car. May you use it?', 'No, you need more people in the car', 'Yes, as long as it is empty', 'Yes, but only to pass a slower car', lines('hov')),
  ]),
  fact('hov-name', '2.30', 'HOV stands for high-occupancy vehicle: one with several people in it.', 'roads/Carpool/High-Occupancy Vehicle (HOV) Lanes', [
    mc('What does HOV stand for?', 'High-Occupancy Vehicle', 'Heavy or Oversize Vehicle', 'Highway-Only Vehicle'),
  ]),
  fact('hov-why', '9.14 10.11', 'Carpool lanes move more people in the same road space.', '', [
    mc('Why do highways have carpool lanes?', 'To move more people in the same space', 'To let police and officials go faster', 'To keep trucks away from cars'),
  ], { extra: true }),
  fact('lane-one', '11.32', 'The Number 1 Lane is the left, or fast, lane.', 'roads/Choosing a Lane', [
    mc('Which lane is the Number 1 Lane?', 'The left lane', 'The right lane', 'The lane for carpools'),
  ]),
  fact('painted-arrow', '10.9', 'Arrows painted on your lane are orders. Go the way they point.', '', [
    mc('Your lane has a right turn arrow painted on it. What does that mean?', 'You must turn right', 'You may turn right or go straight', 'You must stop, then turn right'),
  ], { extra: true }),
  fact('turnout', '12.3', 'Driving slowly on a two-lane road with five or more vehicles behind you? Use the next turnout.', 'roads/Turnout Areas or Lanes', [
    dial('You are driving slowly on a narrow road where passing is unsafe. How many vehicles behind you means you must use a turnout?', 5, 'vehicles', [1, 10, 1], [3, 8]),
  ]),
])

export const turns = group('turns', 'Turns, U-turns and signals', 'Which lane, which way, and when to signal', [
  fact('signal-100', '2.10 10.27 16.11 20.18 5.25', 'Signal for at least 100 feet before you turn.', SIGNAL, [
    dial('How far before a turn must you start to signal?', 100, 'feet', [50, 500, 50], [50, 250]),
    mc('You are about to turn and nobody is around. Do you signal?', 'Yes, every time', 'No, nobody is there to see it', 'Only if it is dark'),
  ]),
  fact('signal-hold', '16.25 20.25', 'Keep your signal on through the whole turn, so others know what you are doing.', '', [
    mc('Why keep your signal on during the whole turn?', 'So others know what you are doing', 'So your brake lights stay on', 'So you have the right-of-way'),
  ], { extra: true }),
  fact('signal-when', '6.19', 'Signal for every turn and lane change, and when you enter or leave a highway.', SIGNAL, [
    mc('When should you use your turn signals?', 'For turns, lane changes and highway exits', 'For turns, but not for lane changes', 'Only when another car is close behind you'),
  ]),
  fact('signal-curb', '2.17 5.35', 'Signal when you pull up to a curb and when you pull away from it.', SIGNAL, [
    mc('You park at a curb and leave an hour later. When do you signal?', 'When pulling in and when pulling out', 'When pulling in, but not when pulling out', 'When pulling out, but not when pulling in'),
  ]),
  fact('signal-left-lane', '4.8', 'Signal before you reach the intersection. Keep your wheels straight while you wait.', 'roads/Left Turns', [
    mc('You enter a left turn lane and cars are coming toward you. What should you do?', 'Signal before you reach the intersection', 'Turn your wheels left so you are ready', 'Move to the right side of the lane'),
  ]),
  fact('hand-left', '3.10', 'Arm straight out means a left turn.', SIGNAL, [
    mc('This driver is using a hand signal. What comes next?', 'A left turn', 'A right turn', 'A stop', hand('left')),
  ]),
  fact('hand-right', '4.34', 'Arm bent up means a right turn.', SIGNAL, [
    mc('This driver is using a hand signal. What comes next?', 'A right turn', 'A left turn', 'A stop', hand('right')),
  ]),
  fact('hand-stop', '1.4', 'Arm down means slowing or stopping.', SIGNAL, [
    mc('This driver is using a hand signal. What comes next?', 'Slowing or stopping', 'A left turn', 'A right turn', hand('stop')),
  ]),
  fact('right-turn-lanes', '15.26 20.24 20.3', 'Start and finish a right turn in the lane next to the right edge.', TURNS, [
    mc('You turn right onto a two-way street with two lanes going your way. Which lane do you end in?', 'The one closest to the curb', 'The one closest to the center', 'Whichever one is free'),
    illegal('The road has two lanes going your way. You turn right from the lane next to the center line.', { why: 'Right turns begin and end in the lane closest to the right edge, unless signs or arrows say otherwise.' }),
  ]),
  fact('right-turn-slow', '12.19 20.9', 'Slow down for a right turn, and stop if you need to. A full stop is not always required.', 'roads/Right Turns', [
    mc('Your light is green and you want to turn right. What do you do?', 'Slow down, stop if needed, then turn', 'Come to a full stop every time', 'Signal and turn right away'),
  ]),
  fact('left-turn-lane', '19.31', 'Start a left turn from the far left lane, or from a lane marked for left turns.', TURNS, [
    mc('Where should you start a left turn?', 'In the far left or marked left turn lane', 'In any lane, if you signal early enough', 'In the lane with the fewest cars'),
  ]),
  fact('left-from-one-way', '6.5 19.19 7.4 18.17', 'Turning left from a one-way street? Start in the lane next to the left curb.', TURNS, [
    mc('You are on a one-way street with three lanes and want to turn left. Where do you start?', 'In the lane next to the left curb', 'In the middle lane', 'In any lane, if it is clear'),
    illegal('At a four-way crossing you are in the middle lane of a one-way street, and no arrows are painted. The left lane is open, but you turn left from where you are.'),
  ]),
  fact('left-on-red', '18.29 2.32 20.2 17.35 8.34', 'Left on red is legal only from a one-way street onto a one-way street. Stop first. Check that no sign forbids it.', 'roads/Left Turn Against a Red Light', [
    mc('Where may you turn left on a red light?', 'From a one-way onto a one-way street', 'From a two-way onto a one-way street', 'From a one-way onto a two-way street'),
    legal('No sign forbids it. You stop at a red light, yield, and turn left from one one-way street onto another.'),
  ]),
  fact('one-way-left', '1.27 3.4', 'Turn left onto a one-way street only if its traffic moves to the left.', TURNS, [
    mc('You are on a one-way street and want to turn left onto another one. When may you?', 'When traffic on that street moves left', 'When traffic on that street moves right', 'Only when a sign says you may'),
  ]),
  fact('before-left', '20.1', 'Before a left turn, signal early and check for signs that forbid it.', 'roads/Left Turns', [
    mc('What should you do before any left turn?', 'Signal early and check that it is allowed', 'Flash your lights at oncoming cars', 'Swing to the right to make room'),
  ]),
  fact('wheels-straight', '9.24 13.1 3.17', 'Keep your wheels straight while you wait to turn left. Then a hit from behind cannot push you into oncoming traffic.', 'roads/Left Turns', [
    mc('Why keep your wheels straight while you wait to turn left?', 'A hit from behind could push you into oncoming cars', 'It turns your signal off at the right moment', 'It lets the drivers behind you pass on the right'),
    mc('When should your front wheels not point straight ahead?', 'When you park on a hill', 'When you wait to turn left', 'When you park on a flat street'),
  ]),
  fact('u-turn-ok', '5.8', 'You may make a U-turn across a double yellow line. It must be safe, and no sign may forbid it.', UTURN, [
    legal('No sign forbids it and the way is clear. You make a U-turn across a double yellow line.'),
  ]),
  fact('u-turn-home', '13.8 20.4', 'On a residential street you may make a U-turn if no vehicle is coming within 200 feet.', UTURN, [
    dial('You want to make a U-turn on a street of houses. How far away must vehicles that are coming be, at least?', 200, 'feet', [50, 500, 50], [100, 400]),
  ]),
  fact('u-turn-business', '19.20', 'In a business district, make a U-turn only at an intersection or a marked opening. Check that no sign forbids it.', UTURN, [
    mc('You are in a business district. Where may you make a U-turn?', 'At an intersection, if no sign forbids it', 'Nowhere, because it is always illegal', 'Anywhere, if no cars are coming'),
    legal('You are in a business district. You make a U-turn at an intersection that has no sign against it.'),
  ], { note: 'The practice site marks "always illegal" as right. California Vehicle Code 22102 allows it at an intersection or at an opening in a divided highway.' }),
  fact('u-turn-divided', '11.17', 'On a divided highway, make a U-turn only through an opening in the divider.', UTURN, [
    mc('Which of these U-turns is legal?', 'Through an opening in a divided highway', 'Across two sets of double yellow lines', 'At a curve where you can see 150 feet'),
    legal('The highway is divided. You make a U-turn through a marked opening in the divider.'),
  ]),
  fact('hand-over-hand', '4.3', 'Use hand-over-hand steering when you park, turn at low speed or recover from a skid.', 'intro/Hand-Over-Hand Steering', [
    mc('When is hand-over-hand steering the right method?', 'Parking and sharp, slow turns', 'Driving fast on the freeway', 'Changing lanes in heavy traffic'),
    mc('Your car slides on ice. Which steering method does the handbook give for getting out of the skid?', 'Hand-over-hand', 'One hand at the top', 'Both hands still'),
  ]),
  fact('roundabout-left', '1.25', 'To turn left in a roundabout with two lanes, enter in the left lane.', 'laws/Roundabouts', [
    mc('A roundabout has two lanes and you want to turn left. Which lane do you enter?', 'The left lane', 'The right lane', 'Either lane'),
  ]),
  fact('roundabout-way', '2.5', 'Drive counterclockwise, to the right of the island. Yield to traffic already inside.', 'laws/Roundabouts', [
    mc('Which way do you drive in a roundabout?', 'To the right of the island', 'To the left of the island', 'Whichever way is shorter'),
    order('Put a roundabout in order.', ['Slow down as you approach', 'Yield to traffic already inside', 'Enter to the right', 'Signal and exit']),
  ]),
])

export const first = group('first', 'Who goes first', 'Right-of-way at corners, driveways and sirens', [
  fact('tie-right', '3.3 13.24 16.1', 'If you arrive at the same time, the one on the right goes first.', CROSS, [
    tap('You both arrive at the same moment. Tap who goes first.', TIE, 'red', { why: 'It is a tie, and red is on your right.' }),
    mc('You and a driver on your left reach a four-way stop at the same time. Who goes first?', 'You', 'The driver on your left', 'Whoever signals first', { why: 'You are on that driver\'s right, so you go first.' }),
  ]),
  fact('first-come', '2.36 9.22 12.4', 'With no signs, whoever gets there first goes first. Slow down and let anyone in the intersection clear it.', CROSS, [
    tap('No signs here, and blue arrived before you. Tap who goes first.', FIRST, 'blue', { why: 'Arriving first comes before everything else. The rule about the right only settles a tie.' }),
    mc('An intersection has no signs or signals. A bicycle got there before you. Who goes first?', 'The bicycle', 'You, because cars go before bicycles', 'Whoever is on the left'),
  ]),
  fact('t-road', '6.18', 'No signs at a T intersection? Traffic on the road that goes straight through goes first.', CROSS, [
    tap('No signs at this T intersection. Tap who goes first.', TEE, 'red'),
    mc('Two roads meet in a T with no signs. Who goes first?', 'Traffic on the road that goes through', 'Traffic on the road that ends', 'Whoever is turning'),
  ]),
  fact('already-in', '11.30', 'Traffic already in the intersection goes before you.', CROSS, [
    mc('A car is already in the intersection when you arrive. Who has the right-of-way?', 'The car in the intersection', 'You, if you are going straight', 'Whoever is on the bigger road'),
  ]),
  fact('left-yields', '5.3 15.25 8.24 20.17', 'When you turn left, oncoming traffic and people on foot go first.', CROSS, [
    tap('You want to turn left. Tap who goes first.', LEFT, 'blue'),
    mc('You are turning left at a corner. Who must you let go first?', 'Oncoming vehicles and people crossing', 'Only oncoming trucks and buses', 'Nobody, once your light is green'),
  ]),
  fact('driveway', '1.35 8.29', 'Leaving a driveway or parking lot, you yield to everyone on the road and the sidewalk.', CROSS, [
    mc('You are pulling out of a parking lot onto the street. Who goes first?', 'Everyone already on the road or sidewalk', 'You, if you have waited long enough', 'Only vehicles coming from the left'),
  ]),
  fact('steep-road', '16.13', 'On a steep road too narrow to pass, the driver facing downhill backs up.', 'laws/Mountain Roads', [
    tap('The road is too narrow for both. Tap who has the right-of-way.', { k: 'hill', order: ['up', 'down'] }, 'up', { why: 'The car facing downhill has more control when it backs up, so it gives way.' }),
    mc('Two cars meet on a steep road too narrow to pass. Who must give way?', 'The one facing downhill', 'The one facing uphill', 'The one with fewer passengers'),
  ]),
  fact('never-assume', '4.14', 'Never count on another driver to give you the right-of-way.', 'laws/Right-of-Way Rules: Who Goes First?', [
    mc('You have the right-of-way. What should you expect from other drivers?', 'That they may not give it to you', 'That they will always stop for you', 'That a turn signal means they will turn'),
  ]),
  fact('give-it-up', '10.3', 'Give up your right-of-way when that helps prevent a crash.', 'laws/Right-of-Way Rules: Who Goes First?', [
    mc('You have the right-of-way, but another driver is not stopping. What should you do?', 'Let them go, to avoid a crash', 'Go, because the law is on your side', 'Speed up to get through first'),
  ]),
  fact('no-sign', '17.9', 'No stop sign and no light? Still slow down and be ready to stop.', CROSS, [
    mc('You come to an intersection with no signs or lights. What do you do?', 'Slow down and be ready to stop', 'Always make a full stop', 'Keep your speed, since nothing says stop'),
  ]),
  fact('stop-where', '20.32', 'With no limit line and no crosswalk, stop at the corner, before the intersection.', 'laws/STOP Sign', [
    mc('There is a stop sign, but no limit line and no crosswalk. Where do you stop?', 'At the corner, before the intersection', 'Just past the corner, where you can see', 'Twenty feet before the corner'),
  ]),
  fact('emergency', '14.15 17.25 19.13 15.18 18.33 18.28', 'Siren or flashing lights? Pull to the right edge and stop until it has passed.', 'laws2/Emergency Vehicles', [
    mc('A fire engine comes up behind you with its siren on. What do you do?', 'Pull to the right edge and stop', 'Slow down and stay in the right lane', 'Speed up to get out of its way'),
    illegal('An ambulance with its siren on is behind you. You move to the right lane and keep driving slowly.', { why: 'Slowing down is not enough. Pull to the right edge and stop until it has passed.' }),
  ]),
  fact('siren', '16.20', 'You hear a siren but cannot see it? Pull over. Check whether it is on your street.', '', [
    mc('You hear a siren but do not see an emergency vehicle. What should you do?', 'Pull over and look for it', 'Turn onto another street', 'Keep driving until you see it'),
  ], { extra: true }),
  fact('emergency-crossing', '11.8 12.13', 'In an intersection when an emergency vehicle comes? Get through it first. Then pull right and stop.', 'laws2/Emergency Vehicles', [
    mc('You are in the middle of an intersection when an ambulance comes with its siren on. What do you do?', 'Drive through, then pull right and stop', 'Stop right there until it has passed', 'Pull to the right inside the intersection'),
    order('You are in an intersection and hear a siren behind you. Put the steps in order.', ['Drive out of the intersection', 'Pull to the right edge', 'Stop until it has passed']),
  ]),
  fact('emergency-jam', '13.6', 'Stuck in traffic with an emergency vehicle behind you? Keep moving slowly. Pull right and stop as soon as you can.', '', [
    mc('An ambulance is behind you, but cars block you on both sides. What do you do?', 'Keep moving slowly until you can pull over', 'Stop where you are and wait', 'Force your way into the next lane'),
  ], { extra: true }),
  fact('crossing-guard', '15.15 16.36', 'Obey school crossing guards at all times.', 'laws2/Around Children', [
    mc('When must you obey a school crossing guard?', 'At all times', 'Only during school hours', 'Only when you see children'),
  ]),
  fact('oncoming-left', '2.27', 'If an oncoming car turns left in front of you, slow down or stop to avoid a crash.', 'laws/Right-of-Way Rules: Who Goes First?', [
    mc('An oncoming car starts to turn left right in front of you. What do you do?', 'Slow down or stop', 'Keep your speed, because you go first', 'Honk and keep your speed'),
  ]),
  fact('pulling-out', '13.22', 'Someone is about to pull out in front of you? Slow down or stop. Use your horn.', 'intro/Using Your Horn', [
    mc('A car looks like it will pull out in front of you. What is the safest thing to do?', 'Slow down or stop, and use your horn', 'Honk and swerve into the next lane', 'Honk and keep your speed'),
  ]),
  fact('move-over', '19.1 20.5', 'For stopped vehicles with flashing or hazard lights, move over a lane and slow down. If you cannot move over safely, slow down.', 'laws2/Move Over and Slow Down', [
    mc('An emergency vehicle is stopped on the shoulder with its lights flashing. What does the law ask of you?', 'Move over if it is safe, and slow down', 'Stop behind it until it leaves', 'Keep your lane and your speed'),
    mc('Hazard lights blink on a car that stands on the shoulder ahead. What do you do?', 'Slow down and pass with care', 'Pull onto the shoulder to see what happened', 'Speed up to get past it quickly'),
  ], { note: 'The handbook lists emergency, tow and road work vehicles. Since January 1, 2026, the law covers any stopped vehicle with its hazard lights on (AB 390).' }),
])
