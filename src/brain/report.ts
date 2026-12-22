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
  /** On drives with the coach, by answers, and in the seven-day plan, by day. */
  forecast: { answers: Honesty[]; days: Honesty[] }
  policies: PolicyScore[]
  /** Answers that were predicted. */
  answers: number
  experts: ExpertScore[]
}

const main: Comparison = {learners:1000,before:22.98,forecast:{answers:[{after:40,learners:959,said:0.128,true:0.145,inside:0.845,wide:0.288},{after:100,learners:818,said:0.188,true:0.207,inside:0.914,wide:0.372},{after:200,learners:578,said:0.301,true:0.32,inside:0.912,wide:0.446},{after:400,learners:312,said:0.495,true:0.527,inside:0.897,wide:0.472}],days:[{after:1,learners:1000,said:0.122,true:0.122,inside:0.892,wide:0.373},{after:2,learners:1000,said:0.182,true:0.176,inside:0.882,wide:0.426},{after:3,learners:1000,said:0.25,true:0.236,inside:0.904,wide:0.525},{after:4,learners:1000,said:0.284,true:0.259,inside:0.889,wide:0.52},{after:5,learners:1000,said:0.311,true:0.281,inside:0.899,wide:0.55},{after:6,learners:1000,said:0.336,true:0.301,inside:0.923,wide:0.583},{after:7,learners:1000,said:0.358,true:0.32,inside:0.934,wide:0.613}]},policies:[{name:'tests in order',score:26.45,low:26.24,high:26.65,pass:0.358,overTests:[0,0,0],coachAhead:[0.992,0.946,1.038],coachAheadPass:[0.077,0.072,0.083]},{name:'random',score:25.42,low:25.22,high:25.61,pass:0.244,overTests:[-1.029,-1.083,-0.975],coachAhead:[2.021,1.962,2.081],coachAheadPass:[0.191,0.182,0.201]},{name:'flashcards',score:26.67,low:26.49,high:26.85,pass:0.346,overTests:[0.222,0.161,0.283],coachAhead:[0.77,0.711,0.829],coachAheadPass:[0.089,0.082,0.096]},{name:'most asked first',score:26.93,low:26.73,high:27.12,pass:0.382,overTests:[0.479,0.432,0.526],coachAhead:[0.513,0.467,0.559],coachAheadPass:[0.053,0.048,0.058]},{name:'weakest topic first',score:25.98,low:25.77,high:26.18,pass:0.3,overTests:[-0.472,-0.522,-0.422],coachAhead:[1.464,1.409,1.519],coachAheadPass:[0.135,0.128,0.142]},{name:'biggest gain',score:27.19,low:26.99,high:27.39,pass:0.411,overTests:[0.746,0.699,0.792],coachAhead:[0.246,0.204,0.289],coachAheadPass:[0.024,0.019,0.029]},{name:'untrained coach',score:27.41,low:27.21,high:27.6,pass:0.432,overTests:[0.958,0.91,1.006],coachAhead:[0.034,-0.006,0.075],coachAheadPass:[0.004,-0.001,0.008]},{name:'the coach',score:27.47,low:27.27,high:27.67,pass:0.439,overTests:[1.022,0.974,1.07],coachAhead:[-0.03,-0.069,0.009],coachAheadPass:[-0.004,-0.008,0]},{name:'the coach, learning live',score:27.44,low:27.24,high:27.64,pass:0.435,overTests:[0.992,0.946,1.038],coachAhead:[0,0,0],coachAheadPass:[0,0,0]}],answers:83191,experts:[{name:'memory',logLoss:0.57,brier:0.1928,auc:0.659},{name:'skill',logLoss:0.5797,brier:0.1968,auc:0.64},{name:'regression',logLoss:0.57,brier:0.1928,auc:0.659},{name:'network',logLoss:0.571,brier:0.1932,auc:0.657},{name:'mix',logLoss:0.5702,brier:0.1929,auc:0.658},{name:'always the average',logLoss:0.6023,brier:0.206,auc:0.5}]}
const other: Comparison = {learners:1000,before:22.23,forecast:{answers:[{after:40,learners:936,said:0.09,true:0.062,inside:0.911,wide:0.227},{after:100,learners:742,said:0.118,true:0.08,inside:0.93,wide:0.28},{after:200,learners:501,said:0.2,true:0.121,inside:0.9,wide:0.353},{after:400,learners:215,said:0.34,true:0.223,inside:0.865,wide:0.452}],days:[{after:1,learners:1000,said:0.076,true:0.044,inside:0.907,wide:0.244},{after:2,learners:1000,said:0.095,true:0.053,inside:0.865,wide:0.249},{after:3,learners:1000,said:0.127,true:0.064,inside:0.816,wide:0.305},{after:4,learners:1000,said:0.123,true:0.075,inside:0.828,wide:0.278},{after:5,learners:1000,said:0.129,true:0.086,inside:0.857,wide:0.288},{after:6,learners:1000,said:0.135,true:0.096,inside:0.892,wide:0.301},{after:7,learners:1000,said:0.143,true:0.108,inside:0.907,wide:0.319}]},policies:[{name:'tests in order',score:24.4,low:24.21,high:24.58,pass:0.173,overTests:[0,0,0],coachAhead:[0.799,0.752,0.846],coachAheadPass:[0.04,0.036,0.044]},{name:'random',score:23.62,low:23.45,high:23.79,pass:0.108,overTests:[-0.776,-0.821,-0.73],coachAhead:[1.574,1.517,1.632],coachAheadPass:[0.104,0.098,0.111]},{name:'flashcards',score:24.59,low:24.43,high:24.75,pass:0.154,overTests:[0.195,0.143,0.248],coachAhead:[0.604,0.549,0.658],coachAheadPass:[0.058,0.052,0.064]},{name:'most asked first',score:24.25,low:24.08,high:24.43,pass:0.145,overTests:[-0.145,-0.199,-0.092],coachAhead:[0.944,0.886,1.003],coachAheadPass:[0.068,0.062,0.073]},{name:'weakest topic first',score:23.95,low:23.78,high:24.12,pass:0.126,overTests:[-0.447,-0.494,-0.4],coachAhead:[1.246,1.191,1.301],coachAheadPass:[0.086,0.08,0.092]},{name:'biggest gain',score:24.93,low:24.76,high:25.11,pass:0.19,overTests:[0.534,0.489,0.579],coachAhead:[0.265,0.221,0.308],coachAheadPass:[0.023,0.019,0.027]},{name:'untrained coach',score:25.14,low:24.96,high:25.31,pass:0.206,overTests:[0.739,0.694,0.784],coachAhead:[0.06,0.017,0.103],coachAheadPass:[0.006,0.002,0.01]},{name:'the coach',score:25.2,low:25.02,high:25.38,pass:0.214,overTests:[0.805,0.758,0.851],coachAhead:[-0.006,-0.048,0.037],coachAheadPass:[-0.001,-0.005,0.002]},{name:'the coach, learning live',score:25.2,low:25.02,high:25.38,pass:0.212,overTests:[0.799,0.752,0.846],coachAhead:[0,0,0],coachAheadPass:[0,0,0]}],answers:64435,experts:[{name:'memory',logLoss:0.626,brier:0.2176,auc:0.62},{name:'skill',logLoss:0.6372,brier:0.2227,auc:0.596},{name:'regression',logLoss:0.6258,brier:0.2175,auc:0.619},{name:'network',logLoss:0.6271,brier:0.2181,auc:0.618},{name:'mix',logLoss:0.6259,brier:0.2176,auc:0.619},{name:'always the average',logLoss:0.6444,brier:0.226,auc:0.5}]}

/** Measured on made-up learners, not on people. `other` has learners who forget by another law, guess and slip more, tire sooner and learn less from one explanation. */
export const REPORT = { date: '2026-12-22', weights: '9448cb7f', learners: main.learners, policies: main.policies, experts: main.experts, before: main.before, answers: main.answers, forecast: main.forecast, other }
