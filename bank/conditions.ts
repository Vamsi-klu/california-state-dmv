import { dial, fact, group, illegal, mc, order } from './make.ts'

const LIGHTS = 'intro/Using Your Headlights'
const DARK = 'safe/Darkness'
const SLIP = 'safe/Slippery Roads'
const SKID = 'safe/Slippery Surface Skids'
const HYDRO = 'safe/Hydroplaning'
const FLASH = 'intro/Using Your Emergency Flashers'
const WORK = 'laws2/Road Workers and Work Zones'

export const night = group('night', 'Night, rain, fog and ice', 'Which lights, how slow, and what to do in a skid', [
  fact('lights-time', '1.5', 'Headlights on from 30 minutes after sunset until 30 minutes before sunrise.', LIGHTS, [
    dial('How many minutes after sunset must your headlights be on?', 30, 'minutes', [0, 90, 10], [60, 10]),
    mc('When must your headlights be on?', '30 minutes after sunset to 30 before sunrise', '30 minutes before sunset to 30 after sunrise', 'One hour after sunset to one before sunrise'),
  ]),
  fact('lights-any', '4.28 12.8 16.18', 'Turn on your headlights whenever it is hard to see or to be seen.', LIGHTS, [
    mc('Dust blows across the road and you can hardly see other cars. Which lights do you use?', 'Headlights', 'Parking lights', 'Emergency flashers'),
    mc('Besides at night, when should you use your headlights?', 'When it is hard to see or be seen', 'When you cannot see two miles ahead', 'When the car in front has them on'),
  ]),
  fact('fog-low', '1.18 11.14 2.11 8.21 13.30', 'In fog, slow down and use low beams. High beams bounce back and blind you.', 'safe/Fog or Heavy Smoke', [
    mc('Which lights do you use in fog?', 'Low beams', 'High beams', 'Parking lights'),
    illegal('It is foggy. You drive with only your parking lights on.'),
  ]),
  fact('rain-low', '6.30 10.7 7.35 6.3 15.1', 'If your wipers are on for rain, snow or fog, your low beams must be on too.', LIGHTS, [
    mc('It is raining hard in the middle of the day. Which lights do you use?', 'Low beams', 'High beams', 'Emergency flashers'),
    mc('You need your wipers because of the rain. What else must be on?', 'Low-beam headlights', 'Emergency flashers', 'Parking lights'),
  ]),
  fact('dim-300', '3.5 7.25', 'Dim your high beams within 300 feet of a car you are following, and within 500 feet of one coming toward you.', LIGHTS, [
    dial('At night you come up behind another car. Within how many feet must you dim your high beams?', 300, 'feet', [100, 1000, 100], [100, 600]),
    mc('You are driving with high beams on. When must you dim them?', 'Behind a car and for oncoming cars', 'Only for cars coming toward you', 'Only for cars you have just passed'),
  ]),
  fact('glare', '5.5 8.25 2.2 7.21', 'Blinded by oncoming lights? Look toward the right edge of your lane and watch the car from the corner of your eye.', DARK, [
    mc('An oncoming car has its high beams on and you can hardly see. Where do you look?', 'Toward the right edge of your lane', 'Toward the left edge of your lane', 'Straight at the lights'),
    mc('How do you keep track of an oncoming car with blinding lights?', 'From the corner of your eye', 'By looking straight at it', 'By turning on your own high beams'),
  ]),
  fact('night-stop', '5.13', 'At night, drive slowly enough to stop within the distance your headlights light up.', DARK, [
    mc('How fast should you drive on a dark street at night?', 'Slow enough to stop within your lights', 'At the posted limit, like in daylight', 'Fast enough to follow the car ahead'),
  ]),
  fact('night-people', '6.15', 'People on foot are much harder to see at night.', DARK, [
    mc('What is hardest to see at night?', 'People on foot', 'Oncoming cars', 'Streetlights'),
  ]),
  fact('first-rain', '3.36 13.14 17.16 5.27', 'Roads are slickest when rain first starts, because oil and dust have not washed away yet.', SLIP, [
    mc('When is a road most slippery?', 'When it starts to rain', 'After an hour of rain', 'When the rain stops'),
    mc('Why is a road so slippery when it first starts to rain?', 'Water mixes with oil and dust', 'It rains hardest at the start', 'Water pools more at the start'),
  ]),
  fact('wet-slower', '18.18', 'On a wet road, drive 5 to 10 mph slower.', SLIP, [
    mc('The road is wet. What do you do with your speed?', 'Lower it by 5 to 10 mph', 'Keep it the same', 'Raise it to get off the wet road'),
  ]),
  fact('hydroplane', '11.35 7.31 17.31', 'Go too fast on a wet road and your tires ride on top of the water. Slow down to prevent it.', HYDRO, [
    mc('What usually causes hydroplaning?', 'Driving too fast on a wet road', 'Turning on a dry road', 'Brakes that are worn out'),
    mc('How do you avoid hydroplaning?', 'Slow down', 'Keep one steady speed', 'Press the brakes firmly'),
  ]),
  fact('slick-moves', '8.23 18.34', 'On slippery roads, avoid fast turns and quick stops.', SKID, [
    mc('The road is slippery. What should you avoid?', 'Fast turns and quick stops', 'Leaving extra space', 'Driving below the limit'),
  ]),
  fact('slick-curves', '15.29 16.15', 'On slippery roads, slow down before curves and intersections.', SKID, [
    mc('How do you lower the risk of a skid on a slippery road?', 'Slow down before curves and corners', 'Stay close to the car ahead', 'Speed up a little to keep control'),
  ]),
  fact('slick-brake', '19.11', 'Brake gently on a slippery road.', SKID, [
    mc('How should you stop on a slippery road?', 'Brake gently', 'Brake hard', 'Do not brake, just wait for the car to stop'),
  ]),
  fact('ice-lock', '11.7', 'Braking hard on ice or snow can lock your front wheels, and then you cannot steer.', 'safe/Locked Wheel Skids', [
    mc('What can happen when you brake hard on ice or snow?', 'Your front wheels lock', 'Your engine overheats', 'Your brakes get wet'),
  ]),
  fact('bridges', '14.29', 'Bridges and overpasses freeze before the rest of the road.', SLIP, [
    mc('It is a cold, wet day. Where is ice most likely?', 'On bridges and overpasses', 'On country roads in the sun', 'Near the tops of hills'),
  ]),
  fact('gravel', '4.36', 'Your tires grip less on gravel, so slow down.', 'safe3/Manage Your Speed', [
    mc('What changes when you drive on gravel?', 'Your tires have less grip', 'Your brakes work better', 'Your speed limit goes up'),
  ]),
  fact('flooded', '4.11', 'If the road ahead is flooded, turn around and find another way.', 'safe/Flooded Roads', [
    mc('The road ahead is flooded. What is the best thing to do?', 'Turn around and find another way', 'Drive through it with care', 'Stop on the road and wait'),
  ]),
  fact('puddle', '9.23 10.5', 'Steer around standing water if you can.', HYDRO, [
    mc('There is a deep puddle ahead in your lane. What do you do?', 'Steer around it, if you can', 'Keep your speed and drive through', 'Shift to neutral and roll through'),
  ]),
  fact('skid-steer', '4.9 12.25', 'In a skid, turn the wheel in the direction of the skid.', SKID, [
    mc('Your car starts to skid on a slippery road. Which way do you steer?', 'In the direction of the skid', 'Against the direction of the skid', 'Straight, with the wheel held still'),
    order('Your car starts to skid on ice. Put the steps in order.', ['Slowly lift off the gas', 'Stay off the brakes', 'Steer in the direction of the skid', 'Get a wheel onto dry pavement']),
  ], { note: 'Some questions say "the direction you want to go". It is the same move: if the back of the car slides right, steer right, and the front points down the road again.' }),
  fact('skid-gas', '6.10 19.17', 'In a skid, ease off the gas and stay off the brakes.', SKID, [
    mc('Your car starts to skid on a wet road. What do you do with your feet?', 'Ease off the gas, stay off the brake', 'Press the brake as hard as you can', 'Press the gas to get your grip back'),
  ]),
])

export const trouble = group('trouble', 'Breakdowns and work zones', 'When the car or the road lets you down', [
  fact('brake-fail', '8.26', 'If your brakes fail, pump them, shift down, then use the parking brake slowly and get off the road.', 'safe/Locked Wheel Skids', [
    order('Your brake pedal sinks to the floor. Put the steps in order.', ['Pump the brake pedal', 'Shift to a lower gear', 'Use the parking brake slowly']),
    mc('Your brakes have failed. Which of these helps you stop?', 'Using the parking brake slowly', 'Turning off your headlights', 'Shifting to a higher gear'),
  ]),
  fact('off-pavement', '12.9 15.32', 'If your wheels drop off the pavement, slow down and steer back gently.', 'safe3/Driving Off the Pavement', [
    mc('Your right wheels drop off the pavement. What do you do?', 'Slow down and steer back gently', 'Turn back onto the road at once', 'Speed up to climb back on'),
  ]),
  fact('breakdown', '6.32 10.36', 'If your car breaks down on the road, turn on your emergency flashers.', FLASH, [
    mc('Your car breaks down on the highway. What do you turn on?', 'Emergency flashers', 'High beams', 'Your left turn signal'),
  ]),
  fact('warn-behind', '5.32 7.3', 'If you see a crash ahead, warn the drivers behind you with your flashers or a few taps on the brake.', FLASH, [
    mc('You see a crash ahead. How do you warn the drivers behind you?', 'Use your flashers or tap your brakes', 'Use your high beams and your horn', 'Dim your lights and pump the gas'),
  ]),
  fact('traffic-break', '3.18', 'When an officer weaves across the lanes to slow traffic, turn on your flashers, slow down and stay behind.', 'safe/Law Enforcement Traffic Breaks', [
    mc('A patrol car with flashing lights weaves slowly across all lanes ahead. What do you do?', 'Turn on your flashers and slow down', 'Speed up and get past it', 'Stop on the left shoulder'),
  ]),
  fact('exhaust', '3.29 9.13', 'A leaking exhaust can fill the car with carbon monoxide, which can kill you.', 'safe3/Be Aware of Carbon Monoxide', [
    mc('Why is a leaking exhaust dangerous?', 'It can poison you with carbon monoxide', 'It can make your brakes fail', 'It can fog up your windshield'),
  ]),
  fact('suspension', '7.11', 'Bad suspension makes a car hard to control.', '', [
    mc('What can bad suspension cause?', 'Trouble controlling the car', 'Squealing brakes', 'A dead battery'),
  ], { extra: true }),
  fact('work-zone', '10.28 7.23 2.16 6.9 4.25 5.36', 'In a work zone, slow down, leave extra space, watch for workers and ignore distractions.', WORK, [
    mc('How do you drive through a work zone?', 'Slowly, watching for workers', 'Fast, to get out of the way', 'Slowly, to see what they are building'),
    mc('How close should you follow the car ahead in a work zone?', 'Farther back than usual', 'Closer than usual, to save space', 'Two seconds behind it'),
  ]),
  fact('work-sudden', '9.11 3.35', 'Expect sudden stops, workers and moving equipment in a work zone.', WORK, [
    mc('What should you expect in a work zone?', 'Traffic that slows or stops suddenly', 'A flagger who stops every car', 'The usual fines and the usual speed'),
  ]),
  fact('work-marks', '1.21', 'Signs, cones and barriers guide you through a work zone. Fines double when workers are present.', 'laws2/Fines and Double Fine Zones', [
    mc('What happens to fines when workers are present in a work zone?', 'They double', 'They stay the same', 'They go to the workers'),
    mc('What guides you through a work zone?', 'Signs, cones and barriers', 'The car in front of you', 'Your navigation app'),
  ]),
  fact('near-crash', '18.13', 'Stay away from crash scenes if you can. Help gets there faster when the road is clear.', 'money/Causes of Collisions', [
    mc('You hear there is a crash on your route. What is best?', 'Take another road if you can', 'Go and see if you can help', 'Drive by slowly to take a look'),
  ]),
])
