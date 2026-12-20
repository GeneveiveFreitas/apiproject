
const fileInput = document.getElementById('FileInput');
const uploadImageLabel = document.getElementById('UploadImageLabel');
const imagePreview = document.getElementById('ImagePreview');
const imagePreviewFrame = document.getElementById('ImagePreviewFrame');
const button = document.getElementById('Button');
const result = document.getElementById('Result');
const colorOverlay = document.getElementById('colorOverlay');
const paletteOutput = document.getElementById('PaletteOutput');
const paletteSaveForm = document.getElementById('PaletteSaveForm');
const paletteFolderSelect = document.getElementById('PaletteFolderSelect');
const savePaletteButton = document.getElementById('SavePaletteButton');
const paletteLoginButton = document.getElementById('PaletteLoginButton');
const paletteSaveStatus = document.getElementById('PaletteSaveStatus');
const folderMenu = window.folderMenu;
let previewUrl;
let paletteSavedFolders = folderMenu.getFolders();
let paletteFolderError = folderMenu.getError();
let currentPalette = [];

function renderFolderOptions() {
  const selectedFolderId = paletteFolderSelect.value;
  paletteFolderSelect.replaceChildren();

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.disabled = true;
  placeholder.selected = true;
  placeholder.textContent = !window.currentUser
    ? 'Log in to save palettes'
    : paletteFolderError
      ? 'Folders could not be loaded'
      : paletteSavedFolders.length
        ? 'Choose a custom folder'
        : 'Create a custom folder first';
  paletteFolderSelect.append(placeholder);

  paletteSavedFolders.forEach(folder => {
    const option = document.createElement('option');
    option.value = folder.id;
    option.textContent = folder.name;
    paletteFolderSelect.append(option);
  });

  if (paletteSavedFolders.some(folder => folder.id === selectedFolderId)) {
    paletteFolderSelect.value = selectedFolderId;
  }

  savePaletteButton.disabled =
    currentPalette.length === 0 ||
    !window.currentUser ||
    paletteSavedFolders.length === 0 ||
    !paletteFolderSelect.value;
}

window.addEventListener('folderschange', event => {
  paletteSavedFolders = event.detail.folders;
  paletteFolderError = event.detail.error;
  renderFolderOptions();
});

window.addEventListener('authchange', event => {
  paletteLoginButton.hidden = Boolean(event.detail.user);
});

paletteLoginButton.addEventListener('click', () => {
  window.showLoginDialog();
});

paletteFolderSelect.addEventListener('change', renderFolderOptions);

paletteSaveForm.addEventListener('submit', async event => {
  event.preventDefault();

  if (!window.currentUser) {
    window.showLoginDialog();
    return;
  }

  const folder = paletteSavedFolders.find(item => item.id === paletteFolderSelect.value);
  if (!folder || currentPalette.length === 0) return;

  savePaletteButton.disabled = true;
  paletteSaveStatus.textContent = 'Saving palette...';

  try {
    const response = await fetch('/api/palettes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folderId: folder.id,
        colors: currentPalette
      })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Unable to save palette.');
    }

    paletteSaveStatus.textContent = `Palette saved to ${folder.name}.`;
    await folderMenu.loadFolderPalettes(folder);
  } catch (error) {
    paletteSaveStatus.textContent = error instanceof Error
      ? error.message
      : 'Unable to save palette.';
  } finally {
    renderFolderOptions();
  }
});

fileInput.addEventListener('change', () => {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }

  const file = fileInput.files[0];
  if (!file) {
    fileInput.hidden = false;
    uploadImageLabel.hidden = false;
    button.hidden = true;
    button.disabled = false;
    paletteOutput.hidden = true;
    paletteSaveForm.hidden = true;
    currentPalette = [];
    renderFolderOptions();
    result.replaceChildren();
    colorOverlay.classList.remove('active');
    imagePreview.hidden = true;
    imagePreview.removeAttribute('src');
    imagePreviewFrame.classList.remove('has-image');
    return;
  }

  previewUrl = URL.createObjectURL(file);
  fileInput.hidden = true;
  uploadImageLabel.hidden = true;
  button.hidden = false;
  imagePreview.src = previewUrl;
  imagePreview.hidden = false;
  imagePreviewFrame.classList.add('has-image');
  paletteOutput.hidden = true;
  paletteSaveForm.hidden = true;
  currentPalette = [];
  renderFolderOptions();
});

document.getElementById('ClearImageButton').addEventListener('click', () => {
  fileInput.value = '';
  fileInput.dispatchEvent(new Event('change'));
});

document.getElementById('closeOverlay').addEventListener('click', () => {
  colorOverlay.classList.remove('active');
});

button.addEventListener('click', async () => {
  const file = fileInput.files[0];
  if (!file) return;

  button.disabled = true;
  paletteOutput.hidden = false;
  paletteSaveForm.hidden = true;
  paletteSaveStatus.textContent = '';
  currentPalette = [];
  renderFolderOptions();
  result.textContent = 'Analyzing image...';

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';

    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }

    const response = await fetch('/api/analyze-colors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: btoa(binary),
        contentType: file.type
      })
    });

    const responseText = await response.text();
    let data;

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      throw new Error(`Color analysis returned an invalid response (HTTP ${response.status}).`);
    }

    if (!data || typeof data !== 'object') {
      throw new Error(`Color analysis returned an invalid response (HTTP ${response.status}).`);
    }

    if (!response.ok) {
      const message = data.error || data.status?.text;
      throw new Error(
        typeof message === 'string' ? message : `Color analysis failed (HTTP ${response.status}).`
      );
    }

    const colors = data.result?.colors?.image_colors;
    if (!Array.isArray(colors) || colors.length === 0) {
      throw new Error('The color service returned no image colors. Try another image.');
    }

    currentPalette = colors.slice(0, 5).map(color => ({
      hex: color.html_code || '#ffffff',
      name: color.closest_palette_color || 'Image color'
    }));
    result.replaceChildren();

    currentPalette.forEach(color => {
      const swatch = document.createElement('span');
      swatch.className = 'swatch';

      const code = color.hex;
      const name = color.name;
      const colorBlock = document.createElement('span');
      const codeLabel = document.createElement('span');

      colorBlock.className = 'swatch-color';
      colorBlock.style.backgroundColor = code;
      codeLabel.className = 'swatch-code';
      codeLabel.textContent = code.toUpperCase();
      swatch.append(colorBlock, codeLabel);
      swatch.title = `${name} ${code}`;

      swatch.addEventListener('click', async () => {
        const overlayColor = document.getElementById('overlayColor');
        const overlayName = document.getElementById('overlayName');
        const overlayCode = document.getElementById('overlayCode');

        overlayColor.style.backgroundColor = code;
        overlayName.textContent = name;
        overlayCode.textContent = '';
        colorOverlay.classList.add('active');

        try {
          const response = await fetch(
            `https://www.thecolorapi.com/id?hex=${code.replace('#', '')}`
          );
          const data = await response.json();

          overlayCode.textContent = [
            `HEX: ${data.hex?.value || code}`,
            `RGB: ${data.rgb?.value || ''}`,
            `HSL: ${data.hsl?.value || ''}`,
            `HSV: ${data.hsv?.value || ''}`,
            `CMYK: ${data.cmyk?.value || ''}`
          ].filter(line => !line.endsWith(': ')).join('\n');
        } catch {
          overlayCode.textContent = '';
        }
      });

      result.append(swatch);
    });
    paletteSaveForm.hidden = false;
    renderFolderOptions();
  } catch (error) {
    currentPalette = [];
    paletteSaveForm.hidden = true;
    result.textContent = error instanceof Error
      ? error.message
      : 'Color analysis failed. Please try again.';
    renderFolderOptions();
  } finally {
    button.disabled = false;
  }
});
