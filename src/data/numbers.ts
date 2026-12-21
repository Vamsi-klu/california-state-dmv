/** Numbers the test likes to ask about, as flip cards. */
export const NUMBERS: { group: string; cards: [string, string][] }[] = [
  { group: 'Speed', cards: [
    ['Alley or blind intersection', '15 mph'], ['Homes, shops, and schools with children outside', '25 mph'], ['Two-lane undivided highway', '55 mph'], ['Towing a trailer', '55 mph'],
    ['Most highways', '65 mph'], ['Passing a stopped streetcar at a safety zone', '10 mph'], ['Cannot see past 100 feet', '30 mph'], ['Ice', '5 mph'],
  ] },
  { group: 'Distance', cards: [
    ['Signal before a turn', '100 feet'], ['No passing near an intersection, bridge or tunnel', '100 feet'], ['Center left turn lane, longest drive', '200 feet'], ['Enter a bike lane before a turn', '200 feet'],
    ['Stay behind a fire engine with its siren on', '300 feet'], ['Dim high beams, following a car', '300 feet'], ['Dim high beams, oncoming car', '500 feet'], ['Space when passing a bicyclist', '3 feet'],
  ] },
  { group: 'Parking', cards: [
    ['Fire hydrant', '15 feet'], ['Crosswalk', '20 feet'], ['From the curb', '18 inches'], ['Sidewalk ramp for disabled persons', '3 feet'],
  ] },
  { group: 'Time', cards: [
    ['Following distance', '3 seconds'], ['Signal before a freeway lane change', '5 seconds'], ['Scan the road ahead', '10 seconds'], ['Headlights on after sunset', '30 minutes'],
  ] },
  { group: 'Alcohol and paperwork', cards: [
    ['BAC limit, over 21', '0.08%'], ['BAC limit, under 21', '0.01%'], ['BAC limit, passenger for hire', '0.04%'], ['Tell DMV you sold your car', '5 days'],
    ['Tell DMV you moved', '10 days'], ['Report a collision to DMV', '10 days'], ['New resident registers a car', '20 days'], ['Points in 12 months that can suspend you', '4 points'],
  ] },
]
