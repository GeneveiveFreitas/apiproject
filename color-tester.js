const preview = document.getElementById('WebsitePreview');
const status = document.getElementById('ColorTesterStatus');
const resetButton = document.getElementById('ResetColorsButton');

const colorControls = [
  { input: 'PrimaryColor', output: 'PrimaryColorValue', variable: '--preview-primary' },
  { input: 'AccentColor', output: 'AccentColorValue', variable: '--preview-accent' },
  { input: 'BackgroundColor', output: 'BackgroundColorValue', variable: '--preview-background' },
  { input: 'SurfaceColor', output: 'SurfaceColorValue', variable: '--preview-surface' },
  { input: 'TextColor', output: 'TextColorValue', variable: '--preview-text' }
];

const defaultColors = colorControls.map(control => ({
  input: document.getElementById(control.input),
  value: document.getElementById(control.input).value
}));

function normalizeHexColor(value) {
  if (!/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(value)) return null;
  const hex = value.slice(1);
  const normalized = hex.length === 3
    ? [...hex].map(digit => digit + digit).join('')
    : hex;
  return `#${normalized.toUpperCase()}`;
}

const loadedPaletteColors = new URLSearchParams(window.location.search)
  .getAll('color')
  .map(normalizeHexColor)
  .filter(Boolean)
  .slice(0, colorControls.length);

loadedPaletteColors.forEach((color, index) => {
  document.getElementById(colorControls[index].input).value = color;
});

function updatePreview() {
  colorControls.forEach(control => {
    const input = document.getElementById(control.input);
    const output = document.getElementById(control.output);
    const color = input.value.toUpperCase();

    preview.style.setProperty(control.variable, color);
    output.textContent = color;
  });

  status.textContent = 'Preview updated.';
}

colorControls.forEach(control => {
  document.getElementById(control.input).addEventListener('input', updatePreview);
});

resetButton.addEventListener('click', () => {
  defaultColors.forEach(({ input, value }) => {
    input.value = value;
  });
  updatePreview();
  status.textContent = 'Colors reset to their defaults.';
});

updatePreview();
if (loadedPaletteColors.length > 0) {
  status.textContent = 'Saved palette loaded into the preview.';
}
