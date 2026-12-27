/** Which facts each rule of the plan teaches, so an answer about a rule also counts as evidence about the facts. */
export const RULE_FACTS: Record<string, string> = {
  's-stop': 'stop stop-where octagon', 's-yield': 'yield yield-shape yield-place', 's-wrongway': 'do-not-enter wrong-way', 's-rail': 'railroad-sign rail-flash', 's-school': 'school', 's-shape': 'diamond rule-shape',
  's-circle': 'red-circle no-u-turn', 's-lanesigns': 'merge lane-ends', 's-roadsigns': 'slippery winding two-way divided', 's-red': 'red right-on-red', 's-redarrow': 'red-arrow', 's-flashred': 'flash-red',
  's-yellow': 'yellow yellow-stop flash-yellow', 's-dark': 'light-out', 's-green': 'never-block blocked-green fresh-green',
  'l-yellow': 'yellow-lines mixed-yellow solid-yours double-yellow broken-yellow cross-to-turn', 'l-barrier': 'barrier', 'l-white': 'broken-white solid-white', 'l-center': 'center-turn center-lane-sign', 'l-hov': 'carpool diamond-lane-sign hov-name',
  'l-turnout': 'turnout', 'l-bikelane': 'bike-lane-200 bike-lane-turn', 'l-change': 'shoulder-check blind-spot lane-gap signal-every', 'l-signal': 'signal-100 signal-5 signal-when', 'l-right': 'right-turn-lanes right-turn-slow',
  'l-left': 'left-turn-lane left-from-one-way wheels-straight signal-left-lane', 'l-leftred': 'left-on-red', 'l-uturn': 'u-turn-ok u-turn-home u-turn-business u-turn-divided', 'l-merge': 'merge-speed enter-gap merge-gap', 'l-pass': 'no-pass pass-right pass-gap off-road rail-pass',
  'y-fourway': 'first-come tie-right', 'y-tee': 't-road', 'y-left': 'left-yields oncoming-left', 'y-ped': 'unmarked-corner stopped-car ped-crossing', 'y-blind': 'blind cane-in blind-wait quiet-cars', 'y-round': 'roundabout-way roundabout-left',
  'y-hill': 'steep-road', 'y-siren': 'emergency emergency-crossing near-crash', 'y-moveover': 'move-over', 'y-bus': 'school-bus school-bus-divided', 'y-truck': 'no-zone leave-no-zone truck-stop', 'y-bike': 'pass-bike car-door',
  'y-moto': 'moto-lane moto-rights moto-look', 'y-rail': 'streetcar-10 safety-zone light-rail', 'y-work': 'work-zone work-marks work-sudden orange',
  'p-basic': 'basic-speed fog-ticket', 'p-max': 'max-65 two-lane-55 tow-lanes', 'p-25': 'home-25 school-25', 'p-15': 'alley-15 blind-15 rail-15 blind-what', 'p-tracks': 'rail-wait rail-room rail-gates', 'p-beams': 'dim-300',
  'p-lights': 'lights-time lights-any rain-low', 'p-follow': 'three-seconds cut-in', 'p-slow': 'left-lane-slow too-slow', 'p-hill': 'downhill-curb uphill-curb uphill-no-curb downhill-no-curb hill-brake', 'p-curb': 'red-curb green-curb disabled-space',
  'p-hydrant': 'hydrant fire-station', 'p-nopark': 'sidewalk', 'p-tractor': 'slow-vehicle',
  'd-scan': 'scan-10 scan-around', 'd-blind': 'blind-spot back-shoulders', 'd-tailgate': 'tailgated-move tailgated-space', 'd-weather': 'wet-slower', 'd-firstrain': 'first-rain bridges', 'd-hydro': 'hydroplane puddle', 'd-skid': 'skid-gas skid-steer',
  'd-brakes': 'brake-fail', 'd-edge': 'off-pavement', 'd-fog': 'fog-low', 'd-glare': 'glare', 'd-breakdown': 'breakdown warn-behind', 'd-hazards': 'middle-course',
  'a-bac': 'bac-adult bac-young bac-probation', 'a-consent': 'consent', 'a-open': 'open-container', 'a-meds': 'medicine mixing tolerance', 'a-belts': 'belts-always belts-16 belts-snug air-bag', 'a-child': 'child-seat rear-facing',
  'a-alone': 'child-alone child-watch', 'a-phone': 'phone-rings phone-hands-free phone-emergency', 'a-cabin': 'smoking headphones cargo', 'a-crash': 'swap-details parked-car move-car', 'a-sr1': 'sr1', 'a-insurance': 'insurance proof',
  'a-days': 'sell-5', 'a-points': 'lose-license', 'a-police': 'pulled-over flee proof',
  's-colors': 'warning-color rule-color orange green-sign blue-sign hospital', 's-ahead': 'stop-ahead yield-ahead signal-ahead', 's-bends': 'curve sharp-turn double-curve big-arrow curve-brake', 's-crossings': 'cross-road side-road pedestrian roundabout-sign', 's-hill': 'hill dip divided-ends', 's-onlysigns': 'left-only straight-or-left u-turn-only one-way painted-arrow', 's-nosigns': 'no-right no-turn-on-red left-yield-green do-not-pass pennant', 's-arrows': 'green-arrow arrow-with-red green-arrow-yield yellow-arrow',
  'l-numbers': 'lane-one pass-left', 'l-exit': 'exit-lane exit-only solid-white signal-when', 'l-gaps': 'enter-gap lane-gap', 'l-howpass': 'signal-to-pass pass-left pass-no-assume no-pass-driveway pass-return pass-gap shoulder-check', 'l-bepassed': 'being-passed weaving make-room stagger', 'l-finish': 'one-way-left', 'l-hands': 'hand-left hand-right hand-stop signal-curb signal-hold',
  'y-walk': 'flash-hand ped-duty green-ped', 'y-people': 'no-crosswalk red-ped midblock turning-ped eye-contact ped-crossing unmarked-corner', 'y-enter': 'driveway already-in never-assume give-it-up no-sign pulling-out oncoming-left', 'y-bikeplace': 'bike-edge bike-left sharrow bike-line', 'y-bikerules': 'bike-rights bike-night', 'y-bigtruck': 'truck-swing truck-space truck-tailgate truck-looks-slow leave-no-zone', 'y-school': 'crossing-guard near-kids school-bus-fine', 'y-roundlanes': 'roundabout-left',
  'p-flow': 'speed-limit-sign flow-70 go-with-flow slow-no-sign ticket-at-limit gravel', 'p-curves': 'curve-brake curve-why hilltop', 'p-stopping': 'stop-55 stop-distance too-close you-tailgate more-space tailgated-space truck-space', 'p-train': 'rail-expect rail-pass rail-gates', 'p-slowkinds': 'nev', 'p-noparkmore': 'no-parking parking-hours crosswalk-bridge disabled-space', 'p-freeway': 'freeway-stop', 'p-backing': 'back-walk back-shoulders back-window back-focus back-one-hand',
  'd-night': 'night-stop night-people', 'd-prevent': 'slick-moves slick-curves slick-brake puddle ice-lock more-space curve-brake', 'd-water': 'flooded', 'd-around': 'set-mirrors mirrors-often check-behind car-door', 'd-warn': 'horn pulling-out warn-behind traffic-break breakdown', 'd-engine': 'exhaust', 'd-wheel': 'hand-over-hand back-one-hand', 'd-causes': 'causes too-slow',
  'a-bacwhat': 'bac-name bac-up low-bac', 'a-dui': 'dui-jail dui-program dmv-action', 'a-young': 'young-year bac-young', 'a-carry': 'pickup-people pickup-animals', 'a-flee': 'flee-injury flee reckless lose-license', 'a-license': 'class-c privilege', 'a-seats': 'belts-who belts-work belts-snug rear-facing child-seat',
}

/** Rules in the current handbook that none of the 20 practice tests ask about. The real test may, so the instructor teaches them too. */
export const HANDBOOK_ONLY: Record<string, string> = {
  's-yellowarrow': 'lights', 'l-yieldline': 'lines', 'y-officer': 'crash', 'p-daylight': 'park', 'p-parallel': 'park', 'd-abs': 'night', 'd-blowout': 'trouble', 'd-wind': 'night', 'a-permit': 'crash',
  'l-busturn': 'turns', 'a-minor': 'crash',
}

/** Things people mix up. Seeing two of them close together makes the difference clear. */
export const ALIKE: string[] = [
  'divided divided-ends two-way', 'merge lane-ends', 'cross-road side-road railroad-sign', 'sharp-turn curve double-curve winding big-arrow', 'stop-ahead yield-ahead signal-ahead',
  'octagon yield-shape diamond rule-shape pennant school', 'warning-color rule-color green-sign blue-sign orange', 'do-not-enter wrong-way', 'no-right no-u-turn red-circle no-turn-on-red',
  'red-arrow arrow-with-red green-arrow yellow-arrow', 'flash-red flash-yellow light-out yellow', 'broken-yellow mixed-yellow solid-yours double-yellow barrier', 'broken-white solid-white exit-lane',
  'left-on-red right-on-red one-way-left left-from-one-way', 'u-turn-ok u-turn-home u-turn-business u-turn-divided', 'hand-left hand-right hand-stop', 'tie-right first-come t-road already-in',
  'downhill-curb downhill-no-curb uphill-no-curb uphill-curb', 'red-curb green-curb', 'home-25 school-25 alley-15 blind-15 rail-15 streetcar-10', 'max-65 two-lane-55', 'three-seconds signal-5 scan-10',
  'signal-100 bike-lane-200 dim-300', 'sell-5 sr1', 'bac-adult bac-young bac-probation', 'skid-steer skid-gas hydroplane ice-lock', 'child-seat rear-facing belts-who belts-16', 'school-bus school-bus-divided safety-zone',
  'fog-low rain-low dim-300 glare', 'tailgated-space tailgated-move cut-in', 'blind cane-in blind-wait',
]
