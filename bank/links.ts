/** Which facts each of the app's 96 rules teaches, so an answer about a rule also counts as evidence about the facts. */
export const RULE_FACTS: Record<string, string> = {
  's-stop': 'stop stop-where', 's-yield': 'yield', 's-wrongway': 'do-not-enter wrong-way', 's-rail': 'railroad-sign rail-flash', 's-school': 'school', 's-shape': 'diamond rule-shape',
  's-circle': 'red-circle no-u-turn', 's-lanesigns': 'merge lane-ends', 's-roadsigns': 'slippery winding two-way divided', 's-red': 'red right-on-red', 's-redarrow': 'red-arrow', 's-flashred': 'flash-red',
  's-yellow': 'yellow yellow-stop flash-yellow', 's-dark': 'light-out', 's-green': 'never-block blocked-green fresh-green',
  'l-yellow': 'yellow-lines mixed-yellow solid-yours double-yellow', 'l-barrier': 'barrier', 'l-white': 'broken-white solid-white', 'l-center': 'center-turn center-lane-sign', 'l-hov': 'carpool diamond-lane-sign',
  'l-turnout': 'turnout', 'l-bikelane': 'bike-lane-200 bike-lane-turn', 'l-change': 'shoulder-check blind-spot lane-gap', 'l-signal': 'signal-100 signal-5 signal-when', 'l-right': 'right-turn-lanes right-turn-slow',
  'l-left': 'left-turn-lane left-from-one-way wheels-straight', 'l-leftred': 'left-on-red', 'l-uturn': 'u-turn-ok u-turn-home', 'l-merge': 'merge-speed enter-gap merge-gap', 'l-pass': 'no-pass pass-right pass-gap',
  'y-fourway': 'first-come tie-right', 'y-tee': 't-road', 'y-left': 'left-yields oncoming-left', 'y-ped': 'unmarked-corner stopped-car ped-crossing', 'y-blind': 'blind cane-in blind-wait', 'y-round': 'roundabout-way roundabout-left',
  'y-hill': 'steep-road', 'y-siren': 'emergency emergency-crossing', 'y-moveover': 'move-over', 'y-bus': 'school-bus school-bus-divided', 'y-truck': 'no-zone leave-no-zone truck-stop', 'y-bike': 'pass-bike',
  'y-moto': 'moto-lane moto-rights', 'y-rail': 'streetcar-10 safety-zone light-rail', 'y-work': 'work-zone work-marks',
  'p-basic': 'basic-speed fog-ticket', 'p-max': 'max-65 two-lane-55', 'p-25': 'home-25 school-25', 'p-15': 'alley-15 blind-15 rail-15', 'p-tracks': 'rail-wait rail-room rail-gates', 'p-beams': 'dim-300',
  'p-lights': 'lights-time lights-any rain-low', 'p-follow': 'three-seconds cut-in', 'p-slow': 'left-lane-slow too-slow', 'p-hill': 'downhill-curb uphill-curb uphill-no-curb downhill-no-curb', 'p-curb': 'red-curb green-curb',
  'p-hydrant': 'hydrant fire-station', 'p-nopark': 'sidewalk', 'p-tractor': 'slow-vehicle',
  'd-scan': 'scan-10 scan-around', 'd-blind': 'blind-spot', 'd-tailgate': 'tailgated-move tailgated-space', 'd-weather': 'wet-slower', 'd-firstrain': 'first-rain bridges', 'd-hydro': 'hydroplane', 'd-skid': 'skid-gas skid-steer',
  'd-brakes': 'brake-fail', 'd-edge': 'off-pavement', 'd-fog': 'fog-low', 'd-glare': 'glare', 'd-breakdown': 'breakdown warn-behind', 'd-hazards': 'middle-course',
  'a-bac': 'bac-adult bac-young bac-probation', 'a-consent': 'consent', 'a-open': 'open-container', 'a-meds': 'medicine', 'a-belts': 'belts-always belts-16 belts-snug air-bag', 'a-child': 'child-seat rear-facing',
  'a-alone': 'child-alone child-watch', 'a-phone': 'phone-rings phone-hands-free', 'a-cabin': 'smoking headphones cargo', 'a-crash': 'swap-details parked-car move-car', 'a-sr1': 'sr1', 'a-insurance': 'insurance proof',
  'a-days': 'sell-5', 'a-points': 'lose-license', 'a-police': 'pulled-over flee',
}

/** Rules in the current handbook that none of the 20 practice tests ask about. The real test may, so the instructor teaches them too. */
export const HANDBOOK_ONLY: Record<string, string> = {
  's-yellowarrow': 'lights', 'l-yieldline': 'lines', 'y-officer': 'crash', 'p-daylight': 'park', 'p-parallel': 'park', 'd-abs': 'night', 'd-blowout': 'trouble', 'd-wind': 'night', 'a-permit': 'crash',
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
