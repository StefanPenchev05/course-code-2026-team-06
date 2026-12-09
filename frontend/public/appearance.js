// Run before first paint. The system setting follows the browser's color scheme.
try {
  const preference = localStorage.getItem('tutti.appearance');
  if (preference === 'dark' || preference === 'light') document.documentElement.dataset.theme = preference;
} catch {
  // Restricted storage still permits a system theme.
}
