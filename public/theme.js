// Picks the theme before the first paint, so a dark page never flashes white. src/lib/theme.ts takes over from here.
(function () {
  var t = null
  try { t = localStorage.getItem('trip:theme') } catch (e) { /* storage is off */ }
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = t
})()
