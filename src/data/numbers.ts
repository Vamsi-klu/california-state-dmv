/** Numbers the test likes to ask about, as flip cards. */
export const NUMBERS: { group: string; cards: [string, string][] }[] = [
  { group: 'Speed', cards: [
    ['Alley or blind intersection', '15 mph'], ['Homes, shops, and schools with children outside', '25 mph'], ['Two-lane undivided highway', '55 mph'], ['Towing a trailer', '55 mph'],
    ['Most highways', '65 mph'], ['Passing a stopped streetcar at a safety zone', '10 mph'], ['Cannot see past 100 feet', '30 mph'], ['Ice', '5 mph'],
    ['Some school zones', '15 mph'], ['Small electric vehicles (NEV), at most', '25 mph'],
  ] },
  { group: 'Distance', cards: [
    ['Signal before a turn', '100 feet'], ['No passing near an intersection, bridge or tunnel', '100 feet'], ['Center left turn lane, longest drive', '200 feet'], ['Enter a bike lane before a turn', '200 feet'],
    ['Stay behind a fire engine with its siren on', '300 feet'], ['Dim high beams, following a car', '300 feet'], ['Dim high beams, oncoming car', '500 feet'], ['Space when passing a bicyclist', '3 feet'],
    ['Gap you need to enter city traffic', '150 feet'], ['Gap you need to enter a highway', '300 feet'], ['A car at 55 mph can stop within', '300 feet'], ['A big truck at 55 mph can need', '400 feet'],
    ['Hill or curve ahead when you pass, at least', '1/3 mile'], ['Honk on a mountain road when you cannot see', '200 feet'],
  ] },
  { group: 'Parking', cards: [
    ['Fire hydrant', '15 feet'], ['Crosswalk', '20 feet'], ['From the curb', '18 inches'], ['Sidewalk ramp for disabled persons', '3 feet'],
  ] },
  { group: 'Time', cards: [
    ['Following distance', '3 seconds'], ['Signal before a freeway lane change', '5 seconds'], ['Scan the road ahead', '10 seconds'], ['Headlights on after sunset', '30 minutes'],
    ['Signal before a freeway exit', '5 seconds'], ['A car left on a freeway may be towed after', '4 hours'],
  ] },
  { group: 'Alcohol and paperwork', cards: [
    ['BAC limit, over 21', '0.08%'], ['BAC limit, under 21', '0.01%'], ['BAC limit, passenger for hire', '0.04%'], ['Tell DMV you sold your car', '5 days'],
    ['Tell DMV you moved', '10 days'], ['Report a collision to DMV', '10 days'], ['New resident registers a car', '20 days'], ['Points in 12 months that can suspend you', '4 points'],
    ['Report a crash with injuries to law enforcement', '24 hours'], ['DUI conviction, up to', '6 months in jail'], ['A DUI stays on your record', '10 years'], ['Under 21 with alcohol, car impounded up to', '30 days'],
    ['Passing a school bus that flashes red, up to', '$1,000'], ['Insurance for one person hurt or killed', '$30,000'],
  ] },
]
