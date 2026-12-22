import { dial, fact, group, illegal, legal, mc, order, road, tap, wheels } from './make.ts'

const SPEED = 'safe3/Manage Your Speed'

const RAIL = 'laws2/Near Railroad or Light Rail Tracks'
const SLOW = 'laws2/Heavy Traffic or Bad Weather'
const TAIL = 'safe/Tailgating (Following Too Closely)'
const BEHIND = 'safe/Know What is Behind You'
const PASS = 'roads/Passing'
const HOW = 'roads/How to Pass'
const LANE = 'roads/Changing Lanes'
const NOPARK = 'roads2/Illegal Parking'
const HILL = 'roads2/Parking on a Hill'
const CURB = 'roads2/Parking at Colored Curbs'
const curbs = { k: 'curbs' as const }

export const speed = group('speed', 'Speed limits', 'The numbers, and when the number is too fast', [
  fact('basic-speed', '5.28 7.5 16.21 9.35 15.16 9.25 19.4', 'The Basic Speed Law: never drive faster than is safe for current conditions. That counts whatever the sign says.', SPEED, [
    mc('What does California\'s Basic Speed Law say?', 'Never drive faster than is safe right now', 'Always drive at the posted speed limit', 'Keep up with the cars around you'),
    illegal('The limit is 55 and it is pouring. You drive 55 because the sign allows it.'),
    mc('What should decide your speed, even below the posted limit?', 'The road, the weather and the traffic', 'How late you are', 'The speed of the fastest car'),
  ]),
  fact('fog-ticket', '14.30', 'In thick fog you can be cited for driving too fast, even below the limit.', SPEED, [
    mc('The limit is 55. It is extremely foggy and you drive 45. What could you be cited for?', 'Driving too fast for conditions', 'Driving too slowly', 'Nothing, because you are under the limit'),
  ]),
  fact('ticket-at-limit', '3.33', 'Driving at the limit is still too fast when the road or the weather is bad.', SPEED, [
    mc('Can you get a speeding ticket while driving at the posted limit?', 'Yes, if conditions call for less', 'No, the limit is always legal', 'Yes, if you carry passengers'),
  ]),
  fact('slow-no-sign', '6.12', 'Slow down when conditions call for it, even where no limit is posted.', SPEED, [
    mc('Which statement about speed is true?', 'Some places call for less speed with no sign', 'With no sign posted, you may go 70 mph', 'The limit is only advice on an empty road'),
  ]),
  fact('max-65', '1.33', 'The top speed on most California highways is 65 mph.', SPEED, [
    dial('What is the top speed on most California highways?', 65, 'mph', [25, 85, 5], [55, 70]),
  ]),
  fact('flow-70', '2.15 13.20 18.19', 'If the limit is 65, you may not do 70, even if everyone else does.', SPEED, [
    illegal('The freeway limit is 65. Everyone is doing 70, so you do 70 too.'),
    mc('The limit is 65 and traffic is moving at 70. How fast may you legally go?', '65 mph', '70 mph, to match the traffic', 'Anything between 65 and 70 mph'),
  ]),
  fact('two-lane-55', '17.19', 'On a two-lane highway with no divider, the limit is 55 mph.', SPEED, [
    dial('What is the limit on a two-lane undivided highway, unless posted otherwise?', 55, 'mph', [25, 85, 5], [45, 65]),
  ]),
  fact('home-25', '4.33 18.4 19.8', 'Homes and shops: 25 mph unless a sign says otherwise.', 'laws2/Business or Residential Districts', [
    dial('There is no speed sign on this street of houses. What is the limit?', 25, 'mph', [5, 65, 5], [30, 20]),
    mc('Shops line both sides of the street and no limit is posted. How fast may you go?', '25 mph', '35 mph', '30 mph'),
  ]),
  fact('school-25', '3.8', 'Near a school with children outside, the limit is 25 mph. Some school zones post 15.', 'laws2/Around Children', [
    dial('Children are outside near a school. What is the limit, unless a lower one is posted?', 25, 'mph', [5, 65, 5], [35, 40]),
  ]),
  fact('alley-15', '5.26 8.31 15.10 12.30', 'The limit in an alley is 15 mph.', 'laws2/Alleys', [
    dial('What is the speed limit in an alley?', 15, 'mph', [5, 65, 5], [20, 25]),
    mc('You drive down an alley behind some shops. How fast may you go?', '15 mph', '20 mph', '25 mph'),
  ]),
  fact('blind-15', '19.22 11.16 14.25', 'The limit at a blind intersection is 15 mph.', 'laws2/Blind Intersections', [
    dial('What is the speed limit at a blind intersection?', 15, 'mph', [5, 65, 5], [20, 25]),
    mc('There are no stop signs, and you cannot see cross traffic until you are almost there. What is the limit?', '15 mph', '20 mph', '25 mph'),
  ]),
  fact('blind-what', '19.5', 'An intersection is blind when two things are true. It has no stop signs. You cannot see cross traffic for the last 100 feet.', 'laws2/Blind Intersections', [
    mc('No stop signs, and trees hide the side street until you are almost there. What is this intersection called?', 'Blind', 'Open', 'Controlled'),
  ], { note: 'The handbook only says "no stop signs at any corner". The 100 feet comes from the Vehicle Code, and the practice tests use it.' }),
  fact('rail-15', '3.11 6.16 12.2 13.4 17.6', 'Go 15 mph at most near tracks you cannot see well. That means within 100 feet of the tracks, when you cannot see 400 feet down them both ways. It counts where there are no gates, signals or flagman.', RAIL, [
    dial('A railroad crossing has no gates or lights, and you cannot see 400 feet down the tracks. What is the limit?', 15, 'mph', [5, 65, 5], [20, 25]),
    mc('A railroad crossing has no warnings at all. How far down the tracks must you see to go faster than 15 mph?', '400 feet, both ways', '100 feet, both ways', '200 feet, one way'),
  ]),
  fact('too-slow', '12.31 17.3', 'Driving much slower than traffic can cause a crash and get you a ticket.', SLOW, [
    mc('Can driving too slowly be a problem?', 'Yes, it can cause a crash or a ticket', 'No, slower is always safer', 'Only in the carpool lane'),
  ]),
  fact('go-with-flow', '16.19 18.12', 'Go with the flow of traffic, within the limit, and pass only when you need to.', SPEED, [
    mc('Traffic is heavy. What is the safest way to drive?', 'Go with the flow and rarely pass', 'Go a little faster than everyone', 'Go a little slower than everyone'),
  ]),
  fact('slow-to-look', '20.30', 'Slowing down to look at a crash backs up traffic for everyone.', '', [
    mc('Which of these backs up traffic for no good reason?', 'Slowing down to look at a crash', 'Staying in one lane', 'Taking the bus instead of driving'),
  ], { extra: true }),
  fact('left-lane-slow', '14.31', 'If drivers behind you want to go faster, move to the right lane.', SLOW, [
    mc('You are in the left lane and cars keep passing you on the right. What should you do?', 'Move to the right lane when it is safe', 'Stay left and keep your speed', 'Pull onto the left shoulder'),
  ]),
  fact('curve-brake', '16.31', 'Brake before a sharp curve, not in the middle of it.', 'safe/Slippery Surface Skids', [
    mc('When should you brake for a sharp curve?', 'Before you enter it', 'Halfway through it', 'As you come out of it'),
  ]),
  fact('curve-why', '16.28', 'Slow down for curves, because something may be stopped where you cannot see it.', '', [
    mc('Your car can take the curve at the speed limit. Why slow down anyway?', 'A stopped car may be hidden ahead', 'The limit is always lower in curves', 'Cars behind you need time to pass'),
  ], { extra: true }),
  fact('hilltop', '2.13 18.2', 'Near the top of a hill or in a curve, slow down and stay on your side.', PASS, [
    mc('You cannot see over the top of the hill. What do you do?', 'Slow down and stay on your side', 'Turn on your high beams and keep going', 'Pass now, before you reach the top'),
  ]),
])

export const space = group('space', 'Space, scanning and tailgaters', 'Where to look and how much room to leave', [
  fact('three-seconds', '15.23', 'Stay at least three seconds behind the vehicle ahead.', TAIL, [
    dial('How many seconds should you stay behind the vehicle ahead, at least?', 3, 'seconds', [1, 10, 1], [2, 10]),
  ]),
  fact('too-close', '14.7', 'Following too closely leaves you no time to react.', TAIL, [
    mc('Which of these should you not do?', 'Follow the car ahead closely', 'Scan the road around you', 'Leave space ahead of you'),
  ]),
  fact('more-space', '13.17 12.10', 'Leave extra space on slippery roads. Leave extra space when someone tailgates you. Leave extra space when the driver behind you wants to pass.', 'safe/Slippery Roads', [
    mc('When do you need more space ahead of you than usual?', 'When the road is slippery', 'When you drive in the left lane', 'When the car ahead is small'),
  ]),
  fact('tailgated-space', '11.31 14.17 19.33', 'When someone tailgates you, open more space in front of you. Then you never have to brake hard.', TAIL, [
    mc('Someone is too close behind you. What do you do with the space in front of you?', 'Make it bigger', 'Make it smaller', 'Keep it the same'),
    mc('What should you never do when someone tailgates you?', 'Brake suddenly', 'Move to the right lane', 'Leave more space ahead'),
  ]),
  fact('tailgated-move', '18.6 18.16 11.1', 'Keep your course and speed. Then move right when it is safe, and let the tailgater pass.', TAIL, [
    mc('A driver is following you much too closely. What does California\'s handbook say to do?', 'Hold your speed, then move right when safe', 'Slow to a crawl until they go around you', 'Speed up until there is space behind you'),
    mc('Someone tailgates you on a road with two lanes going your way. What is your best move?', 'Change to the right lane and let them by', 'Stay where you are and slow to a crawl', 'Brake once, hard, so they back off'),
  ], { note: 'The practice site also accepts slowing down gradually. The handbook says to keep your speed, then move right.' }),
  fact('you-tailgate', '20.13 20.11 20.19', 'Tailgating can get you a ticket and make the driver ahead angry.', '', [
    mc('What can happen when you tailgate someone?', 'You get a ticket and an angry driver', 'You use less gas and lose nothing', 'You help traffic move faster'),
    mc('Which is true about tailgating?', 'It can make other drivers angry', 'It helps traffic flow better', 'It is fine below the speed limit'),
    illegal('At 65 mph you stay one car length behind, so nobody can cut in.', { why: 'That leaves you well under one second to react. You need at least three.' }),
  ], { extra: true }),
  fact('steady-speed', '12.14', 'A steady speed helps the driver behind you keep a safe distance.', '', [
    mc('How do you help the driver behind you keep a safe distance?', 'Drive at a steady speed', 'Drive 5 mph faster than they do', 'Touch your brakes now and then'),
  ], { extra: true }),
  fact('stop-distance', '10.30', 'The faster you go, the longer it takes to stop.', 'laws2/Braking', [
    mc('What happens to your stopping distance when you go faster?', 'It gets longer', 'It gets shorter', 'It stays the same'),
  ]),
  fact('stop-55', '9.31', 'At 55 mph a car needs about 300 feet to stop.', 'laws2/Braking', [
    dial('You are driving 55 mph. About how many feet does a car need to stop?', 300, 'feet', [50, 600, 50], [100, 250]),
  ]),
  fact('stop-35', '8.14', 'At 35 mph a car needs about 210 feet to react and stop.', '', [
    dial('You are driving 35 mph. About how many feet do you need to react and stop?', 210, 'feet', [60, 510, 30], [150, 510]),
  ], { extra: true }),
  fact('scan-10', '9.12 17.23 15.3 17.15', 'Scan the road at least 10 seconds ahead, so you see trouble early.', 'safe/Scan Your Surroundings', [
    dial('How many seconds ahead should you scan the road, at least?', 10, 'seconds', [2, 20, 2], [4, 20]),
    mc('Why look 10 seconds or more ahead of your car?', 'To spot trouble early', 'Because the law sets that number', 'To keep your eyes on one point'),
  ]),
  fact('scan-around', '7.32 13.25', 'Keep your eyes moving: ahead, to the sides and behind.', 'safe/Scan Your Surroundings', [
    mc('Where should you be looking while you drive?', 'Ahead, to the sides and behind', 'At the car right in front of you', 'At the center line'),
  ]),
  fact('mirrors-often', '8.27', 'Check your mirrors often.', BEHIND, [
    mc('Which of these is a safe habit?', 'Checking your mirrors often', 'Staring at the road straight ahead', 'Using high beams in fog'),
  ]),
  fact('check-behind', '1.29 8.28 15.7', 'Check behind you before you back up, change lanes or slow down quickly.', BEHIND, [
    mc('Which three moves need a look behind you first?', 'Backing up, changing lanes, slowing quickly', 'Going straight, speeding up, turning on lights', 'Going uphill, honking, using your wipers'),
    mc('You need to slow down quickly. Where do you look?', 'In your mirrors, at the traffic behind', 'At your speedometer', 'At the car beside you'),
  ]),
  fact('blind-spot', '9.26 10.8', 'Mirrors miss your blind spots. Turn your head and look over your shoulder.', 'safe/Blind Spots', [
    mc('How do you check your blind spot?', 'Look over your shoulder', 'Look in the side mirror', 'Look in the rearview mirror'),
  ]),
  fact('set-mirrors', '3.27', 'Adjust your mirrors before you start driving.', '', [
    mc('When should you adjust your mirrors?', 'Before you start driving', 'Once you are moving', 'At the first red light'),
  ], { extra: true }),
  fact('stagger', '6.4 10.1', 'Do not drive side by side with other cars. Move ahead or drop back.', 'safe/Know What is At Your Side', [
    mc('You are on a street with several lanes. Where is the safest place to be?', 'Ahead of or behind the other cars', 'Right beside another car', 'In the lane next to the center line'),
  ]),
  fact('middle-course', '5.1', 'With oncoming cars on your left and parked cars on your right, steer a middle course. If one side is more dangerous, give it more room.', 'safe3/Choose Between Hazards', [
    mc('Cars are coming on your left and parked cars line your right. Neither side looks worse. Where do you steer?', 'In the middle between them', 'Closer to the oncoming cars', 'Closer to the parked cars'),
  ]),
  fact('cut-in', '11.11 14.32', 'If someone cuts in front of you, first take your foot off the gas.', TAIL, [
    mc('A car cuts in right in front of you. What do you do first?', 'Take your foot off the gas', 'Brake hard and honk', 'Swerve into the next lane'),
  ]),
  fact('horn', '1.19 11.20', 'Use your horn to help prevent a crash, not to scold other drivers.', 'intro/Using Your Horn', [
    mc('When should you use your horn?', 'To help prevent a crash', 'To tell a driver they made a mistake', 'To make a slow driver hurry'),
  ]),
])

export const passing = group('passing', 'Passing, lanes and freeways', 'Moving over, moving past and moving in', [
  fact('shoulder-check', '1.13 4.27 2.34', 'Before a lane change, look over the shoulder on the side you are moving to.', LANE, [
    mc('You are moving one lane to the left. Where must you look last?', 'Over your left shoulder', 'Over your right shoulder', 'In your rearview mirror'),
    order('Put a safe lane change in order.', ['Signal', 'Check your mirrors', 'Look over your shoulder', 'Move over']),
  ]),
  fact('lane-gap', '5.17 3.22', 'Signal, check your blind spot, and wait for a safe gap before you move over.', LANE, [
    mc('You have signaled and checked your blind spot. What else do you need before you move over?', 'A safe gap in traffic', 'A wave from the other driver', 'A speed above the limit'),
  ]),
  fact('signal-5', '9.34 18.27', 'On the freeway, signal at least five seconds before you change lanes.', 'intro/Signaling', [
    dial('How many seconds should you signal before a lane change on the freeway, at least?', 5, 'seconds', [1, 10, 1], [2, 9]),
  ]),
  fact('signal-every', '18.26', 'Signal every lane change.', 'intro/Signaling', [
    mc('When do you signal a lane change on the freeway?', 'Every time', 'Only when someone is close', 'Only when you move left'),
  ]),
  fact('pass-no-assume', '14.16 2.28 8.18', 'When you pass, do not expect other drivers to make room.', PASS, [
    mc('You want to pass. What should you expect of the other driver?', 'They may not make room for you', 'They will slow down to let you in', 'They will let you in if you signal'),
    mc('You are passing a car on a two-lane road. Who must make sure there is room to get back in?', 'You', 'The driver you are passing', 'The oncoming driver'),
  ]),
  fact('signal-to-pass', '5.19', 'Signal before you pass, early enough for others to see it.', HOW, [
    mc('When do you signal if you want to pass?', 'Early, before you move over', 'Once you are beside the other car', 'After you have changed lanes'),
  ]),
  fact('pass-left', '14.5', 'As a rule, pass on the left.', HOW, [
    mc('On which side do you normally pass?', 'The left', 'The right', 'Whichever side is open'),
  ]),
  fact('pass-right', '17.12 3.31 9.16 17.36', 'You may pass on the right when the driver ahead is turning left. There must be room on the road.', HOW, [
    legal('The car ahead is waiting to turn left. There is room on the pavement, so you pass on its right.'),
    mc('When may you pass on the right on a two-lane road?', 'When the car ahead is turning left', 'When the car ahead is turning right', 'When the shoulder is wide enough'),
  ]),
  fact('off-road', '6.8 16.30', 'Never drive off the paved road to pass.', HOW, [
    illegal('The shoulder is wide and flat. You drive onto it to get past a slow truck.'),
    mc('When may you leave the paved road to pass?', 'Never', 'When the shoulder is wide', 'When the car ahead turns left'),
  ]),
  fact('no-pass', '7.7 13.9 1.26', 'Do not pass on a hill or curve you cannot see past. Do not pass within 100 feet of an intersection.', PASS, [
    dial('You may not pass within how many feet of an intersection?', 100, 'feet', [50, 500, 50], [50, 300]),
    mc('Where is passing illegal?', 'On a hill you cannot see over', 'On a one-way street', 'On a road with two lanes your way'),
  ]),
  fact('no-pass-driveway', '15.33', 'Do not pass where someone may enter or cross the road.', PASS, [
    mc('Why should you not pass near crossroads and driveways?', 'Someone may enter or cross the road', 'The speed limit is higher there', 'The lines are always solid there'),
  ]),
  fact('pass-gap', '10.19', 'To pass on a two-lane road, you need a big enough gap in oncoming traffic.', PASS, [
    mc('You want to pass on a road with one lane each way. What do you need most?', 'A big gap in oncoming traffic', 'A speed of at least 60 mph', 'A solid double yellow line'),
  ]),
  fact('pass-return', '11.2', 'Move back only when you can see the car you passed in your rearview mirror.', '', [
    mc('You have passed a car. When is it safe to move back?', 'When you see it in your rearview mirror', 'When you are level with its front bumper', 'When its driver flashes the headlights'),
  ], { extra: true }),
  fact('being-passed', '12.22', 'When someone passes you, hold your lane position and your speed.', 'roads/Being Passed', [
    mc('Another driver is passing you. What does California\'s handbook tell you to do?', 'Hold your position and your speed', 'Speed up to end it sooner', 'Slow down and move to the shoulder'),
  ], { note: 'The practice site says to keep to the right side of your lane. The handbook says to hold your lane position and speed.' }),
  fact('weaving', '9.19 10.14 19.26', 'Weaving and constant passing make a crash more likely.', LANE, [
    mc('Which habit makes a crash more likely?', 'Changing lanes again and again to pass', 'Looking over your shoulder', 'Looking far down the road'),
    mc('What do you gain by weaving through traffic?', 'A higher chance of a crash', 'A much shorter trip', 'More space around your car'),
  ]),
  fact('enter-gap', '1.16 19.35', 'When you pull out from a stop, wait for a gap big enough to get up to speed. Nobody has to make room for you.', 'roads/Crossing or Entering Traffic', [
    mc('You are pulling into traffic from a full stop. What do you need?', 'A gap big enough to get up to speed', 'Another driver to wave you in', 'Two cars to pass by first'),
  ]),
  fact('merge-speed', '10.10 12.18 19.6', 'Enter a freeway at or near the speed of its traffic.', 'roads/Merging', [
    mc('How fast should you be going when you join the freeway?', 'Close to the speed of freeway traffic', '10 to 15 mph slower than the traffic', 'As fast as your car can go'),
    mc('Freeway traffic is moving at 60 mph. How fast should you be at the end of the on-ramp?', 'About 60 mph', 'About 45 mph', 'About 30 mph'),
  ]),
  fact('merge-gap', '16.16', 'On the ramp, adjust your speed to fit a gap, then merge.', 'roads/Merging', [
    mc('You are on an on-ramp and see a gap coming. What do you do?', 'Adjust your speed and merge into it', 'Stop at the end of the ramp and wait', 'Slow to 25 mph before you merge'),
  ]),
  fact('make-room', '17.26', 'Cars joining from the right? Move one lane left if it is clear.', 'safe/Know What is At Your Side', [
    mc('Cars are joining the highway from the right. How can you make it easier for everyone?', 'Move one lane left when it is clear', 'Speed up and stay beside them', 'Hold your lane and honk'),
  ]),
])

export const park = group('park', 'Parking and backing up', 'Curbs, hills, hydrants and reverse gear', [
  fact('hydrant', '14.6 17.28 15.28 20.10 20.22', 'Never park within 15 feet of a fire hydrant.', NOPARK, [
    dial('How far from a fire hydrant must you park, at least?', 15, 'feet', [5, 50, 5], [10, 30]),
    illegal('You park 10 feet from a fire hydrant and run into a shop for two minutes.'),
  ]),
  fact('fire-station', '20.35', 'Never park within 15 feet of a fire station driveway.', NOPARK, [
    dial('How far from a fire station driveway must you park, at least?', 15, 'feet', [5, 50, 5], [10, 25]),
  ]),
  fact('sidewalk', '13.27', 'Never park on a sidewalk, not even with two wheels.', NOPARK, [
    illegal('The street is narrow, so you park with two wheels on the sidewalk.'),
  ]),
  fact('crosswalk-bridge', '19.25', 'Never park on a crosswalk, marked or not. Do not park on a bridge or in a tunnel unless signs allow it.', NOPARK, [
    mc('Where is parking illegal even when no sign says so?', 'On an unmarked crosswalk', 'On a street with houses', 'Along a green curb'),
  ]),
  fact('disabled-space', '14.20 15.30 10.31 19.23', 'Only people with a disabled person placard or plate may use these spaces. Nobody else may even stop there.', CURB, [
    mc('Who may park in a space with this sign?', 'People with a disabled placard or plate', 'Anyone, for a few minutes', 'Only people who use a wheelchair', road('disabled')),
    illegal('Nobody in your car has a disabled placard. Your friend runs into the shop, and you wait in the disabled space with the engine on.'),
  ]),
  fact('placard', '17.32', 'Misusing a disabled placard can bring a heavy fine, jail time and the loss of the placard.', '', [
    mc('What can happen if you misuse a disabled parking placard?', 'A heavy fine, jail, or both', 'A small fine and nothing else', 'A warning the first time'),
  ], { extra: true }),
  fact('freeway-stop', '13.29', 'Stop on a freeway shoulder only in an emergency.', NOPARK, [
    mc('When may you stop on the shoulder of a freeway?', 'Only in an emergency', 'Any time you are off the road', 'Any time your flashers are on'),
    legal('Smoke starts coming from your engine. You pull over and stop on the freeway shoulder.'),
  ]),
  fact('no-parking', '13.12 10.16', 'You may not park here. The most you may do is stop briefly to let people in or out.', NOPARK, [
    mc('What does this sign forbid?', 'Parking', 'Passing', 'U-turns', road('no-parking')),
    mc('What is the most you may do at a NO PARKING sign?', 'Stop briefly to let someone in or out', 'Leave your car for five minutes', 'Park, if you stay close by'),
  ], { note: 'The brief stop comes from the practice tests. The handbook only says never to park at this sign.' }),
  fact('no-standing', '11.28', 'You may stop only for a moment, to let people in or out.', '', [
    mc('A sign says NO STANDING. What is the most you may do?', 'Stop briefly to let people in or out', 'Wait in the car with the engine on', 'Park for up to five minutes'),
  ], { extra: true, note: 'This sign is rare in California and is not in the handbook.' }),
  fact('parking-hours', '3.12', 'Read the hours on the sign. During those hours you may not park.', NOPARK, [
    mc('It is 10 a.m. What does this sign tell you?', 'You may not park here now', 'You may park here until 5:30 p.m.', 'You need a permit to park here', road('no-parking-hours')),
  ]),
  fact('red-curb', '16.2', 'Red curb: no stopping, standing or parking.', CURB, [
    tap('Tap the curb where you may never stop, stand or park.', curbs, 'red'),
  ]),
  fact('green-curb', '18.21', 'Green curb: you may park for a limited time.', CURB, [
    tap('Tap the curb where you may park for a limited time.', curbs, 'green'),
  ]),
  fact('downhill-curb', '4.2 14.13 7.29', 'Downhill with a curb: turn your wheels right, into the curb.', HILL, [
    wheels('You park downhill next to a curb. Turn the wheels.', 'down', true),
    mc('You park facing downhill next to a curb. Where do your front wheels point?', 'Into the curb', 'Away from the curb', 'Straight ahead'),
  ]),
  fact('downhill-no-curb', '6.36 20.15', 'Downhill with no curb: turn your wheels right, toward the edge of the road.', HILL, [
    wheels('You park downhill and there is no curb. Turn the wheels.', 'down', false),
    mc('You park facing downhill and there is no curb. Which way do your front wheels point?', 'Toward the side of the road', 'Toward the center of the road', 'Straight ahead'),
  ]),
  fact('uphill-no-curb', '15.2 19.34 8.7 16.4', 'Uphill with no curb: turn your wheels right, so the car would roll away from traffic.', HILL, [
    wheels('You park uphill and there is no curb. Turn the wheels.', 'up', false),
    mc('You park facing uphill and there is no curb. Which way do your front wheels point?', 'Right, toward the side of the road', 'Left, toward the center of the road', 'Straight ahead'),
  ]),
  fact('uphill-curb', '10.17 11.19', 'Uphill with a curb: turn your wheels left, away from the curb.', HILL, [
    wheels('You park uphill next to a curb. Turn the wheels.', 'up', true),
    mc('You park facing uphill next to a curb. Where do your front wheels point?', 'Away from the curb', 'Into the curb', 'Straight ahead'),
  ]),
  fact('hill-brake', '9.20 18.22 12.5', 'On any hill, set the parking brake and leave the car in park or in gear.', HILL, [
    mc('You have turned your wheels on a hill. What else must you do?', 'Set the parking brake and leave it in park', 'Leave it in neutral with the brake off', 'Turn on your hazard lights and lock it'),
    mc('Why set the parking brake when you park on a hill?', 'So the car cannot roll if something fails', 'So the engine cools down faster', 'So the front wheels stay straight'),
  ]),
  fact('back-focus', '1.2', 'Backing up needs your full attention.', 'roads2/Straight Line Backing', [
    mc('What does backing up ask of you?', 'Your full attention', 'A quick, short burst of speed', 'A steady look at your rearview mirror'),
  ]),
  fact('back-window', '2.33', 'Turn and look through the rear window while you back up.', '', [
    mc('Where should you look while you back up?', 'Through the rear window', 'Only in the rearview mirror', 'Straight ahead'),
  ], { extra: true }),
  fact('back-shoulders', '7.30 5.10', 'Look over both shoulders as you back out. Do not rely on mirrors alone.', 'safe/Blind Spots', [
    mc('You are backing out of a parking space. Where do you look?', 'Over both shoulders', 'In your side mirrors only', 'At the backup camera only'),
  ]),
  fact('back-one-hand', '6.25', 'You may steer with one hand while you turn to look behind you and back up.', 'intro/One-Hand Steering', [
    legal('You turn to look out of the rear window and steer with one hand while you back up.'),
  ]),
  fact('back-horn', '3.21', 'You do not need to honk before you back up. Look instead.', '', [
    mc('Which of these is not part of backing up safely?', 'Honking before you start', 'Checking behind the car before you get in', 'Turning to look out of the rear window'),
  ], { extra: true }),
  fact('back-walk', '4.6', 'Walk around the car before you back up. Check for children, pets and objects.', '', [
    mc('What is a smart step before you back out of a driveway?', 'Walk around the car to check for children', 'Honk twice, then back out', 'Back out fast to clear the sidewalk'),
  ], { extra: true }),
])
