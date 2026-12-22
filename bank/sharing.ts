import { WALKER, dial, fact, group, illegal, legal, mc, scene, tap } from './make.ts'

const PED = 'laws/Pedestrians'
const BLIND = 'laws/Pedestrians who are Blind'
const MOTO = 'laws2/Motorcycles'
const KIDS = 'laws2/Around Children'
const TRUCK = 'laws2/Maneuvering'
const RAIL = 'laws2/Near Railroad or Light Rail Tracks'

export const people = group('people', 'Walkers, bikes and motorcycles', 'The people without a metal box around them', [
  fact('ped-crossing', '1.3 14.34', 'Stop for anyone who is crossing, and wait until they are out of your way.', PED, [
    mc('Someone steps into the crosswalk in front of you. What do you do?', 'Stop until they are across', 'Slow down and steer around them', 'Honk so they know you are there'),
  ]),
  fact('unmarked-corner', '4.21 20.33', 'People crossing at a corner go first, with or without painted lines.', 'laws/Crosswalks', [
    mc('When do people crossing at a corner have the right-of-way?', 'With or without painted lines', 'Only when lines are painted', 'Only when there is a signal'),
  ]),
  fact('no-crosswalk', '7.2 18.8 17.20', 'No crosswalk and no signal? You still stop and let people finish crossing.', PED, [
    mc('Someone is crossing your lane where there is no crosswalk. What do you do?', 'Stop and let them finish', 'Drive around them with care', 'Go on, because they should have waited'),
    illegal('Someone is crossing in the middle of the block, where there is no crosswalk. You drive around them.'),
  ]),
  fact('midblock', '20.21', 'A crosswalk in the middle of a block works like any other. The person crossing goes first.', 'laws/Crosswalks', [
    mc('A crosswalk is in the middle of the block, not at a corner. Someone is on it. Who goes first?', 'The person crossing', 'You, because it is not a corner', 'Whoever got there first'),
  ]),
  fact('green-ped', '5.33 19.18', 'A green light does not beat a person who is still crossing.', 'laws/Solid Green Light', [
    mc('Your light turns green while someone is still in the street. What do you do?', 'Wait until they have crossed', 'Go, if they are not in your lane', 'Go, because you have the green light'),
  ]),
  fact('red-ped', '15.19 6.1', 'Stop for people even when they cross against the light or without looking.', PED, [
    mc('Your light is green, but people are crossing against their red light. What do you do?', 'Stop and let them cross', 'Go with care, because it is your turn', 'Honk and keep moving'),
  ]),
  fact('turning-ped', '12.1', 'When you turn, people crossing go before you.', PED, [
    tap('You are turning right. Tap who goes first.', WALKER, 'ped'),
  ]),
  fact('stopped-car', '4.12 20.26 17.21', 'Never pass a car that has stopped at a crosswalk. It may be hiding someone.', PED, [
    illegal('The car in the next lane has stopped at a crosswalk. You see nobody, so you drive past it.'),
    mc('The driver ahead stops at a crosswalk. What do you do?', 'Stop too, until people have crossed', 'Change lanes and pass it with care', 'Pass it at 10 mph or less'),
  ]),
  fact('eye-contact', '20.8', 'If someone on foot makes eye contact, they are ready to cross. Yield to them.', PED, [
    mc('Someone at the curb looks you in the eye. What should you take it to mean?', 'They are ready to cross, so yield', 'They want you to go first', 'They are waiting for a ride'),
  ]),
  fact('ped-duty', '16.35', 'People on foot have rules too: obey walk signals and look both ways.', PED, [
    mc('What must people on foot do?', 'Obey walk signals and look both ways', 'Wave at drivers before they cross', 'Wait until every car has stopped'),
  ]),
  fact('blind', '3.32 19.10 10.6 19.29', 'A white cane or a guide dog means the person is blind. They always go first.', BLIND, [
    mc('A person with a white cane wants to cross. Who goes first?', 'They do, at all times', 'You do, if they are still on the curb', 'Whoever reached the corner first'),
    mc('What does a white cane or a guide dog tell you?', 'The person is blind', 'The person is deaf', 'The person directs traffic'),
  ]),
  fact('blind-wait', '20.34', 'Stop until a blind person is well clear of the road. Do not honk.', BLIND, [
    mc('A person with a guide dog is crossing in front of you. How long do you wait?', 'Until they are well clear of the road', 'Until they reach the next lane', 'Until you have honked to let them know'),
  ]),
  fact('cane-in', '9.2', 'If a blind person pulls in the cane and steps back, you may go.', BLIND, [
    mc('A blind person at the corner pulls in their cane and steps back. What does it mean?', 'You may go', 'They are about to cross', 'They need you to honk'),
  ]),
  fact('quiet-cars', '2.24', 'Hybrid and electric cars are almost silent, so people may not hear you coming.', BLIND, [
    mc('Why are hybrid and electric cars a risk for people on foot?', 'They make almost no sound', 'They take longer to stop', 'They have different speed limits'),
  ]),
  fact('bike-rights', '9.33', 'Bicyclists have the same rights and duties as drivers.', 'laws2/Bicycles', [
    mc('What rights do bicyclists have on the road?', 'The same rights and duties as drivers', 'Rights only inside a bike lane', 'Fewer rights than drivers'),
  ]),
  fact('bike-left', '1.30', 'A bicyclist may use the left lane to turn left.', 'laws2/Bicyclist Responsibilities', [
    legal('A bicyclist ahead of you signals and moves into the left turn lane.'),
  ]),
  fact('bike-edge', '7.14 16.14', 'Bicyclists ride with traffic, near the right edge of the road.', 'laws2/Bicyclist Responsibilities', [
    mc('There is no bike lane. Where should a bicyclist ride?', 'Near the right edge, going with traffic', 'Near the left edge, facing traffic', 'In the middle of the road'),
  ]),
  fact('bike-night', '12.27', 'At night a bicycle needs a red reflector or red light on the back that can be seen from 500 feet.', 'laws2/Bicycling at Night', [
    dial('From how far away must a bicycle\'s rear red reflector be visible at night?', 500, 'feet', [100, 1000, 100], [100, 800]),
  ]),
  fact('pass-bike', '2.21 5.34 8.20 15.8', 'Leave at least three feet when you pass a bicycle. If you cannot, wait behind it.', 'laws2/Passing a Bicyclist', [
    dial('How much space must you leave when you pass a bicycle, at least?', 3, 'feet', [1, 10, 1], [1, 6]),
    illegal('A bicycle is at the right edge of your lane. You squeeze past with one foot of space.'),
    mc('You cannot give a bicyclist three feet of space. What do you do?', 'Stay behind until you can', 'Honk, then pass', 'Pass at a very low speed'),
  ]),
  fact('moto-lane', '1.7', 'A motorcycle has the right to the whole lane.', MOTO, [
    mc('How much of a lane may a motorcycle use?', 'All of it', 'The right half', 'Only the middle'),
  ]),
  fact('moto-rights', '4.17', 'Motorcyclists have the same rights and duties as other drivers.', MOTO, [
    mc('Which of these is true about motorcyclists?', 'They have the same rights as other drivers', 'They must ride slower than the cars', 'Wind and rain affect them less than cars'),
  ]),
  fact('helmet', '2.22', 'Every motorcycle rider in California must wear an approved helmet.', '', [
    mc('What must every motorcycle rider wear?', 'An approved helmet', 'A bright vest', 'Gloves and boots'),
  ], { extra: true }),
  fact('moto-look', '3.26', 'Motorcycles are small and easy to miss. Look twice before you turn.', MOTO, [
    mc('Why look carefully for motorcycles before you turn?', 'They are small and easy to miss', 'They always have the right-of-way', 'They cannot slow down in time'),
  ]),
  fact('car-door', '13.26', 'When a car has just parked, expect its door to open.', '', [
    mc('A car has just parked ahead of you. What should you expect?', 'The door may open in front of you', 'The driver will wait until you pass', 'The car will pull out again'),
  ], { extra: true }),
  fact('near-kids', '11.3', 'Take extra care near schools and playgrounds.', KIDS, [
    mc('Where should you be extra careful, even at a low speed?', 'Near schools and playgrounds', 'On wide roads with no traffic', 'On one-way streets'),
  ]),
])

export const big = group('big', 'Trucks, buses and trains', 'They are bigger than you, and they cannot stop', [
  fact('school-bus', '1.9 3.20 2.35 5.31', 'Stop for a school bus with flashing red lights. Stay stopped until the lights go off.', KIDS, [
    mc('This school bus is flashing its red lights. How long must you stop?', 'Until the red lights stop flashing', 'Until the last child has left the bus', 'For three seconds, then go with care', scene({ k: 'bus', divided: false })),
    illegal('A school bus is flashing red. The children have all left, so you drive past slowly.'),
  ]),
  fact('school-bus-divided', '4.4', 'You do not need to stop if the bus is on the other side of a divided or multilane highway.', KIDS, [
    legal('The bus is flashing red on the other side of a divided highway. You keep driving.', scene({ k: 'bus', divided: true })),
  ]),
  fact('school-bus-fine', '10.25', 'Passing a school bus that is flashing red can cost up to $1,000 and your license for a year.', KIDS, [
    mc('What can happen if you do not stop for a school bus that is flashing red?', 'Up to a $1,000 fine and a one-year suspension', 'Up to a $1,000 fine and certain jail time', 'A six-month suspension and no fine'),
  ]),
  fact('safety-zone', '18.24', 'Never drive through a safety zone, even when it is empty.', 'laws2/Buses, Streetcars, Trolleys', [
    mc('A safety zone is marked for people waiting for a streetcar. When may you drive through it?', 'Never', 'When it is empty', 'When no streetcar is there'),
  ]),
  fact('streetcar-10', '15.20', 'When a bus or streetcar is stopped at a safety zone or a traffic light, pass it at 10 mph at most.', 'laws2/Buses, Streetcars, Trolleys', [
    dial('A streetcar is stopped at a safety zone. What is the fastest you may pass it?', 10, 'mph', [5, 40, 5], [15, 20]),
  ]),
  fact('light-rail', '7.27', 'Light rail trains can interrupt traffic lights, so watch the signals closely.', 'laws2/Light Rail Vehicles', [
    mc('Why watch the signals closely near light rail trains?', 'Trains can interrupt the traffic lights', 'Trains must stop at every green light', 'Cars may turn in front of trains'),
  ]),
  fact('no-zone', '1.6 5.2', 'A No Zone is a place where the truck driver cannot see you. If you cannot see the mirrors, they cannot see you.', 'laws2/Blind Spots (the No Zone)', [
    tap('Tap the only car this truck driver can see.', { k: 'truck' }, 'seen'),
    mc('How can you tell that a truck driver cannot see you?', 'You cannot see the truck\'s side mirrors', 'You are more than ten feet behind it', 'You are near its left front wheel'),
  ]),
  fact('leave-no-zone', '14.3', 'Do not stay beside a truck or close behind it.', TRUCK, [
    mc('How do you keep out of a truck\'s blind spots?', 'Do not stay beside it or close behind it', 'Drop back until you are right behind it', 'Honk each time you come up to it'),
  ]),
  fact('truck-tailgate', '3.23', 'Right behind a truck, the driver cannot see you and you cannot see the road.', TRUCK, [
    mc('Why is tailgating a truck so dangerous?', 'The driver cannot see you back there', 'Trucks must swing wide to turn', 'Trucks have more mirrors than cars'),
  ]),
  fact('truck-space', '10.33 8.5', 'Stay farther behind a truck than behind a car, so you can see around it.', TRUCK, [
    mc('Why leave extra space behind a large truck?', 'So you can see around it', 'So the wind pulls you along', 'Because trucks stop faster than cars'),
  ]),
  fact('truck-swing', '4.7 9.28 7.8', 'Long trucks swing wide to the left to make a right turn.', 'laws2/Turning', [
    mc('A long truck signals right but moves left first. What is it doing?', 'Swinging wide to turn right', 'Changing to the left lane', 'Letting you pass on the right'),
    mc('A truck ahead moves left with its right signal on. What should you do?', 'Stay back and let it finish the turn', 'Pass it quickly on the right side', 'Honk so it goes back to its lane'),
  ]),
  fact('truck-looks-slow', '2.31', 'Big trucks often look slower than they really are.', TRUCK, [
    mc('What fools many drivers about large trucks?', 'They look slower than they are', 'They have no blind spots', 'They are safest to pass on the right'),
  ]),
  fact('truck-stop', '6.7', 'Trucks take longer to stop than cars. At 55 mph a truck can need 400 feet.', 'laws2/Braking', [
    dial('A large truck is going 55 mph. How many feet can it need to stop?', 400, 'feet', [100, 700, 50], [200, 300]),
    mc('How does a large truck compare with a car going the same speed?', 'It takes longer to stop', 'It stops faster because of its brakes', 'It is easier to steer'),
  ]),
  fact('rail-flash', '11.26 1.22', 'Red lights flashing at the tracks? Stop, and wait until the flashing stops.', RAIL, [
    mc('The red lights at a railroad crossing start to flash. What do you do?', 'Stop and wait until the flashing stops', 'Cross quickly if you see no train', 'Slow down and cross with care'),
  ]),
  fact('rail-gates', '5.9 17.10', 'Never drive around or under a crossing gate.', RAIL, [
    illegal('The crossing gates are down, but you see no train. You drive around them.'),
    mc('When may you drive around a lowered crossing gate?', 'Never', 'After the train has passed', 'When you cannot hear a train'),
  ]),
  fact('rail-wait', '14.12 16.24', 'Go only when the gates are up and the lights have stopped flashing.', RAIL, [
    mc('The train has passed and the gate is going up, but the lights still flash. What do you do?', 'Wait until the lights stop', 'Go, because the gate is moving', 'Go slowly and listen'),
  ]),
  fact('rail-room', '2.14 4.24 8.10', 'Never stop on the tracks. Wait until your whole car fits on the other side.', RAIL, [
    mc('Traffic is stopped just past the tracks. When do you cross?', 'When your whole car fits on the other side', 'When half of your car fits on the other side', 'Right away, if no train is coming'),
    illegal('Traffic stops while you cross the tracks. No train is in sight, so you wait there.', { why: 'You should not have started across. Go only when your whole car fits on the other side.' }),
  ]),
  fact('rail-expect', '15.24', 'Expect a train on any track at any time. If one may be coming, stop.', RAIL, [
    mc('When should you stop before railroad tracks?', 'Whenever a train may be coming', 'Only when you can see a train', 'Only when there are gates'),
  ]),
  fact('rail-pass', '10.32', 'Never pass another vehicle near a railroad crossing.', 'roads/Passing', [
    illegal('The car ahead is slow. You pass it just before the railroad tracks.', { why: 'You may not pass within 100 feet of a railroad crossing.' }),
  ]),
  fact('tow-lanes', '5.24', 'Towing? Use the far right lane or a lane marked for slower vehicles. With no marked lane and four or more lanes your way, you may use the two on the right.', 'laws2/Towing', [
    mc('You tow a trailer on a freeway with four lanes your way. No lane is marked for slower vehicles. Which lanes may you use?', 'Either of the two on the right', 'The far right lane only', 'Any lane but the carpool lane'),
  ]),
])
