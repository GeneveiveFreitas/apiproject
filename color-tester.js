const preview = document.getElementById('WebsitePreview');
const status = document.getElementById('ColorTesterStatus');
const resetButton = document.getElementById('ResetColorsButton');
const contrastResultsList = document.getElementById('ContrastResultsList');

const colorControls = [
  { input: 'PrimaryColor', output: 'PrimaryColorValue', variable: '--preview-primary', themeKey: 'primary' },
  { input: 'AccentColor', output: 'AccentColorValue', variable: '--preview-accent', themeKey: 'accent' },
  { input: 'BackgroundColor', output: 'BackgroundColorValue', variable: '--preview-background', themeKey: 'background' },
  { input: 'SurfaceColor', output: 'SurfaceColorValue', variable: '--preview-surface', themeKey: 'surface' },
  { input: 'TextColor', output: 'TextColorValue', variable: '--preview-text', themeKey: 'text' }
];

const contrastPairs = [
  { label: 'Text on background', foregroundInput: 'TextColor', backgroundInput: 'BackgroundColor' },
  { label: 'Text on surface', foregroundInput: 'TextColor', backgroundInput: 'SurfaceColor' },
  { label: 'Primary on surface', foregroundInput: 'PrimaryColor', backgroundInput: 'SurfaceColor' },
  { label: 'Button text', foreground: '#FFFFFF', backgroundInput: 'PrimaryColor' },
  { label: 'Badge text', foreground: '#FFFFFF', backgroundInput: 'AccentColor' }
];

const defaultColors = colorControls.map(control => ({
  input: document.getElementById(control.input),
  value: document.getElementById(control.input).value
}));

const savedSiteTheme = window.getSiteTheme();
colorControls.forEach(control => {
  document.getElementById(control.input).value = savedSiteTheme[control.themeKey];
});

function normalizeHexColor(value) {
  if (!/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(value)) return null;
  const hex = value.slice(1);
  const normalized = hex.length === 3
    ? [...hex].map(digit => digit + digit).join('')
    : hex;
  return `#${normalized.toUpperCase()}`;
}

function getRelativeLuminance(color) {
  const normalizedColor = normalizeHexColor(color);
  const channels = [1, 3, 5].map(index => {
    const channel = parseInt(normalizedColor.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function getContrastRatio(firstColor, secondColor) {
  const firstLuminance = getRelativeLuminance(firstColor);
  const secondLuminance = getRelativeLuminance(secondColor);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

function updateContrastResults() {
  const results = document.createDocumentFragment();

  contrastPairs.forEach(pair => {
    const foreground = pair.foreground || document.getElementById(pair.foregroundInput).value;
    const background = document.getElementById(pair.backgroundInput).value;
    const ratio = getContrastRatio(foreground, background);
    const row = document.createElement('tr');
    const label = document.createElement('th');
    const exampleCell = document.createElement('td');
    const example = document.createElement('span');
    const normalCell = document.createElement('td');
    const largeCell = document.createElement('td');

    label.scope = 'row';
    label.textContent = pair.label;
    example.className = 'contrast-sample';
    example.textContent = 'Aa';
    example.style.color = foreground;
    example.style.backgroundColor = background;
    example.setAttribute('aria-hidden', 'true');
    exampleCell.append(example);
    normalCell.className = ratio >= 4.5 ? 'contrast-pass' : 'contrast-fail';
    normalCell.textContent = ratio >= 4.5 ? 'Pass' : 'Fail';
    largeCell.className = ratio >= 3 ? 'contrast-pass' : 'contrast-fail';
    largeCell.textContent = ratio >= 3 ? 'Pass' : 'Fail';
    row.append(label, exampleCell, normalCell, largeCell);
    results.append(row);
  });

  contrastResultsList.replaceChildren(results);
}

const loadedPaletteColors = new URLSearchParams(window.location.search)
  .getAll('color')
  .map(normalizeHexColor)
  .filter(Boolean)
  .slice(0, colorControls.length);

loadedPaletteColors.forEach((color, index) => {
  document.getElementById(colorControls[index].input).value = color;
});

function updatePreview({ persistTheme = true } = {}) {
  const siteTheme = {};
  colorControls.forEach(control => {
    const input = document.getElementById(control.input);
    const output = document.getElementById(control.output);
    const color = input.value.toUpperCase();

    preview.style.setProperty(control.variable, color);
    output.textContent = color;
    siteTheme[control.themeKey] = color;
  });

  let themeError;
  try {
    window.setSiteTheme(siteTheme, { persist: persistTheme });
  } catch (error) {
    themeError = error instanceof Error
      ? error.message
      : 'Could not save these colors across pages.';
  }

  updateContrastResults();
  status.textContent = themeError || 'Preview and website colors updated.';
}

colorControls.forEach(control => {
  document.getElementById(control.input).addEventListener('input', updatePreview);
});

resetButton.addEventListener('click', () => {
  defaultColors.forEach(({ input, value }) => {
    input.value = value;
  });
  updatePreview({ persistTheme: false });
  try {
    window.resetSiteTheme();
    status.textContent = 'Colors reset across the website.';
  } catch (error) {
    status.textContent = error instanceof Error
      ? error.message
      : 'Could not reset the saved theme for other pages.';
  }
});

updatePreview();
if (loadedPaletteColors.length > 0) {
  status.textContent = 'Saved palette loaded into the website theme.';
}
