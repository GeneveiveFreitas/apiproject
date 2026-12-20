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
