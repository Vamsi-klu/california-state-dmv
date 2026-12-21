import { lines, sign, signal } from './author'
import type { Visual } from './types'

/** Exam-level questions: question, right answer, two tempting wrong answers, and why the tempting one is wrong. */
export type Hard = [q: string, right: string, w1: string, w2: string, why: string, x?: { visual: Visual }]

export const HARD: Record<string, [Hard, Hard]> = {
  /* Signs and signals */
  's-stop': [
    ['You stop behind the limit line, but a parked van blocks your view of cross traffic. What should you do next?', 'Creep forward until you can see, then go when it is clear', 'Go after three seconds, since you have already made your stop', 'Sound your horn and drive through the intersection', 'Stopping once does not give you the right to go. If you cannot see, move forward slowly until you can.'],
    ['An intersection has a stop sign and a crosswalk, but no limit line. Where must you stop?', 'Before the crosswalk', 'In the crosswalk, where you can see better', 'At the edge of the intersection', 'With no limit line, the crosswalk is the next stopping point. The edge of the intersection only counts when there is no crosswalk either.'],
  ],
  's-yield': [
    ['You reach a yield sign as a bicyclist is about to cross your path. What must you do?', 'Slow down, and stop if needed to let them pass', 'Keep going, since yield signs only cover vehicles', 'Stop completely, then go ahead of the bicyclist', 'You yield to vehicles, bicyclists and pedestrians. Stopping is not enough if you then cut in front of them.', sign('yield')],
    ['How is a yield sign different from a stop sign?', 'You stop only if there is someone to let through', 'You have the right-of-way once you slow down', 'It applies only to drivers who are turning', 'Slowing down does not give you the right-of-way. It gives you time to stop for others.'],
  ],
  's-wrongway': [
    ['You turn onto a road at night and its reflectors shine red. What is the safest thing to do?', 'Back out or turn around when it is safe', 'Stay to the right until the next intersection', 'Stop and turn off your lights until traffic passes', 'Red reflectors mean traffic is coming toward you. Going on, even slowly, keeps you in its path.'],
    ['DO NOT ENTER and WRONG WAY signs stand at the end of a freeway ramp. What do they tell you?', 'Traffic on this ramp comes toward you', 'The ramp is closed for construction', 'The ramp is for carpools only', 'These signs mark a road where you would be driving against traffic. A closed ramp has barriers and orange signs.', sign('doNotEnter')],
  ],
  's-rail': [
    ['You pass this sign. What should you do?', 'Slow down, look and listen, and be ready to stop', 'Stop at the sign, then go when it is clear', 'Keep your speed unless you hear a train', 'This is an early warning that tracks are ahead. You do not stop at the sign itself, but you must be ready to stop at the tracks.', sign('rrAdvance')],
    ['Many railroad crossings have a blue and white sign. What is it for?', 'Telling you what to do if your car stalls on the tracks', 'Showing the times when trains pass', 'Marking a crossing that is no longer used', 'It has emergency information for that crossing. Look for it if a vehicle is stuck on or near the tracks.'],
  ],
  's-school': [
    ['You pass this sign and see children waiting at a crosswalk. There is no crossing guard. What should you do?', 'Drive slowly and stop for children who are crossing', 'Keep your speed unless a guard signals you', 'Stop only if a school bus is flashing its lights', 'The sign itself means drive slowly and stop for children in the crosswalk. You do not need a guard or a bus.', sign('school')],
    ['A diamond-shaped sign warns of hazards. What does a five-sided sign tell you?', 'You are near a school', 'You are near a railroad crossing', 'You are entering a no-passing area', 'Railroad signs are round or X-shaped. Five sides always means school.'],
  ],
  's-shape': [
    ['You see a yellow diamond-shaped sign but do not know its symbol. What can you be sure of?', 'It warns of a condition or danger ahead', 'It states a rule you can be fined for breaking', 'It points to a route or a service', 'Shape tells you the type of sign. Rules come on white rectangles, and diamonds are warnings.', sign('diamond')],
    ['Which message belongs on a white rectangular sign?', 'A speed limit', 'A warning about a sharp curve', 'The distance to the next city', 'White rectangles carry rules you must obey. A curve warning would be on a yellow diamond.'],
  ],
  's-circle': [
    ['This sign is posted. Your light is green and no cars are coming. May you make a U-turn?', 'No, the sign forbids it even when the road is clear', 'Yes, a green light overrides the sign', 'Yes, if you can see 200 feet each way', 'A U-turn at a green light is legal only when no sign forbids it. The 200-foot rule does not cancel a sign.', sign('noUturn')],
    ['At an intersection with this sign, which move is allowed?', 'Going straight', 'Turning left after a full stop', 'Turning left if no cars are coming', 'The sign bans the left turn completely. Stopping first or finding a gap does not change that.', sign('noLeft')],
  ],
  's-lanesigns': [
    ['You are in the right lane and see this sign. What should you do?', 'Move left when it is safe', 'Stop and wait where the lane ends', 'Speed up to get ahead of the cars on your left', 'Your lane is about to end. Merge early into a safe gap. Racing to the end leaves you with nowhere to go.', sign('laneEnds')],
    ['You are on a highway and see this sign. What should you expect?', 'Vehicles joining your lane from the right', 'Your own lane coming to an end', 'A new lane opening on your right', 'One line joins the main arrow, so other traffic is coming into your lane. If a new lane opened, you would see two arrows side by side.', sign('merge')],
  ],
  's-roadsigns': [
    ['You have been on a one-way road and now see this sign. What changes ahead?', 'Traffic will be coming toward you', 'Two lanes will go in your direction', 'A divider will separate the two sides', 'One arrow up and one down means two-way traffic. A divided road shows a divider between the arrows.', sign('twoWay')],
    ['It is raining and you see this sign. What should you do?', 'Slow down and avoid sudden turns or stops', 'Pull over until the road is dry', 'Pump your brakes to test them', 'The road ahead gets slick when wet. Smooth, slow driving is enough. Testing your brakes there can start a skid.', sign('slippery')],
  ],
  's-red': [
    ['You stop at a solid red light to turn right. A sign says NO TURN ON RED, and the way is clear. What do you do?', 'Wait for the green light', 'Turn, since you have made a full stop', 'Turn slowly, giving way to everyone', 'Turning right on red is allowed only when no sign forbids it.'],
    ['Which of these right turns is legal?', 'At a solid red light, after stopping and yielding', 'At a red arrow, after stopping and yielding', 'At a solid red light, after slowing to walking speed', 'A red arrow never allows a turn, and slowing down is not a stop.'],
  ],
  's-redarrow': [
    ['Your lane has a red right arrow, and there is no NO TURN ON RED sign. What must you do?', 'Wait for a green light or a green arrow', 'Stop, then turn when it is clear', 'Treat it like a flashing red light', 'The arrow is its own ban. You do not need a sign to tell you not to turn.', signal('redArrow')],
    ['You want to turn right. How do a solid red light and a red arrow differ?', 'You may turn after stopping at the light, but not at the arrow', 'You may turn after stopping at either one', 'You may turn after stopping at the arrow, but not at the light', 'People mix these up because both are red. Only the round light allows a right turn after a stop.'],
  ],
  's-flashred': [
    ['You stop at a flashing red light and cross traffic is moving. When may you go?', 'When there is a safe gap', 'When the light turns green', 'As soon as cross traffic sees you', 'A flashing red works like a stop sign. It will not turn green for you, and other drivers do not have to let you in.', signal('flashRed')],
    ['Which two do you treat the same way?', 'A flashing red light and a stop sign', 'A flashing red light and a flashing yellow light', 'A flashing yellow light and a stop sign', 'Flashing red means stop first. Flashing yellow means slow down, with no stop needed.'],
  ],
  's-yellow': [
    ['The light turns yellow when you are too close to stop safely. What should you do?', 'Go through the intersection with caution', 'Brake hard, even if you stop in the crosswalk', 'Speed up as much as you can', 'Stop for yellow only if you can do it safely. If not, continue with care. A hard stop can get you hit from behind.', signal('yellow')],
    ['You approach a flashing yellow light and no one is near. What is required?', 'Slow down and go with caution', 'Stop, then go when it is clear', 'Nothing, since the road is empty', 'Only flashing red needs a stop. Flashing yellow still means slow down and be alert.', signal('flashYellow')],
  ],
  's-yellowarrow': [
    ['You are turning left on this signal and an oncoming car is going straight. Who goes first?', 'The oncoming car', 'You, because the arrow points your way', 'Whoever reached the intersection first', 'A flashing yellow arrow lets you turn, but does not protect you. Oncoming traffic still has a green light.', signal('flashYellowArrow')],
    ['You are waiting to turn left and the green arrow changes to a solid yellow arrow. What does that mean?', 'Your protected time to turn is ending', 'You must now yield but may keep turning', 'Oncoming traffic will stay stopped for you', 'A solid yellow arrow means the signal is about to change. It is the flashing one that lets you turn after yielding.'],
  ],
  's-dark': [
    ['A storm has knocked out a traffic light where a wide main road meets a side street. Who must stop?', 'Drivers from every direction', 'Only drivers on the side street', 'Only drivers who are turning left', 'The size of the road does not matter. A dead signal is a stop sign for everyone.', signal('dark')],
    ['The traffic light is out. You and a car on your right stop at the same time. You are going straight and they are turning. Who goes first?', 'The car on your right', 'You, because you are going straight', 'You, because you are on the left', 'It is now a four-way stop, and a tie goes to the driver on the right.', signal('dark')],
  ],
  's-green': [
    ['Your light turns green, but cars are stopped in the intersection ahead. When may you enter?', 'When you can get all the way across', 'As soon as the light is green', 'When there is room for half of your car', 'It is against the law to block an intersection, even if you entered on green.', signal('green')],
    ['You turn right on a green light. Someone is crossing the street you are turning into. Who goes first?', 'The pedestrian', 'You, because your light is green', 'You, if you signaled in time', 'A green light never puts you ahead of a pedestrian who is crossing.', signal('green')],
  ],

  /* Lanes and turns */
  'l-yellow': [
    ['You want to turn left into a private road across one set of double yellow lines. Is that legal?', 'Yes, when it is safe', 'No, double yellow lines may never be crossed', 'Only if there is a traffic signal', 'You may not pass across them, but you may cross one set to enter or leave a driveway or private road, or to make a U-turn.', lines('doubleYellow')],
    ['Look at the center line. You are in the yellow car. Who may pass?', 'You may, but oncoming drivers may not', 'Oncoming drivers may, but you may not', 'Drivers in both directions may', 'The line closest to you is the one that counts. Yours is broken and theirs is solid.', lines('brokenYours')],
  ],
  'l-barrier': [
    ['When may you drive across two sets of double yellow lines that are two feet apart?', 'Only at a marked opening', 'When turning left into a driveway', 'When making a U-turn on a clear road', 'Those two exceptions apply to one set of double yellow lines. Two sets are a barrier.'],
    ['You are in the yellow car and want to make a U-turn. No cars are coming. What should you do?', 'Drive on to a marked opening', 'Turn here, since the road is clear', 'Turn here if you can see 200 feet each way', 'Treat two sets of double yellow lines like a wall, however clear the road is.', lines('barrier')],
  ],
  'l-white': [
    ['You are in a carpool lane next to double solid white lines, and your exit is close. What should you do?', 'Wait until the line becomes a broken white line', 'Signal for five seconds, then cross', 'Cross quickly while the next lane is empty', 'Double solid white lines may never be crossed. Missing an exit is legal, crossing them is not.', lines('doubleWhite')],
    ['Which line separates two lanes going the same direction?', 'A broken white line', 'A broken yellow line', 'A solid yellow line', 'Yellow separates opposite directions. White separates lanes going the same way.'],
  ],
  'l-yieldline': [
    ['You reach these markings while a car is crossing ahead of you. Where should you wait?', 'Before the triangles', 'With your front wheels on the triangles', 'Past the triangles, at the edge of the other lane', 'The triangles mark the place to yield or stop, so wait behind them.', lines('yieldLine')],
    ['How do you tell a yield line from a limit line?', 'A yield line is a row of triangles, a limit line is one solid white line', 'A yield line is yellow, a limit line is white', 'A yield line runs along the lane, a limit line runs across it', 'Both are white and both run across your lane. The shape is the difference.'],
  ],
  'l-center': [
    ['Your lane is backed up. The center left turn lane is empty, and your left turn is 600 feet away. What should you do?', 'Stay in your lane until you are within 200 feet', 'Use the center lane to reach your turn', 'Use the center lane if you signal the whole way', 'You may drive in the center left turn lane for only 200 feet, signaling or not.'],
    ['You are in a center left turn lane and a car comes toward you in the same lane. What does it mean?', 'Drivers from both directions may use this lane', 'The other driver is going the wrong way', 'You entered the lane too early', 'This lane is shared by both directions. Always look for oncoming cars before you enter it.', lines('centerTurn')],
  ],
  'l-hov': [
    ['A carpool sign requires two or more people. You are alone in an ordinary car. When may you use the lane?', 'Outside the hours posted on the sign', 'When the other lanes are stopped', 'When you are only passing one car', 'The signs list the hours when carpool rules apply. Traffic jams do not suspend them.'],
    ['Who may use a carpool lane with only one person in the vehicle?', 'A motorcyclist, unless signs say otherwise', 'A driver going faster than other traffic', 'A driver who is about to exit', 'Motorcycles and vehicles with a special decal are the exceptions. Speed and exits are not.', lines('hov')],
  ],
  'l-turnout': [
    ['You drive 30 mph on a two-lane road where passing is unsafe. Five vehicles are behind you. What must you do?', 'Use the next turnout to let them pass', 'Speed up to the limit, whatever the conditions', 'Wave them past when the road looks clear', 'At five vehicles the turnout is required. Waving someone past can send them into traffic you cannot see.'],
    ['Three cars follow you on a winding two-lane road. Does the law require you to use a turnout?', 'No, it is required at five or more', 'Yes, it is required at three or more', 'Yes, whenever anyone is behind you', 'It is polite to let them pass, but the law starts at five.'],
  ],
  'l-bikelane': [
    ['Your right turn is 400 feet ahead and there is a bike lane beside you. What should you do?', 'Stay out of the bike lane until you are within 200 feet', 'Move into the bike lane now', 'Stay out of the bike lane and turn across it', 'Entering early is illegal, and turning across the lane can hit a bicyclist beside you. Merge in within 200 feet.'],
    ['Which use of a bike lane is legal?', 'Entering it 150 feet before a right turn', 'Driving in it for a block to avoid traffic', 'Using it to get around a car turning left', '150 feet is inside the 200-foot limit for turning. Getting around traffic is never a reason.'],
  ],
  'l-change': [
    ['You have signaled, and your mirrors show the next lane is clear. What should you do before moving over?', 'Look over your shoulder toward that lane', 'Slow down by at least 5 mph', 'Tap your horn to warn other drivers', 'Mirrors miss your blind spot. You do not need to slow down if there is enough space.'],
    ['You must cross three freeway lanes to reach your exit. What is the safest way?', 'One lane at a time, signaling and checking each time', 'All three lanes in one smooth move', 'Slow down in your lane until all three are clear', 'Each lane has its own blind spot. Slowing down on a freeway creates a new danger behind you.'],
  ],
  'l-signal': [
    ['You will turn into a driveway just past an intersection. When should you signal?', 'When you are almost through the intersection', '100 feet before the intersection', 'After you have passed the driveway entrance', 'Signaling earlier tells other drivers you are turning at the intersection.'],
    ['Your turn signals have failed and you want to turn right. Which hand signal do you use?', 'Left arm out, bent up at the elbow', 'Left arm straight out', 'Left arm out, bent down at the elbow', 'Straight out means left. Bent down means slowing or stopping. Bent up means right.'],
  ],
  'l-right': [
    ['You turn right onto a road with two lanes in your direction. Both are empty. Where should you finish?', 'In the lane next to the right edge', 'In whichever lane you prefer', 'In the left lane, then move right', 'A right turn begins and ends in the lane closest to the right edge, even when the road is empty.'],
    ['You are in a dedicated right turn lane that does not merge. Traffic going straight has a red light. No sign or signal controls your lane. What may you do?', 'Turn without stopping, yielding to pedestrians', 'Turn only after a complete stop', 'Turn without stopping, since pedestrians must wait', 'The red light is for drivers going straight. Pedestrians in the crosswalk still go first.'],
  ],
  'l-left': [
    ['You turn left from a two-way street onto a one-way street with three lanes. Where may you finish?', 'In any lane that is open', 'Only in the far-left lane', 'Only in the middle lane', 'With three or more lanes going your way on a one-way street, you may end in any open lane.'],
    ['You are waiting to turn left with your wheels already turned left. What is the danger?', 'A hit from behind would push you into oncoming traffic', 'You will finish the turn in the wrong lane', 'Oncoming drivers will think you are already turning', 'Keep the wheels straight until you go. Then a hit from behind pushes you forward and not across.'],
  ],
  'l-leftred': [
    ['You are on a two-way street at a red light. The cross street is one-way to the left. May you turn left on red?', 'No, your own street must also be one-way', 'Yes, after a complete stop', 'Yes, if no traffic is coming toward you', 'Left on red needs one-way to one-way. Both streets count.'],
    ['You turn left on red from a one-way street onto another one-way street. Who must you yield to?', 'Everyone who has a green light, and pedestrians', 'Nobody, since the turn is legal', 'Only vehicles in the lane you are entering', 'A legal turn on red still comes after everyone with a green light.'],
  ],
  'l-uturn': [
    ['Where may you make a U-turn in a business district?', 'At an intersection, if no sign forbids it', 'Wherever there is a gap in traffic', 'In the middle of a block with double yellow lines', 'In business districts a U-turn is allowed only at intersections or at openings in a divided highway.'],
    ['You want to make a U-turn in a residential district. A car is coming, about 150 feet away. What should you do?', 'Wait, because it is within 200 feet', 'Go, because 150 feet is enough room', 'Go, if you signal first', 'In a residential district no vehicle may be within 200 feet.'],
  ],
  'l-merge': [
    ['You are on an on-ramp and the gap beside you is too small. What should you do?', 'Adjust your speed to reach a larger gap', 'Stop at the end of the ramp and wait', 'Move in, since drivers must make room for you', 'Highway traffic has the right-of-way, and stopping leaves you far too slow to merge.'],
    ['How large a gap do you need to join highway traffic?', 'About 300 feet, or a full block', 'About 150 feet, or half a block', 'About 75 feet, or a quarter of a block', '150 feet is for city streets. Highway speeds need twice that.'],
  ],
  'l-pass': [
    ['The car ahead is stopped to turn left. There is a paved lane to its right. May you pass on the right?', 'Yes, if you can do it safely', 'No, passing on the right is always illegal', 'Yes, but only by using the shoulder', 'Passing a left-turning car on the right is allowed. Driving off the paved or main part of the road to pass is not.'],
    ['You are behind a slow truck. The center line is broken on your side, but a hill blocks your view. Should you pass?', 'No, wait until you can see far enough', 'Yes, a broken line means it is safe', 'Yes, if you can finish within ten seconds', 'A broken line means passing is allowed, not that it is safe. Never pass when a hill hides oncoming traffic.'],
  ],

  /* Who goes first */
  'y-fourway': [
    ['You stop first at a four-way stop. A car on your right stops a moment later. Who goes first?', 'You, because you arrived first', 'The car on your right', 'Whoever is going straight', 'The right-hand rule only breaks ties. Arriving first comes before it.'],
    ['You and a bicyclist on your right reach an intersection with no signs at the same time. Who goes first?', 'The bicyclist', 'You, because bicycles yield to cars', 'Whoever is moving faster', 'Bicyclists have the same rights as drivers, so the one on the right goes first.'],
  ],
  'y-tee': [
    ['You are on the road that ends at a T intersection with no signs. A car on the through road comes from your left. Who goes first?', 'The car on the through road', 'You, because you are on its right', 'You, because you are turning', 'At a T intersection the through road wins. The right-hand rule does not apply.'],
    ['You drive straight on the through road of a T intersection with no signs. A car waits on the side road to your right. What should you do?', 'Go on with care, since you have the right-of-way', 'Stop and let it go, since it is on your right', 'Stop, since a T intersection always needs a full stop', 'Traffic on the through road goes first, even with a car waiting on the right.'],
  ],
  'y-left': [
    ['You are turning left on a green light. Cars are coming and someone is crossing the street you are turning into. Who must you yield to?', 'Both the cars and the pedestrian', 'Only the cars', 'Only the pedestrian', 'Drivers often watch the cars, find a gap, and forget the crosswalk. You must yield to both.'],
    ['An oncoming car near the intersection has its right signal on. Why should you wait before turning left?', 'It may be a mistake, or it may turn past you', 'It must finish its turn before anyone else moves', 'It has to stop before turning right', 'Trust the car, not the signal. Go when it actually starts turning.'],
  ],
  'y-ped': [
    ['Someone is crossing the street in the middle of the block, where there is no crosswalk. What must you do?', 'Slow down or stop so they can finish crossing', 'Keep going, since there is no crosswalk', 'Sound your horn so they go back', 'Whether or not there is a crosswalk, you must use caution and let the person finish crossing.'],
    ['The car in the next lane stops at a crosswalk and you cannot see why. What should you do?', 'Stop too, because someone may be crossing', 'Pass slowly, ready to brake', 'Go on, because your lane is clear', 'Never pass a vehicle stopped at a crosswalk. It is probably hiding a pedestrian.'],
  ],
  'y-blind': [
    ['You stop with your car partly over a crosswalk as a blind person starts to cross. Why is that dangerous?', 'They may have to walk around you into traffic', 'Their guide dog will refuse to cross', 'They will hear your car and wait', 'Blocking the crosswalk can push a blind person outside it, into moving traffic.'],
    ['You are backing out in an electric car near a person with a white cane. What is the special danger?', 'They may not hear your car', 'Your backup lights may confuse them', 'They must wait until you have left', 'Blind pedestrians rely on sound. Electric and hybrid cars can be almost silent.'],
  ],
  'y-round': [
    ['You are in a roundabout and a car on your right is waiting to enter. Who has the right-of-way?', 'You, because you are already inside', 'The waiting car, because it is on your right', 'Whoever signals first', 'The right-hand rule does not apply here. Traffic inside the roundabout always goes first.'],
    ['You want to turn right at a roundabout with two lanes. Which lane should you use?', 'The right lane, and exit in the right lane', 'The left lane, then cross to the exit', 'Either lane, since both reach the exit', 'Either lane works only for going straight. For a right turn, enter and leave in the right lane.'],
  ],
  'y-hill': [
    ['You drive down a steep, narrow road and meet a car coming up. Neither can pass. What should you do?', 'Back up until the other car can pass', 'Stay there, since the other car must back down', 'Flash your lights so the other car backs up', 'The driver facing downhill backs up. You have more control backing up the hill than they have rolling down it.'],
    ['Why does the driver facing downhill back up on a narrow mountain road?', 'They have more control of the vehicle', 'They have a better view of the road', 'They usually have the lighter vehicle', 'Backing up a hill, gravity helps you stop. Backing down, it works against you.'],
  ],
  'y-siren': [
    ['A fire engine passes you with its siren on. How close may you follow it?', 'No closer than 300 feet', 'No closer than 100 feet', 'No closer than 500 feet', '300 feet is the law here. 500 feet is the high beam rule for oncoming cars.'],
    ['You drive to the scene of a fire to watch. What can happen?', 'You can be arrested', 'Nothing, if you park legally', 'You can only be asked to leave', 'Driving to the scene of a fire or collision gets in the way of rescue crews, and you can be arrested for it.'],
  ],
  'y-moveover': [
    ['A road work truck is stopped on the right shoulder with amber lights flashing. The lane to your left is full. What should you do?', 'Slow down and pass with care', 'Keep your speed, since you cannot move over', 'Stop in your lane until there is a gap', 'If you cannot move over safely, you must still slow down.'],
    ['Under the law that began in January 2026, which stopped vehicles must you move over or slow down for?', 'Any vehicle showing its hazard lights', 'Only police cars, fire engines and ambulances', 'Only tow trucks and road work vehicles', 'The older rule listed emergency, tow and road work vehicles. It now covers any stopped vehicle with flashing hazard lights.'],
  ],
  'y-bus': [
    ['A school bus on the other side of a two-lane road stops and flashes red lights. What must you do?', 'Stop until the lights stop flashing', 'Go on, because the bus is on the other side', 'Slow to 25 mph and pass with care', 'On an undivided two-lane road, traffic in both directions must stop.'],
    ['You are on a highway with two lanes in each direction. A bus coming the other way stops and flashes red. Must you stop?', 'No, the highway has two or more lanes each way', 'Yes, drivers in both directions must stop', 'Only if you see children', 'You do not need to stop for a bus on the other side of a divided or multilane highway.'],
  ],
  'y-truck': [
    ['You want to pass a large truck. What is the safest way?', 'Pass on the left, then move well ahead', 'Pass on the right, where the driver sees better', 'Stay beside it until the driver notices you', 'The right side is the biggest blind spot. Staying beside a truck leaves the driver no room to avoid a hazard.'],
    ['A loaded truck and an empty one are both going 55 mph. Which takes longer to stop?', 'The loaded truck', 'The empty truck', 'Both take the same distance', 'The heavier the vehicle, the longer it takes to stop.'],
  ],
  'y-bike': [
    ['A bicyclist is riding in the middle of a narrow lane ahead of you. Is this legal?', 'Yes, when the lane is too narrow to share safely', 'No, bicyclists must always stay at the curb', 'No, unless they are about to turn left', 'Bicyclists usually ride near the right edge, but a lane too narrow to share is one of the exceptions.'],
    ['You are about to turn right and a bicyclist is just ahead on your right. What should you do?', 'Move in behind the bicyclist, then turn', 'Pass the bicyclist, then turn in front', 'Drive beside the bicyclist until you turn', 'Turning across a bicyclist\'s path causes a crash. Merge behind them before you turn.'],
  ],
  'y-moto': [
    ['Traffic is slow and a motorcycle is coming up between the lanes. What should you do if you can?', 'Move to one side of your lane to give it room', 'Move over to close the gap', 'Brake so it has to stop', 'Riding between lanes is legal in California. Give the rider more space.'],
    ['Why should you leave extra space behind a motorcycle on gravel or a metal bridge?', 'The rider may fall or change speed suddenly', 'Motorcycles must slow to 15 mph there', 'The rider cannot see you there', 'Loose and slick surfaces affect motorcycles far more than cars.'],
  ],
  'y-rail': [
    ['You want to turn left across light rail tracks. When may you complete the turn?', 'When no train is near and your signal lets you go', 'When the train has slowed down for you', 'When you think you can beat the train', 'Never turn in front of a light rail vehicle. They can also change the traffic lights as they approach.'],
    ['When may you pass a streetcar on its left side?', 'On a one-way street', 'When it has stopped for passengers', 'When the right lane is busy', 'Passing on the left is allowed on a one-way street, when the tracks leave no room on the right, or when an officer directs you.'],
  ],
  'y-work': [
    ['You drive through a work zone and see cones but no workers. What should you do?', 'Slow down and follow the cones and signs', 'Drive at your normal speed', 'Move between the cones if the lane looks open', 'Lanes may be narrow and equipment may be close by, whether or not you see workers.', sign('workAhead')],
    ['What can someone face for assaulting a highway worker?', 'A fine of up to $2,000 and up to a year in jail', 'A fine of up to $250 and traffic school', 'A warning for a first offense', 'Do not mix this up with traffic fines in work zones, which can be $1,000 or more.'],
  ],
  'y-officer': [
    ['A firefighter signals you to drive on the left side of the road to get around a crash. What should you do?', 'Follow the firefighter\'s directions', 'Refuse, since only police may direct traffic', 'Wait until your own side opens', 'You must obey directions from law enforcement officers and firefighters, even against normal rules.'],
    ['Your light is green, but an officer holds up a hand for you to stop. What do you do?', 'Stop', 'Go, because the light is green', 'Go slowly past the officer', 'An officer\'s signal comes before traffic lights and signs.', signal('green')],
  ],

  /* Speed and parking */
  'p-basic': [
    ['The limit is 65 mph. In heavy rain and traffic you drive 60. Can you get a speeding ticket?', 'Yes, if 60 is too fast for the conditions', 'No, because you are under the limit', 'Only if you cause a collision', 'The posted limit is for ideal conditions. The Basic Speed Law sets a lower limit when it is unsafe.'],
    ['A highway sign says 65 mph. What does it mean?', 'You may drive up to 65 when conditions are good', 'You must drive at least 65 at all times', 'You may go faster if traffic around you does', 'It is a maximum for good conditions. Other drivers speeding does not raise it for you.'],
  ],
  'p-max': [
    ['You are towing a small trailer on a freeway where cars may drive 65 mph. How fast may you go?', '55 mph', '65 mph', '60 mph', 'The limit follows the trailer, not the road. Any vehicle towing is held to 55.'],
    ['Which road has a 55 mph limit unless signs say otherwise?', 'A two-lane undivided highway', 'A four-lane divided freeway', 'A main road in a business district', 'Freeways are usually 65 and business districts 25. Two lanes with no divider means 55.'],
  ],
  'p-25': [
    ['You are 400 feet from a school and children are crossing the street. The road is normally 40 mph. What is your limit?', '25 mph', '40 mph', '35 mph', 'Within 500 feet of a school with children outside or crossing, it is 25.'],
    ['A school zone sign shows 15 mph. Is that possible?', 'Yes, some school zones are set that low', 'No, 25 is the lowest school limit', 'No, 15 is only for alleys', '25 mph is the usual limit, but some school zones are posted as low as 15.'],
  ],
  'p-15': [
    ['You are 80 feet from a railroad crossing with no gates or signals. Trees hide the tracks. What is the limit?', '15 mph', '25 mph', '20 mph', 'Within 100 feet of tracks you cannot see for 400 feet both ways, the limit is 15.'],
    ['You cannot see far down the tracks, but the crossing has working gates. Does the 15 mph limit apply?', 'No, not when gates, a signal or a flagman control it', 'Yes, it applies at every crossing', 'Yes, unless you stop first', 'The 15 mph rule is for crossings where nothing warns you of a train.'],
  ],
  'p-tracks': [
    ['A train has just cleared a crossing with several tracks. What should you do before crossing?', 'Look both ways for another train', 'Go at once, before the next train', 'Follow the car ahead across', 'A second train can be hidden behind the first. Expect a train on any track, from either direction.'],
    ['The gates have been down for a long time and you see no train. What should you do?', 'Call the emergency number on the sign, or 911', 'Drive around the gates with care', 'Back up and cross where there is no gate', 'Never go around lowered gates, even when they seem broken.'],
  ],
  'p-beams': [
    ['At night you drive 400 feet behind another car with your high beams on. Is this legal?', 'Yes, until you are within 300 feet', 'No, you must dim them within 500 feet', 'No, high beams are illegal behind another car', '500 feet is for cars coming toward you. Behind a car, the distance is 300.'],
    ['It is night and a car is coming toward you with your high beams on. When must you dim them?', 'Before it is within 500 feet', 'Before it is within 300 feet', 'When the driver flashes at you', '300 feet is for following a car. Oncoming drivers need 500.'],
  ],
  'p-lights': [
    ['Sunset is at 5:00 p.m. From what time must your headlights be on?', '5:30 p.m.', '5:00 p.m.', '6:00 p.m.', 'The rule is 30 minutes after sunset, until 30 minutes before sunrise.'],
    ['You drive into a mountain tunnel on a sunny day. What should you do?', 'Turn on your headlights', 'Leave your lights off, since it is daytime', 'Turn on your parking lights', 'Use headlights in tunnels and on mountain roads, even on sunny days. Parking lights are never enough.'],
  ],
  'p-follow': [
    ['The car ahead passes a sign, and you pass it two seconds later. What should you do?', 'Drop back to leave more space', 'Keep your speed, since two seconds is enough', 'Move closer so nobody cuts in', 'You need at least three seconds to have time to react.'],
    ['When should you leave more space than usual ahead of you?', 'When someone is following you too closely', 'When you are in the left lane', 'When the road is dry and straight', 'With a tailgater behind, extra space ahead lets you slow down gently.'],
  ],
  'p-slow': [
    ['You are in the left lane at the speed limit. A driver close behind wants to go faster. What should you do?', 'Move right when it is safe', 'Stay there, since you are at the limit', 'Slow down so they will pass', 'It is not your job to hold others to the limit. Move right and let them go.'],
    ['Traffic flows at 65 mph in good weather. You drive 40 because you feel safer. What can happen?', 'You can be cited for blocking traffic', 'Nothing, since slower is always legal', 'Nothing, if you use your flashers', 'Driving much slower than normal traffic causes collisions, and you can be cited for it.'],
  ],
  'p-hill': [
    ['You park facing uphill where there is no curb. Which way do your front wheels point?', 'Right, toward the edge of the road', 'Left, toward the center of the road', 'Straight, with the parking brake on', 'Left is only for uphill with a curb. Without one, wheels turned right roll the car off the road and not into traffic.'],
    ['You park facing uphill beside a curb. How should your front wheels be?', 'Turned left, with the tire resting against the curb', 'Turned right, with the tire resting against the curb', 'Turned right, a few inches from the curb', 'Uphill with a curb is the one case where you turn left. Then let the car roll back until the tire touches the curb.'],
  ],
  'p-curb': [
    ['You stop at a white curb and stay in the car to wait 20 minutes for a friend. Is this legal?', 'No, you may stop only to pick up or drop off', 'Yes, as long as you stay in the car', 'Yes, for up to 30 minutes', 'White is for passengers getting in or out. Waiting in the car is still waiting.'],
    ['You stop at a yellow curb in your own car to unload boxes. What are you usually required to do?', 'Stay with your car', 'Turn on your flashers', 'Leave within one minute', 'Noncommercial drivers usually have to stay with the vehicle at a yellow curb.'],
  ],
  'p-hydrant': [
    ['An open space on the street ends 10 feet from a fire hydrant. May you park there?', 'No, you must be at least 15 feet away', 'Yes, 10 feet is enough', 'Yes, if someone stays in the car', 'The distance is 15 feet, whether or not the curb is painted.'],
    ['How far from a fire station driveway must you park?', 'At least 15 feet', 'At least 10 feet', 'At least 20 feet', 'Hydrants and fire station driveways are both 15. The 20-foot rule is for crosswalks.'],
  ],
  'p-daylight': [
    ['You find a space 12 feet from an unmarked crosswalk. There is no sign. May you park?', 'No, you must be 20 feet away', 'Yes, because the crosswalk is not marked', 'Yes, because there is no sign', 'The rule covers marked and unmarked crosswalks, and it applies without any sign.'],
    ['How close may you park to a crosswalk that has a curb extension?', '15 feet', '20 feet', '10 feet', 'It is normally 20 feet. A curb extension makes people easier to see, so it drops to 15.'],
  ],
  'p-nopark': [
    ['You have a disabled placard and want to park in the striped area beside a disabled space. Is it legal?', 'No, nobody may park there', 'Yes, the placard allows it', 'Yes, if all disabled spaces are full', 'The striped area is room for wheelchairs and ramps. A placard does not change that.'],
    ['A car is left standing on a freeway. After how long may it be removed?', 'More than four hours', 'More than one hour', 'More than 24 hours', 'A vehicle stopped, parked or left on a freeway for more than four hours may be removed.'],
  ],
  'p-parallel': [
    ['How much longer than your car should a parallel parking space be?', 'At least three feet', 'At least one foot', 'At least ten feet', 'Three feet gives you enough room to back in at an angle and straighten out.'],
    ['You finish parallel parking. Which distance from the curb is legal?', '14 inches', '20 inches', '24 inches', 'You must be within 18 inches of the curb.'],
  ],
  'p-tractor': [
    ['You are driving 55 mph and see this triangle on a vehicle ahead. What should you do?', 'Slow down early, since it may be going 25 or less', 'Flash your lights so it speeds up', 'Pass at once, before you have to brake', 'At 55 you close the gap very fast. These vehicles usually go 25 mph or less.', sign('slowVehicle')],
    ['On which road may you meet a neighborhood electric vehicle?', 'A road with a 35 mph limit', 'A road with a 45 mph limit', 'A highway with a 55 mph limit', 'They reach only 25 mph and may not use roads with a limit above 35.'],
  ],

  /* Weather and emergencies */
  'd-scan': [
    ['Why should you scan the road at least 10 seconds ahead?', 'To see hazards early and avoid last-minute moves', 'To keep a steady gap to the car ahead', 'To check your speed more often', 'The gap to the car ahead is the three-second rule. Scanning is about time to react.'],
    ['Which driver is scanning correctly?', 'One who keeps checking ahead, to the sides and behind', 'One who watches the brake lights of the car ahead', 'One who fixes on the center line to stay in the lane', 'Keep your eyes moving. Staring at one thing hides everything else.'],
  ],
  'd-blind': [
    ['You are backing out of a parking space in a car with a backup camera. What is the safest check?', 'Look over both shoulders as well', 'Watch the camera the whole time', 'Use all three mirrors', 'Cameras help, but they do not replace looking for yourself.'],
    ['Your car drifts each time you check your blind spot. What are you most likely doing wrong?', 'Turning your body or the wheel along with your head', 'Looking for too short a time', 'Signaling before you look', 'Turn only your head. If your shoulders turn, the steering wheel often follows.'],
  ],
  'd-tailgate': [
    ['Which response to a tailgater makes a collision more likely?', 'Braking suddenly', 'Moving right to let them pass', 'Leaving more space in front of you', 'A tailgater has no time to react. A sudden stop brings them into the back of your car.'],
    ['Someone is tailgating you and you cannot change lanes yet. What should you do?', 'Hold a steady speed and leave extra space ahead', 'Speed up until there is a gap behind you', 'Tap the brakes to warn them', 'Stay predictable until you can move right. Speeding up only makes everything happen faster.'],
  ],
  'd-weather': [
    ['You normally drive 50 mph on a road that is now covered in packed snow. What speed fits the handbook?', '25 mph', '40 mph', '45 mph', 'Packed snow means half your speed. Taking off 5 to 10 is the rule for a wet road.'],
    ['You normally drive 55 mph and the road is wet. What speed fits the handbook?', '45 to 50 mph', '25 to 30 mph', '55 mph with low beams on', 'Wet roads call for 5 to 10 mph less. Half speed is for packed snow.'],
  ],
  'd-firstrain': [
    ['It has been hot and dry for weeks. Why is the road slippery when rain starts?', 'Oil and dust have not been washed away', 'Water cannot soak into hot pavement', 'Tires lose air as they cool down', 'The first rain lifts oil and dust to the surface. Later rain washes it off.'],
    ['It is freezing and the road looks only wet. Where is ice most likely?', 'On a bridge or in the shade', 'On a sunny open stretch', 'In the wheel tracks of other cars', 'Bridges and shaded spots freeze first and dry out last.'],
  ],
  'd-hydro': [
    ['It is raining and you hear sloshing from your tires. What should you do?', 'Slow down', 'Speed up to clear the water', 'Brake firmly until it stops', 'That sound means water is building up under your tires. Slow down gently before they lose the road.'],
    ['Your car is hydroplaning. Why should you stay off the brakes?', 'You may lose control of the car', 'The brakes will overheat', 'The brakes only work on dry roads', 'Your tires are riding on water. Sudden braking can throw the car into a skid.'],
  ],
  'd-skid': [
    ['On an icy road the back of your car slides to the left. What should you do?', 'Steer left and stay off the brakes', 'Steer right and brake gently', 'Hold the wheel straight and brake hard', 'Steer in the direction of the skid. Braking on ice makes it worse.'],
    ['What should you do before driving down a steep, icy hill?', 'Shift to a low gear', 'Shift to neutral', 'Brake all the way down', 'A low gear holds your speed down without the brakes. Neutral lets the car run away.'],
  ],
  'd-abs': [
    ['Your car has four-wheel ABS and you must stop fast. Which of these is a mistake?', 'Pumping the brake pedal', 'Pressing the brake pedal firmly', 'Steering while you brake', 'ABS does the pumping for you. Pumping by foot is for cars without ABS.'],
    ['How can you find out if your car has ABS?', 'Check the owner\'s manual', 'Brake hard at high speed', 'Check your registration card', 'The handbook tells you to look in your vehicle owner\'s manual.'],
  ],
  'd-brakes': [
    ['Your brakes fail and pumping the pedal does not help. What should you try next?', 'A lower gear, then the emergency brake', 'The emergency brake, then park', 'Turning off the engine', 'A lower gear slows the car safely first. Shifting to park or switching off can make you lose control.'],
    ['You have just driven through deep water. What should you do?', 'Test your brakes', 'Speed up to dry the tires', 'Stop and let the engine cool', 'Wet brakes may not work well. Test them, and dry them by lightly pressing the gas and brake together.'],
  ],
  'd-blowout': [
    ['A tire blows out. What is most likely to make you lose control?', 'Braking suddenly', 'Keeping both hands on the wheel', 'Slowing down gradually', 'The natural reaction is the dangerous one. Hold the wheel and slow down gradually.'],
    ['A front tire blows out at 60 mph. What should you do with your right foot?', 'Ease off the accelerator gradually', 'Lift off the accelerator at once', 'Move to the brake at once', 'Suddenly lifting off is also a mistake. It can make you lose control, just like braking.'],
  ],
  'd-edge': [
    ['Your right wheels drop off the pavement at 50 mph. What comes first?', 'Grip the wheel and lift off the accelerator', 'Steer left to get back on the road', 'Brake hard before you steer', 'Slow down first. Steering back at speed can throw you across into oncoming traffic.'],
    ['Your wheels are off the pavement and you have slowed down. What should you check before steering back?', 'Traffic behind you', 'Your tire pressure', 'Your hazard lights', 'Look for vehicles behind you before you come back onto the road.'],
  ],
  'd-fog': [
    ['Fog is now too thick to drive in. What should you do?', 'Pull off the road, turn on your flashers and wait', 'Follow the taillights ahead closely', 'Switch to high beams and go slowly', 'Following closely in fog causes pileups, and high beams reflect back at you.'],
    ['Which lights may you use by themselves in heavy fog?', 'Low-beam headlights', 'Fog lights', 'Parking lights', 'Fog lights may only add to your headlights. Never drive with fog lights or parking lights alone.'],
  ],
  'd-glare': [
    ['An oncoming driver keeps their high beams on. What should you do?', 'Look toward the right edge of your lane', 'Turn on your high beams so they notice', 'Look at the center line until they pass', 'Your high beams would leave both of you blinded. The center line keeps your eyes too close to the glare.'],
    ['You leave a brightly lit gas station at night. What should you do?', 'Drive slowly until your eyes adjust', 'Reach the speed of traffic quickly', 'Turn on the light inside your car', 'Your eyes need time to get used to the dark. An inside light makes that harder.'],
  ],
  'd-wind': [
    ['Which vehicles are hardest to control in high winds?', 'Campers, trucks and vehicles with trailers', 'Small, low cars', 'Cars driving in heavy traffic', 'Tall and long vehicles catch the most wind. Give them extra room.'],
    ['Why should you turn off cruise control in high winds?', 'You need full control of your speed in a gust', 'It uses more fuel in the wind', 'It makes steering heavier', 'A strong gust can move your car suddenly, and you need to respond with the accelerator right away.'],
  ],
  'd-breakdown': [
    ['Your car stalls on railroad tracks. No train is in sight and no lights are flashing. What should you do first?', 'Get out, then call the number at the crossing', 'Stay in the car and keep trying to start it', 'Stay in the car and call 911', 'Get everyone out first. The railroad\'s number can stop trains, so call it before 911.'],
    ['Your car breaks down and there is plenty of room on the freeway shoulder. Where should you wait for help?', 'In the car with your seat belt on', 'Behind the car, to warn other drivers', 'Beside the car on the traffic side', 'With enough room on the shoulder, inside the car is safest. Never stand near freeway traffic.'],
  ],
  'd-hazards': [
    ['A child on a bicycle is on your right and a car is coming on your left. There is no room for all of you. What should you do?', 'Slow down and let the car pass first', 'Stay in the middle at the same speed', 'Move left to give the child room', 'Take one danger at a time. Moving left puts you in front of the car.'],
    ['Parked cars are on your right. An oncoming car on your left is drifting over the center line. Where should you leave more space?', 'On the left, away from the oncoming car', 'On the right, away from the parked cars', 'The same amount on both sides', 'When one danger is greater, give it more room. A moving car coming at you beats a parked one.'],
  ],

  /* Alcohol, phones and the law */
  'a-bac': [
    ['You are 20 and your BAC is 0.02% after one beer. May you drive?', 'No, the limit under 21 is 0.01%', 'Yes, the limit is 0.08%', 'Yes, the limit under 21 is 0.05%', '0.08% is for drivers over 21. Under 21, almost any alcohol is too much.'],
    ['A 35-year-old driver is on DUI probation. At what BAC is driving illegal for them?', '0.01%', '0.04%', '0.08%', 'On DUI probation the limit is 0.01% at any age. 0.04% is for commercial driving and passengers for hire.'],
  ],
  'a-consent': [
    ['You take a breath test after a DUI stop. May the officer still require a blood or urine test?', 'Yes, to look for drugs', 'No, one test is enough', 'Only if you are under 21', 'A breath test finds alcohol, not drugs. You may still have to take a second test.'],
    ['Which penalty can a DUI conviction bring?', 'Up to six months in jail', 'Two points and no other penalty', 'A 30-day suspension at most', 'You can also lose your license for a year and must complete a DUI program.'],
  ],
  'a-open': [
    ['Your passenger opens a beer in the back seat while you drive. Is this legal?', 'No, passengers may not drink either', 'Yes, because the driver is not drinking', 'Yes, as long as they stay in the back', 'The law covers everyone in the car. Buses, taxis, campers and motorhomes are the exceptions for passengers.'],
    ['Your car has no trunk. Where may you carry an opened bottle of wine?', 'In a place where passengers do not sit', 'In the glove box', 'Under the driver\'s seat', 'The glove box is specifically illegal. It must be the trunk or a place where nobody sits.'],
  ],
  'a-meds': [
    ['A cold medicine you bought without a prescription makes you drowsy. Can it be illegal to drive?', 'Yes, any drug that affects your driving counts', 'No, only prescription drugs count', 'No, unless you also drank alcohol', 'The law makes no difference between illegal drugs, prescriptions and store-bought medicine.'],
    ['Who is responsible for knowing how a medicine affects your driving?', 'You are', 'Your doctor', 'The pharmacy', 'A prescription is not permission to drive. Read the label and know the effects.'],
  ],
  'a-belts': [
    ['The shoulder belt rubs your neck. How may you wear it?', 'Across your shoulder and chest, with little slack', 'Under your arm, if the lap belt is tight', 'Behind your back, if you have an air bag', 'Under the arm or behind the back, the belt can injure you or let you slide out.'],
    ['How should a pregnant driver wear the lap belt?', 'As low as possible, under the abdomen', 'Across the middle of the abdomen', 'Loosely, above the abdomen', 'Low across the hips protects both. The shoulder strap goes between the breasts and to the side.'],
  ],
  'a-child': [
    ['A child is 7 years old and 4 feet 10 inches tall. May they use a regular seat belt?', 'Yes, because they are over 4 feet 9 inches', 'No, every child under 8 needs a car seat', 'Yes, but only in the front seat', 'Either one is enough: 8 years old, or 4 feet 9 inches tall.'],
    ['All your rear seats are taken by children under 8. May a 6-year-old ride in front?', 'Yes, in a child restraint', 'No, never under the age of 8', 'Yes, with a regular seat belt', 'This is one of the few exceptions, and the child still needs a restraint.'],
  ],
  'a-alone': [
    ['You run into a store and leave your 5-year-old in the car with a 10-year-old. Is this legal?', 'No, the older child must be at least 12', 'Yes, because someone is with them', 'Yes, if you are back within five minutes', 'A child 6 or younger needs someone who is at least 12.'],
    ['You park in the sun with the windows open a little and leave your dog inside. Is this safe and legal?', 'No, the car still heats up quickly', 'Yes, with the windows open', 'Yes, for less than ten minutes', 'A slightly open window barely helps. Leaving an animal in a hot car is dangerous and illegal.'],
  ],
  'a-phone': [
    ['You are stopped at a red light and pick up your phone to read a text. Is this legal?', 'No, you may not hold a phone while driving', 'Yes, while you are fully stopped', 'Yes, if you put it down before the light changes', 'Waiting at a light is still driving. Pull safely off the road first.'],
    ['Where may you mount your phone?', 'On the dashboard, clear of your view of the road', 'On the steering wheel, within reach', 'On the windshield, at eye level', 'The windshield, dashboard or center console are allowed, but never where it blocks your view.'],
  ],
  'a-cabin': [
    ['You drive with an earphone in one ear. Is this legal?', 'Yes, covering both ears is what is illegal', 'No, any earphone is illegal', 'Only during a hands-free call', 'You need one ear free to hear horns and sirens.'],
    ['At night your cargo sticks out 5 feet behind the bumper. What must you use to mark it?', 'Two red lights', 'One orange flag', 'Your hazard lights', 'The flag is for daytime. At night, cargo more than 4 feet past the bumper needs two red lights.'],
  ],
  'a-crash': [
    ['You have a small collision. Nobody is hurt and both cars can drive. What should you do first?', 'Move the cars out of traffic', 'Leave the cars there until police arrive', 'Go home and call the other driver later', 'If nobody is hurt, clear the road. Leaving without exchanging details is a hit-and-run.'],
    ['You hit a dog and it is injured. What should you do?', 'Call the humane society or law enforcement', 'Carry the dog to the sidewalk', 'Drive on if the owner is not there', 'Do not try to move an injured animal. Call for help.'],
  ],
  'a-sr1': [
    ['A collision causes $1,500 in damage. Nobody is hurt and police write a report. Must you report it to DMV?', 'Yes, within 10 days', 'No, the police report is enough', 'No, because nobody was hurt', 'Damage over $1,000 is enough, and law enforcement will not file the DMV report for you.'],
    ['Your collision happened in a private parking lot and caused $1,200 in damage. Must you report it to DMV?', 'Yes, private property counts too', 'No, only public roads count', 'Only if the other driver asks', 'The rule covers collisions on private property as well.'],
  ],
  'a-insurance': [
    ['What is the minimum cover for one injury, more than one injury, and property damage?', '$30,000, $60,000 and $15,000', '$15,000, $30,000 and $5,000', '$25,000, $50,000 and $25,000', 'The 15, 30, 5 amounts are the old minimum. Many older study guides still list them.'],
    ['An officer pulls you over. Which documents must you show?', 'License, registration and proof of insurance', 'License and registration only', 'License only, unless you had a collision', 'You must carry proof of insurance whenever you drive.'],
  ],
  'a-days': [
    ['You moved 7 days ago and sold your car yesterday. Which DMV deadline comes first?', 'The address change, in 3 days', 'The car sale, in 4 days', 'Both are due on the same day', 'You have 10 days for a new address, so 3 are left. You have 5 days for a sale, so 4 are left.'],
    ['You buy a used car. How long do you have to transfer ownership to your name?', '10 days', '5 days', '20 days', 'Buyers get 10 days. 5 is for sellers, and 20 is for new residents registering a car.'],
  ],
  'a-points': [
    ['Which record can get an adult\'s license suspended?', '6 points in 24 months', '3 points in 12 months', '2 points in 12 months', 'The limits are 4 in 12 months, 6 in 24 and 8 in 36.'],
    ['You complete traffic school for a one-point ticket. What does it do?', 'Keeps the ticket from your insurance company', 'Removes the ticket from your driver\'s record', 'Cancels the fine', 'The ticket stays on your record. Traffic school only stops it from being reported to your insurer.'],
  ],
  'a-police': [
    ['An officer asks to search your car and you do not agree. What should you do?', 'Say clearly that you do not consent, and do not resist', 'Stand in the way until they stop', 'Drive away, since you have refused', 'You may refuse permission, but you may not interfere if the officer searches anyway.'],
    ['Police stop you. When should you roll down your window?', 'After you stop, before the officer reaches you', 'Only when the officer asks you to', 'While you are still pulling over', 'Stop first, then lower the window and keep your hands where they can be seen.'],
  ],
  'a-permit': [
    ['You are 19 with a permit. Your 17-year-old friend has a California license. May they supervise you?', 'No, they must be at least 18', 'Yes, any licensed driver may', 'Yes, if they have had it for a year', 'Your supervisor needs a California license and must be at least 18.'],
    ['Which of these may you use during the knowledge test?', 'No study aids at all', 'The handbook, but only once', 'A phone, if it is on silent', 'The handbook and your phone are both testing aids, and neither is allowed.'],
  ],
}
