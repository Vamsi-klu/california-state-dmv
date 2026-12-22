import { dial, fact, group, illegal, legal, mc } from './make.ts'

const PHONE = 'safe3/Cell Phones and Texting'
const OTHER = 'laws3/Other Important Roadway Information'
const BELT = 'safe2/Seat Belts'
const CHILD = 'safe2/Child Restraint System and Safety Seats'
const ALONE = 'safe2/Unattended Children and Pets'
const BACSEC = 'dui/Blood Alcohol Concentration (BAC) Limits'
const ARREST = 'dui/DUI Arrests'
const CONVICT = 'dui/DUI Convictions'
const DUI = 'dui/Section 9: Alcohol and Drugs'
const CRASH = 'money/What to Do if You Are in a Collision'
const BAC: [number, number, number] = [0, 0.15, 0.01]
const FIT = 'From January 1, 2027, children from 8 to 15 must also pass a five-step belt fit check, or stay in a booster seat (AB 435).'

export const car = group('car', 'Belts, kids and phones', 'What may and may not happen inside your car', [
  fact('phone-rings', '6.24 7.6', 'If your phone rings while you drive, let it go to voicemail.', PHONE, [
    mc('Your phone rings while you drive and you have no hands-free device. What do you do?', 'Let it go to voicemail', 'Check who it is, then decide', 'Answer it and keep it short'),
  ]),
  fact('phone-emergency', '2.4 3.13', 'The only call you may make with a phone in your hand is a call for emergency help.', PHONE, [
    mc('When may you hold a phone and make a call while driving?', 'When you call for emergency help', 'When you are stopped at a red light', 'When the call takes under a minute'),
    legal('You see a bad crash. You hold your phone and call 911 while you drive.'),
  ]),
  fact('phone-hands-free', '4.26', 'If you must use a phone, use it hands-free and keep both hands on the wheel.', PHONE, [
    mc('What is the safest way to use a phone if you really must?', 'Hands-free, with both hands on the wheel', 'In your lap, where you can reach it', 'On speaker, held near your ear'),
  ]),
  fact('headphones', '5.16 8.15 16.32 1.32', 'It is illegal to cover both ears with headphones or earplugs while you drive.', 'intro/Section 5: An Introduction to Driving', [
    illegal('You drive with headphones over both ears, at low volume.'),
    mc('Which of these is against the law while you drive?', 'Wearing headphones on both ears', 'Adjusting your side mirrors', 'Using an inside light'),
  ]),
  fact('smoking', '8.9 9.9', 'Never smoke in a car when anyone under 18 is in it.', OTHER, [
    illegal('Your own 12-year-old is in the car. You open the window and smoke.'),
  ]),
  fact('belts-always', '1.24 14.24', 'Everyone wears a seat belt on every ride. Without one you can get a ticket.', BELT, [
    mc('When must you wear a seat belt?', 'On every ride', 'Only on freeways', 'Only in the front seat'),
  ]),
  fact('belts-work', '4.18', 'A seat belt raises your chance of surviving most crashes.', BELT, [
    mc('What does a seat belt do in a crash?', 'Raises your chance of surviving', 'Keeps you from being thrown to safety', 'Nothing, if the car has air bags'),
  ]),
  fact('belts-snug', '8.8', 'Wear the shoulder belt snug across your chest. Never wear it loose or behind your back.', BELT, [
    mc('How should your shoulder belt sit?', 'Snug across your chest', 'Loose, so you can lean forward', 'Under your arm'),
  ]),
  fact('belts-who', '13.10 17.11', 'From age 8, or 4 feet 9 inches tall, passengers wear a seat belt. Younger, smaller children need a child seat.', CHILD, [
    dial('Under the rule in the current handbook, from what age may a passenger use a regular seat belt, even if they are short?', 8, 'years old', [1, 16, 1], [6, 10]),
  ], { note: FIT }),
  fact('belts-16', '7.20', 'If a passenger under 16 is not wearing a belt, you can get the ticket.', BELT, [
    dial('You can get the ticket when an unbelted passenger is younger than what age?', 16, 'years old', [6, 21, 1], [12, 18]),
  ]),
  fact('child-seat', '15.31 5.21 10.26', 'A child who is under 8 and under 4 feet 9 inches rides in a child seat in the back.', CHILD, [
    mc('Which child must ride in a child seat?', '7 years old, 4 feet 5 inches tall', '7 years old, 4 feet 10 inches tall', '9 years old, 4 feet 5 inches tall'),
    mc('A child is 6 years old. How tall must they be to use a seat belt instead of a child seat?', '4 feet 9 inches', '4 feet 2 inches', '5 feet 2 inches'),
  ], { note: `The practice site says a 9-year-old who is 4 feet 7 inches needs a child seat. California's handbook lets any child of 8 use a belt. ${FIT}` }),
  fact('rear-facing', '6.34', 'Never put a rear-facing child seat in front of an air bag.', CHILD, [
    illegal('Your car has a passenger air bag. You put a rear-facing baby seat in the front.'),
  ]),
  fact('child-alone', '2.1 17.22 9.7', 'Never leave a child of 6 or younger alone in a car, even strapped into a child seat.', ALONE, [
    dial('A child of what age or younger may not be left alone in a car?', 6, 'years old', [1, 16, 1], [4, 8]),
    illegal('Your 5-year-old is asleep in the child seat. You lock the car and run into the shop alone.'),
  ]),
  fact('child-watch', '12.15', 'A young child may stay in the car only with someone who is 12 or older.', ALONE, [
    dial('How old must someone be to watch a 5-year-old in a parked car?', 12, 'years old', [6, 21, 1], [10, 16]),
  ]),
  fact('air-bag', '3.19', 'Sit at least 10 inches from the air bag.', 'safe2/Air Bags', [
    dial('How far should you sit from the air bag cover, at least?', 10, 'inches', [2, 24, 2], [2, 20]),
  ]),
  fact('pickup-animals', '4.19 8.30', 'An animal in the back of a pickup must be properly secured.', OTHER, [
    mc('When may your dog ride in the back of a pickup?', 'When it is properly secured', 'When the tailgate is closed', 'When the sides are 18 inches high'),
  ]),
  fact('pickup-people', '11.12 16.26', 'People may ride in the back of a pickup only in real seats with seat belts.', OTHER, [
    mc('When may someone ride in the back of a pickup?', 'In a fixed seat with a seat belt', 'Under a camper shell', 'When the sides are 24 inches high'),
    legal('Your pickup bed has a fixed seat with a seat belt. A friend rides there, buckled in.'),
  ]),
  fact('cargo', '6.2', 'Cargo that sticks out more than 4 feet behind needs a red or orange flag. At night it needs two red lights.', OTHER, [
    dial('Cargo needs a flag or lights when it sticks out more than how many feet behind the bumper?', 4, 'feet', [1, 10, 1], [2, 6]),
  ]),
])

export const dui = group('dui', 'Alcohol and drugs', 'Limits, tests and what a DUI costs', [
  fact('bac-adult', '15.35 19.7', 'At 21 or older, driving with a BAC of 0.08% or more is illegal.', BACSEC, [
    dial('You are over 21. At what BAC does driving become illegal?', 0.08, '%', BAC, [0.05, 0.1]),
  ]),
  fact('bac-young', '4.29 14.2', 'Under 21, driving with a BAC of 0.01% or more is illegal.', BACSEC, [
    dial('A driver is under 21. At what BAC does driving become illegal?', 0.01, '%', BAC, [0.05, 0.08]),
  ]),
  fact('bac-probation', '16.6', 'On DUI probation the limit is 0.01%, at any age.', BACSEC, [
    mc('A 40-year-old driver is on DUI probation. What BAC is illegal for them?', '0.01% or higher', '0.08% or higher', '0.04% or higher'),
  ]),
  fact('young-year', '11.18', 'Under 21 with a BAC of 0.01% or more, you can lose your license for one year.', 'dui/Consuming alcohol:', [
    mc('A driver under 21 tests at 0.01%. How long can they lose their license?', 'One year', 'One month', 'Six months'),
  ]),
  fact('bac-name', '16.9 8.6', 'BAC is blood alcohol concentration: the percentage of alcohol in your blood.', BACSEC, [
    mc('What does BAC measure?', 'The percentage of alcohol in your blood', 'The number of drinks you had', 'The ounces of alcohol in your body'),
  ]),
  fact('bac-up', '18.35', 'The higher your BAC, the more impaired you are.', BACSEC, [
    mc('What happens as your BAC goes up?', 'You become more impaired', 'You react faster', 'You get used to it and drive normally'),
  ]),
  fact('consent', '1.15 10.4 18.14', 'By driving in California you agree to a breath, blood or urine test if an officer suspects DUI.', ARREST, [
    mc('When did you agree to a test for alcohol in your breath, blood or urine?', 'When you chose to drive in California', 'Only after a crash', 'Only after you have been drinking'),
    mc('You are arrested for DUI. What about the chemical test?', 'You must agree to it', 'You may refuse with no penalty', 'You may take it on another day'),
  ]),
  fact('dmv-action', '7.17', 'After a DUI arrest, DMV can suspend your license on its own. That is separate from any court case.', ARREST, [
    mc('You are arrested for driving over the legal limit. What can DMV do?', 'Take action against your license', 'Nothing until a court decides', 'Test you every three months'),
  ]),
  fact('dui-jail', '5.12 12.17', 'A DUI conviction can bring up to six months in jail.', CONVICT, [
    dial('A DUI conviction can mean up to how many months in jail?', 6, 'months', [1, 18, 1], [3, 12]),
  ]),
  fact('dui-program', '2.20', 'After a DUI conviction you must complete a DUI program.', CONVICT, [
    mc('Which of these must you do after a DUI conviction?', 'Complete a DUI program', 'Sell your car', 'Wait five years to drive again'),
  ]),
  fact('open-container', '3.34 11.6', 'An open container goes in the trunk, never in the glove box or under a seat.', 'dui/Use or Possession of Alcohol or Cannabis Products in a Vehicle', [
    mc('Where may you keep an open bottle of alcohol while you drive?', 'In the trunk', 'In the glove box', 'Under the front seat'),
    illegal('You put a half-empty bottle of wine in the glove box and drive home.'),
  ]),
  fact('low-bac', '6.27', 'Even below the legal limit, alcohol can make you a worse driver.', BACSEC, [
    mc('Your BAC is low, below the legal limit. Which is true?', 'Your driving may still be impaired', 'Your judgment cannot be affected', 'You are safe to drive'),
  ]),
  fact('medicine', '15.9 13.21 17.24', 'Cannabis and medicine can impair you too, even without a prescription. Read the label before you drive.', DUI, [
    mc('Which drugs can make you unsafe to drive?', 'Any of them, even cold medicine', 'Only illegal drugs', 'Only drugs that make you sleepy'),
    mc('You start a new medicine. What should you do before you drive?', 'Read the label for side effects', 'Drink a cup of coffee', 'Plan several rest stops'),
  ]),
  fact('mixing', '14.21 17.33', 'Alcohol and drugs together hit harder than either one alone, and can kill you.', '', [
    mc('What happens when you mix alcohol with other drugs?', 'The effect is stronger than either alone', 'They cancel out, so you feel normal', 'The alcohol leaves your body faster'),
  ], { extra: true }),
  fact('tolerance', '9.21', 'Your tolerance for alcohol goes down as you get older.', DUI, [
    mc('How does age change your tolerance for alcohol?', 'It goes down as you age', 'It goes up as you age', 'It stays the same for life'),
  ]),
])

export const crash = group('crash', 'Crashes, police and paperwork', 'Who to call, what to show and by when', [
  fact('move-car', '6.13 10.29 13.28 14.9', 'Small crash and nobody hurt? Move your car out of traffic if you can.', CRASH, [
    mc('You have a small crash and nobody is hurt. What do you do with your car?', 'Move it out of traffic, if possible', 'Leave it there until police arrive', 'Leave it there until you have photos'),
    mc('After a small crash your car blocks a lane. Nobody is hurt. What comes first?', 'Getting it out of the traffic lane', 'Taking photos of it in the lane', 'Calling your insurance company'),
  ]),
  fact('swap-details', '3.30 19.14', 'After a crash, swap details with the others involved. Show your license, registration, insurance and current address.', CRASH, [
    mc('What must you show the other driver after a crash?', 'License, registration, insurance, address', 'Your license and nothing else', 'Your insurance card and phone number'),
    mc('Who must you exchange details with after a crash?', 'The others involved in it', 'Everyone who saw it', 'Only the driver at fault'),
  ]),
  fact('proof', '9.30', 'Show proof of insurance after a crash and when an officer stops you.', 'roads2/Your Rights During the Enforcement Stop', [
    mc('When must you show proof of insurance to an officer?', 'After a crash or when you are cited', 'Only after a crash', 'Only when you register your car'),
  ]),
  fact('parked-car', '7.13 19.9 16.7 9.4', 'Hit a parked car and cannot find the owner? Leave a note with your name, phone and address. Tell the police.', CRASH, [
    mc('You hit a parked car and cannot find the owner. What must you do?', 'Leave a note and report it to the police', 'Wait an hour, then you may leave', 'Call your insurance when you get home'),
    mc('What goes in the note you leave on a parked car you hit?', 'Your name, phone number and address', 'Your license plate number, nothing else', 'The time of the crash, nothing else'),
  ]),
  fact('sr1', '8.33 15.27 20.28 12.26 18.3', 'Report a crash to DMV within 10 days if anyone is hurt or damage is over $1,000. The form is the SR 1.', 'money/Reporting a Collision', [
    dial('Someone was hurt in a crash. Within how many days must you report it to DMV?', 10, 'days', [5, 60, 5], [5, 30]),
    mc('When must you send DMV an SR 1 crash report?', 'When anyone is hurt', 'Only when you caused the crash', 'Only when damage is over $5,000'),
  ]),
  fact('causes', '11.34 17.27', 'Unsafe speed, distraction, improper turns and following too closely cause many crashes.', 'money/Causes of Collisions', [
    mc('Which of these is a common cause of crashes?', 'Driving too fast for conditions', 'Scanning the road ahead', 'Too many people walking'),
  ]),
  fact('insurance', '4.30', 'Insurance protects you and the people you may hurt. California requires it.', 'money/Insurance Requirements', [
    mc('Why does car insurance matter?', 'It protects you and other people', 'It lets you drive faster', 'It keeps points off your record'),
  ]),
  fact('sell-5', '1.23 2.6 7.34 10.20 8.3 6.14 5.4', 'Tell DMV within 5 days when you sell or transfer your car.', 'reg/Buying or Selling a Vehicle', [
    dial('You sold your car. Within how many days must you tell DMV?', 5, 'days', [5, 60, 5], [10, 15]),
    mc('Which of these must you tell DMV about within 5 days?', 'You sold your car', 'You painted your car', 'You got a traffic ticket'),
  ]),
  fact('class-c', '11.23 13.18 14.11', 'A Class C license covers normal cars. It covers housecars up to 40 feet. It covers three-axle vehicles of 6,000 pounds or less.', '', [
    mc('Which of these may you drive with a regular Class C license?', 'A housecar that is 40 feet long', 'Any three-axle truck', 'A truck that pulls two trailers'),
    mc('Which three-axle vehicle may you drive with a Class C license?', 'One that weighs 6,000 pounds or less', 'One that weighs 26,000 pounds or less', 'Any, as long as it is not for work'),
  ], { extra: true }),
  fact('privilege', '12.24', 'A driver\'s license is a privilege, not a right. It can be taken away.', '', [
    mc('What is a driver\'s license, in the eyes of the law?', 'A privilege', 'A right', 'A reward for good driving'),
  ], { extra: true }),
  fact('lose-license', '12.28', 'A hit-and-run, or reckless driving that hurts someone, costs you your license.', 'laws3/Suspension or Revocation', [
    mc('Which conviction makes DMV take away your license?', 'Hit-and-run', 'Parking in a red zone', 'Driving with a broken taillight'),
  ]),
  fact('pulled-over', '13.23', 'Police behind you? Turn on your right signal and stop fully on the right shoulder.', 'roads2/During a Law Enforcement Stop', [
    mc('An officer signals you to pull over. What do you do first?', 'Turn on your right turn signal', 'Stop on the center median', 'Get out so they can see you'),
  ]),
  fact('flee', '11.4', 'Fleeing from police is a crime with up to one year in county jail.', 'laws3/Evading Law Enforcement', [
    mc('An officer signals you to stop and you drive away instead. What can you get?', 'Up to one year in county jail', 'A warning and a citation', 'Points on your record, nothing more'),
  ]),
  fact('flee-injury', '12.20', 'If someone is badly hurt while you flee, it can be up to seven years in state prison.', 'laws3/Evading Law Enforcement', [
    dial('You flee from police and someone is seriously hurt. Up to how many years in state prison can you get?', 7, 'years', [1, 15, 1], [3, 10]),
  ]),
  fact('reckless', '11.15', 'Reckless driving can bring a fine, jail, or both.', 'laws3/Speed Contests and Reckless Driving', [
    mc('What can reckless driving that hurts someone bring?', 'A fine, jail, or both', 'A fine, but never jail', 'A driving class'),
  ]),
])
