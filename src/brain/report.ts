/* Written by scripts/train/run.ts. Do not edit by hand. */

/** How learners did in the exam after practicing one way. All ways had the same learners with the same time. Intervals are 95%. */
export interface PolicyScore {
  name: string
  /** Average right answers out of 36 on test day, with its interval, and the share who pass. */
  score: number; low: number; high: number; pass: number
  /** Points more than working through the tests in order, on the same learners: average, low, high. */
  overTests: [number, number, number]
  /** Points that the coach, learning live, is ahead of this way, and the same for the share who pass. */
  coachAhead: [number, number, number]
  coachAheadPass: [number, number, number]
}
/** How well each model predicted answers of learners it had never seen. Lower is better for the first two, higher for the last. */
export interface ExpertScore { name: string; logLoss: number; brier: number; auc: number }
/** How honest the forecast was, averaged over learners, `after` so many answers or so many days of the plan. */
export interface Honesty {
  after: number; learners: number
  /** The chance to pass that it gave, and the true one. */
  said: number; true: number
  /** How often the truth was inside the likely range, and how wide that range was. */
  inside: number; wide: number
}
export interface Comparison {
  learners: number
  /** Score before any practice. */
  before: number
  /** On drives with the coach, by answers, and in the plan, by day. */
  forecast: { answers: Honesty[]; days: Honesty[] }
  policies: PolicyScore[]
  /** Answers that were predicted. */
  answers: number
  experts: ExpertScore[]
}

const main: Comparison = {learners:1000,before:22.96,forecast:{answers:[{after:40,learners:975,said:0.132,true:0.143,inside:0.869,wide:0.319},{after:100,learners:827,said:0.191,true:0.201,inside:0.924,wide:0.39},{after:200,learners:586,said:0.299,true:0.316,inside:0.947,wide:0.515},{after:400,learners:315,said:0.48,true:0.524,inside:0.943,wide:0.624}],days:[{after:1,learners:1000,said:0.144,true:0.154,inside:0.909,wide:0.444},{after:2,learners:1000,said:0.26,true:0.269,inside:0.914,wide:0.573},{after:3,learners:1000,said:0.38,true:0.396,inside:0.98,wide:0.793},{after:4,learners:1000,said:0.571,true:0.623,inside:0.954,wide:0.812},{after:5,learners:1000,said:0.627,true:0.658,inside:0.954,wide:0.745},{after:6,learners:1000,said:0.672,true:0.689,inside:0.95,wide:0.665},{after:7,learners:1000,said:0.713,true:0.717,inside:0.947,wide:0.588},{after:8,learners:1000,said:0.752,true:0.742,inside:0.946,wide:0.522}]},policies:[{name:'tests in order',score:26.44,low:26.24,high:26.64,pass:0.354,overTests:[0,0,0],coachAhead:[1.008,0.961,1.056],coachAheadPass:[0.083,0.077,0.089]},{name:'random',score:25.41,low:25.22,high:25.6,pass:0.239,overTests:[-1.032,-1.086,-0.977],coachAhead:[2.04,1.977,2.103],coachAheadPass:[0.198,0.188,0.207]},{name:'flashcards',score:26.61,low:26.43,high:26.79,pass:0.34,overTests:[0.171,0.109,0.233],coachAhead:[0.837,0.774,0.901],coachAheadPass:[0.097,0.089,0.105]},{name:'most asked first',score:26.91,low:26.71,high:27.1,pass:0.377,overTests:[0.467,0.42,0.514],coachAhead:[0.541,0.491,0.591],coachAheadPass:[0.059,0.054,0.065]},{name:'weakest topic first',score:25.97,low:25.77,high:26.18,pass:0.298,overTests:[-0.467,-0.516,-0.419],coachAhead:[1.476,1.419,1.532],coachAheadPass:[0.139,0.131,0.146]},{name:'biggest gain',score:27.12,low:26.92,high:27.32,pass:0.405,overTests:[0.683,0.636,0.729],coachAhead:[0.326,0.278,0.373],coachAheadPass:[0.032,0.027,0.037]},{name:'untrained coach',score:27.38,low:27.18,high:27.57,pass:0.428,overTests:[0.938,0.889,0.987],coachAhead:[0.07,0.028,0.113],coachAheadPass:[0.009,0.004,0.013]},{name:'the coach',score:27.43,low:27.23,high:27.63,pass:0.433,overTests:[0.988,0.942,1.035],coachAhead:[0.02,-0.021,0.061],coachAheadPass:[0.003,-0.001,0.008]},{name:'the coach, learning live',score:27.45,low:27.25,high:27.65,pass:0.437,overTests:[1.008,0.961,1.056],coachAhead:[0,0,0],coachAheadPass:[0,0,0]}],answers:84080,experts:[{name:'memory',logLoss:0.5607,brier:0.1888,auc:0.661},{name:'skill',logLoss:0.5708,brier:0.1929,auc:0.64},{name:'regression',logLoss:0.5605,brier:0.1887,auc:0.661},{name:'network',logLoss:0.5617,brier:0.1891,auc:0.659},{name:'mix',logLoss:0.5609,brier:0.1888,auc:0.66},{name:'always the average',logLoss:0.5932,brier:0.2017,auc:0.5}]}
const other: Comparison = {learners:1000,before:22.2,forecast:{answers:[{after:40,learners:931,said:0.095,true:0.061,inside:0.917,wide:0.255},{after:100,learners:759,said:0.119,true:0.081,inside:0.95,wide:0.287},{after:200,learners:476,said:0.19,true:0.119,inside:0.96,wide:0.409},{after:400,learners:225,said:0.307,true:0.22,inside:0.969,wide:0.543}],days:[{after:1,learners:1000,said:0.072,true:0.043,inside:0.894,wide:0.256},{after:2,learners:1000,said:0.122,true:0.056,inside:0.863,wide:0.328},{after:3,learners:1000,said:0.193,true:0.074,inside:0.873,wide:0.554},{after:4,learners:1000,said:0.291,true:0.17,inside:0.853,wide:0.63},{after:5,learners:1000,said:0.303,true:0.194,inside:0.831,wide:0.59},{after:6,learners:1000,said:0.312,true:0.22,inside:0.837,wide:0.55},{after:7,learners:1000,said:0.326,true:0.249,inside:0.854,wide:0.518},{after:8,learners:1000,said:0.34,true:0.28,inside:0.859,wide:0.49}]},policies:[{name:'tests in order',score:24.34,low:24.16,high:24.52,pass:0.167,overTests:[0,0,0],coachAhead:[0.768,0.722,0.815],coachAheadPass:[0.039,0.034,0.043]},{name:'random',score:23.57,low:23.4,high:23.74,pass:0.104,overTests:[-0.774,-0.822,-0.726],coachAhead:[1.542,1.487,1.598],coachAheadPass:[0.102,0.095,0.109]},{name:'flashcards',score:24.54,low:24.38,high:24.7,pass:0.15,overTests:[0.196,0.142,0.25],coachAhead:[0.572,0.516,0.628],coachAheadPass:[0.056,0.05,0.062]},{name:'most asked first',score:24.21,low:24.03,high:24.38,pass:0.141,overTests:[-0.132,-0.186,-0.077],coachAhead:[0.9,0.844,0.956],coachAheadPass:[0.065,0.059,0.07]},{name:'weakest topic first',score:23.93,low:23.75,high:24.1,pass:0.125,overTests:[-0.411,-0.458,-0.365],coachAhead:[1.18,1.127,1.233],coachAheadPass:[0.081,0.075,0.087]},{name:'biggest gain',score:24.87,low:24.7,high:25.05,pass:0.186,overTests:[0.532,0.49,0.574],coachAhead:[0.236,0.191,0.281],coachAheadPass:[0.02,0.016,0.024]},{name:'untrained coach',score:25.08,low:24.9,high:25.26,pass:0.202,overTests:[0.742,0.696,0.787],coachAhead:[0.027,-0.018,0.071],coachAheadPass:[0.004,0,0.008]},{name:'the coach',score:25.13,low:24.95,high:25.31,pass:0.209,overTests:[0.792,0.745,0.838],coachAhead:[-0.023,-0.067,0.02],coachAheadPass:[-0.003,-0.007,0.001]},{name:'the coach, learning live',score:25.11,low:24.93,high:25.29,pass:0.206,overTests:[0.768,0.722,0.815],coachAhead:[0,0,0],coachAheadPass:[0,0,0]}],answers:67522,experts:[{name:'memory',logLoss:0.6256,brier:0.2173,auc:0.614},{name:'skill',logLoss:0.6348,brier:0.2216,auc:0.594},{name:'regression',logLoss:0.625,brier:0.2171,auc:0.615},{name:'network',logLoss:0.6258,brier:0.2174,auc:0.614},{name:'mix',logLoss:0.625,brier:0.2172,auc:0.614},{name:'always the average',logLoss:0.6428,brier:0.2253,auc:0.5}]}

/** Measured on made-up learners, not on people. `other` has learners who forget by another law, guess and slip more, tire sooner and learn less from one explanation. */
export const REPORT = { date: '2026-12-27', weights: '9448cb7f', learners: main.learners, policies: main.policies, experts: main.experts, before: main.before, answers: main.answers, forecast: main.forecast, other }
