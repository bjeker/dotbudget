// Appearance: light, dark, pastel, or follow the system.

const THEMES = ['light', 'dark', 'pastel', 'system'];
const BROWSER_BAR_COLORS = { dark: '#1b1a18', light: '#f0eee6', pastel: '#bfe3ff' };
const darkQuery = matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const theme = S.theme || 'system';
  const mode = theme === 'system' ? (darkQuery.matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = mode;
  $('meta[name=theme-color]').content = BROWSER_BAR_COLORS[mode];
}

darkQuery.addEventListener('change', applyTheme);

// The radio buttons shown in Settings
function themePicker() {
  const options = THEMES.map((value) => {
    const checked = (S.theme || 'system') === value ? 'checked' : '';
    const label = value[0].toUpperCase() + value.slice(1);
    return `<label><input type="radio" name="theme" value="${value}" ${checked}><span>${label}</span></label>`;
  }).join('');
  return `<label>Appearance</label><div class="seg">${options}</div>`;
}
